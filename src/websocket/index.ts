import type { Context } from "hono";
import type { WSContext, WSMessageReceive } from "hono/ws";
import { WsEventBus } from "../libs";

// 1) Define your event map for strong typing
type Events = {
  // "chat.send": { text: string; room?: string };
  // "user.typing": { room?: string; typing: boolean };
  // "room.join": { room: string; userId: string };
  // "room.leave": { room: string; userId: string };
  // Add more as needed...
  "sv.message.send": { text: string };
};

// 2) Instantiate the bus
export const bus = new WsEventBus<Events>((msg, meta) => {
  // basic logger
  console.log(`[${new Date().toISOString()}] ${msg}`, meta ?? "");
});

bus.on("sv.message.send", (payload, ctx) => {
  const { text } = payload;
  const wsSet = bus.all;
  ctx.broadcast?.(wsSet, "chat.message", { text }, { excludeSelf: false });
});

// Healthcheck
setInterval(() => {
  bus.broadcast?.(bus.all, "server.health", {
    message: "ok",
  });
}, 15_000);

export const wsRoute = (_c: Context) => {
  return {
    onOpen: (ev: Event, ws: WSContext) => bus.handleOpen(ws),
    onMessage: (ev: MessageEvent<WSMessageReceive>, ws: WSContext) => {
      const message = ev.data.toString();
      bus.handleMessage(ws, message);
    },
    onClose: (ev: CloseEvent, ws: WSContext) => {
      bus.handleClose(ws, 500, "Error");
    },
  };
};
