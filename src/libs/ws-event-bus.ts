// src/WsEventBus.ts
import type { WSContext } from 'hono/ws';

export type InboundMessage = {
  event: string;
  payload?: unknown;
  requestId?: string; // optional correlation id
};

export type OutboundMessage<T = unknown> = {
  event: string;
  payload?: T;
  requestId?: string;
};

export type WsContext = {
  ws: WSContext;
  /** Send an event back to the current socket */
  send: <T = unknown>(event: string, payload?: T, requestId?: string) => void;
  /** Broadcast to a set of sockets (including or excluding this one) */
  broadcast?: <T = unknown>(
    sockets: Set<WSContext>,
    event: string,
    payload?: T,
    options?: { excludeSelf?: boolean; requestId?: string, self?: WSContext }
  ) => void;
};

export type EventHandler = (payload: unknown, ctx: WsContext) => Promise<void> | void;

/**
 * Generic event bus that dispatches by `event` string, without if-else/switch.
 * Supports typed registration via the generic `EventMap`.
 */
export class WsEventBus<EventMap extends Record<string, unknown> = Record<string, unknown>> {
  private handlers = new Map<string, EventHandler>();
  private connections = new Set<WSContext>();

  /** Optional hook to observe errors/logs */
  constructor(private logger?: (message: string, meta?: unknown) => void) {}

  /** Register a handler for a named event */
  on<K extends keyof EventMap & string>(
    eventName: K,
    handler: (payload: EventMap[K], ctx: WsContext) => Promise<void> | void
  ): this {
    this.handlers.set(eventName, handler as EventHandler);
    return this;
  }

  /** Remove a handler */
  off(eventName: keyof EventMap & string): this {
    this.handlers.delete(eventName);
    return this;
  }

  /** Convenience: Send to one socket */
  send<T = unknown>(ws: WSContext, event: string, payload?: T, requestId?: string) {
    const msg: OutboundMessage<T> = { event, payload, requestId };
    ws.send(JSON.stringify(msg));
  }

  /** Convenience: Broadcast to many sockets */
  broadcast<T = unknown>(
    sockets: Set<WSContext>,
    event: string,
    payload?: T,
    options?: { excludeSelf?: boolean; requestId?: string; self?: WSContext }
  ) {
    const { excludeSelf = false, requestId, self } = options ?? {};
    const msg: OutboundMessage<T> = { event, payload, requestId };
    const wire = JSON.stringify(msg);
    for (const s of sockets) {
      if (excludeSelf && self && s === self) continue;
      s.send(wire);
    }
  }

  /** Hook for Hono/Bun: onOpen */
  handleOpen = (ws: WSContext) => {
    this.connections.add(ws);
    // Optional: announce or perform handshake
    this.send(ws, 'server.open', { at: Date.now(), connections: this.connections.size });
    this.logger?.('ws.open', { size: this.connections.size });
  };

  /** Hook for Hono/Bun: onMessage */
  handleMessage = (ws: WSContext, data: string | ArrayBuffer | Uint8Array) => {
    const text =
      typeof data === 'string'
        ? data
        : new TextDecoder().decode(data instanceof ArrayBuffer ? new Uint8Array(data) : data);

    let parsed: InboundMessage;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      this.logger?.('ws.bad_json', { error: String(e), raw: text?.slice(0, 200) });
      return this.send(ws, 'server.error', {
        code: 'BAD_JSON',
        message: 'Payload is not valid JSON.',
      });
    }

    const { event, payload, requestId } = parsed ?? {};
    if (!event || typeof event !== 'string') {
      return this.send(ws, 'server.error', {
        code: 'BAD_SHAPE',
        message: "Message must contain a string 'event'.",
        requestId,
      });
    }

    const handler = this.handlers.get(event);
    if (!handler) {
      return this.send(ws, 'server.error', {
        code: 'UNKNOWN_EVENT',
        message: `No handler registered for event '${event}'.`,
        requestId,
      });
    }

    const ctx: WsContext = {
      ws,
      send: (ev, pl, reqId) => this.send(ws, ev, pl, reqId ?? requestId),
      broadcast: (sockets, ev, pl, options) =>
        this.broadcast(sockets, ev, pl, { ...options, requestId: options?.requestId ?? requestId }),
    };

    try {
      return Promise.resolve(handler(payload as EventMap[keyof EventMap], ctx)).catch((err) => {
        this.logger?.('ws.handler_error', { event, error: String(err) });
        this.send(ws, 'server.error', {
          code: 'HANDLER_ERROR',
          message: `Error in handler for event '${event}'.`,
          detail: String(err),
          requestId,
        });
      });
    } catch (err) {
      this.logger?.('ws.handler_throw', { event, error: String(err) });
      this.send(ws, 'server.error', {
        code: 'HANDLER_THROW',
        message: `Handler threw for event '${event}'.`,
        detail: String(err),
        requestId,
      });
    }
  };

  /** Hook for Hono/Bun: onClose */
  handleClose = (ws: WSContext, code: number, reason?: string) => {
    this.connections.delete(ws);
    this.logger?.('ws.close', { size: this.connections.size, code, reason });
  };

  /** Expose connections (e.g., for broadcasting to all) */
  get all(): Set<WSContext> {
    return this.connections;
  }
}