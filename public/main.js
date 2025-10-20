/**
 * A robust WebSocket client class with automatic reconnection and exponential backoff.
 */
class ReconnectingWebSocket {
  /**
   * Creates an instance of ReconnectingWebSocket.
   * @param {string} url The WebSocket server URL.
   * @param {object} [options={}] Configuration options.
   * @param {number} [options.reconnectInterval=1000] The starting reconnection delay in milliseconds.
   * @param {number} [options.maxReconnectInterval=30000] The maximum reconnection delay in milliseconds.
   * @param {number} [options.reconnectDecay=1.5] The rate of increase for the reconnection delay.
   * @param {number} [options.maxReconnectAttempts=5] The maximum number of reconnection attempts. Set to 0 for infinite.
   * @param {number} [options.connectionTimeout=4000] The timeout in milliseconds for a connection attempt.
   * @param {string|string[]} [options.protocols] The sub-protocols to use.
   */
  constructor(url, options = {}) {
    if (typeof url !== "string" || !url.trim()) {
      throw new Error("WebSocket URL must be a non-empty string.");
    }

    this.url = url;
    this.protocols = options.protocols;

    // Reconnection options
    this.reconnectInterval = options.reconnectInterval || 1000;
    this.maxReconnectInterval = options.maxReconnectInterval || 30000;
    this.reconnectDecay = options.reconnectDecay || 1.5;
    this.maxReconnectAttempts = options.maxReconnectAttempts || 5;
    this.connectionTimeout = options.connectionTimeout || 4000;

    // Internal state
    this.instance = null;
    this.reconnectAttempts = 0;
    this.forcedClose = false;
    this.timedOut = false;
    this.eventTarget = new EventTarget();
    this.reconnectTimeoutId = null;
    this.connectionTimeoutId = null;
  }

  /**
   * The current ready state of the WebSocket connection.
   * @returns {number} A number representing the ready state.
   */
  get readyState() {
    if (this.instance === null) {
      return WebSocket.CONNECTING; // 0
    }
    return this.instance.readyState;
  }

  /**
   * Opens the WebSocket connection.
   */
  connect() {
    // Prevent multiple connection attempts
    if (this.instance && this.instance.readyState === WebSocket.OPEN) {
      console.warn("ReconnectingWebSocket: Already connected.");
      return;
    }
    if (this.instance && this.instance.readyState === WebSocket.CONNECTING) {
      console.warn("ReconnectingWebSocket: Connection is already in progress.");
      return;
    }

    this.forcedClose = false;
    this.timedOut = false;

    console.log(
      `ReconnectingWebSocket: Attempting to connect to ${this.url}...`,
    );
    this.instance = new WebSocket(this.url, this.protocols);

    // Set a timeout for the connection attempt
    this.connectionTimeoutId = setTimeout(() => {
      this.timedOut = true;
      this.instance.close();
    }, this.connectionTimeout);

    this.instance.onopen = (event) => {
      clearTimeout(this.connectionTimeoutId);
      console.log("ReconnectingWebSocket: Connection established.");
      this.reconnectAttempts = 0;
      this.eventTarget.dispatchEvent(new Event("open"));
    };

    this.instance.onmessage = (event) => {
      this.eventTarget.dispatchEvent(
        new MessageEvent("message", { data: event.data }),
      );
    };

    this.instance.onclose = (event) => {
      clearTimeout(this.connectionTimeoutId);
      this.instance = null;
      this.eventTarget.dispatchEvent(
        new CloseEvent("close", {
          code: event.code,
          reason: event.reason,
          wasClean: event.wasClean,
        }),
      );

      if (!this.forcedClose) {
        if (this.timedOut) {
          console.warn("ReconnectingWebSocket: Connection timed out.");
        } else {
          console.warn(
            `ReconnectingWebSocket: Connection closed. Code: ${event.code}, Reason: ${event.reason}`,
          );
        }

        if (
          this.maxReconnectAttempts === 0 ||
          this.reconnectAttempts < this.maxReconnectAttempts
        ) {
          const timeout =
            this.reconnectInterval *
            Math.pow(this.reconnectDecay, this.reconnectAttempts);
          const nextDelay = Math.min(timeout, this.maxReconnectInterval);

          console.log(
            `ReconnectingWebSocket: Reconnecting in ${nextDelay}ms (Attempt ${this.reconnectAttempts + 1}/${this.maxReconnectAttempts || "∞"})`,
          );

          this.reconnectTimeoutId = setTimeout(() => {
            this.reconnectAttempts++;
            this.connect();
          }, nextDelay);
        } else {
          console.error(
            "ReconnectingWebSocket: Maximum reconnection attempts reached.",
          );
          this.eventTarget.dispatchEvent(
            new Event("maxreconnectattemptsreached"),
          );
        }
      } else {
        console.log("ReconnectingWebSocket: Connection closed by user.");
      }
    };

    this.instance.onerror = (event) => {
      console.error("ReconnectingWebSocket: An error occurred.", event);
      this.eventTarget.dispatchEvent(new Event("error"));
    };
  }

  /**
   * Sends data through the WebSocket connection.
   * @param {string|ArrayBuffer|Blob|ArrayBufferView} data The data to send.
   */
  send(data) {
    if (this.instance && this.instance.readyState === WebSocket.OPEN) {
      this.instance.send(data);
    } else {
      console.error(
        "ReconnectingWebSocket: Cannot send message. WebSocket is not open.",
      );
      // Optionally, you could queue the message to be sent after reconnection.
    }
  }

  /**
   * Closes the WebSocket connection and stops reconnection attempts.
   * @param {number} [code=1000] A status code for closing the connection.
   * @param {string} [reason=''] A human-readable string explaining why the connection is closing.
   */
  disconnect(code = 1000, reason = "Client disconnecting") {
    this.forcedClose = true;
    clearTimeout(this.reconnectTimeoutId);
    clearTimeout(this.connectionTimeoutId);
    if (this.instance) {
      this.instance.close(code, reason);
    }
  }

  /**
   * Adds an event listener for a specific event type.
   * @param {string} type The type of event to listen for ('open', 'message', 'error', 'close', 'maxreconnectattemptsreached').
   * @param {EventListenerOrEventListenerObject} listener The callback function.
   * @param {boolean|object} [options] An options object.
   */
  addEventListener(type, listener, options) {
    this.eventTarget.addEventListener(type, listener, options);
  }

  /**
   * Removes an event listener.
   * @param {string} type The type of event to remove.
   * @param {EventListenerOrEventListenerObject} listener The callback function to remove.
   * @param {boolean|object} [options] An options object.
   */
  removeEventListener(type, listener, options) {
    this.eventTarget.removeEventListener(type, listener, options);
  }
}

/**
 * A class to handle and route incoming WebSocket messages based on their type.
 * It assumes messages are JSON strings with a 'type' field.
 */
class IncomingMessageHandler {
  /**
   * Creates an instance of IncomingMessageHandler.
   * @param {EventTarget} messageSource An object that emits 'message' events (e.g., a WebSocket instance).
   */
  constructor(messageSource) {
    if (
      !messageSource ||
      typeof messageSource.addEventListener !== "function"
    ) {
      throw new Error(
        "A valid messageSource with an addEventListener method is required.",
      );
    }

    this.messageSource = messageSource;
    this.handlers = new Map(); // Stores handlers for each message type: Map<type, Set<callback>>

    // Bind the handler once to ensure correct 'this' context and easy removal
    this._boundHandleRawMessage = this._handleRawMessage.bind(this);

    // Start listening for messages
    this.messageSource.addEventListener("message", this._boundHandleRawMessage);
  }

  /**
   * Registers a handler function for a specific message type.
   * @param {string} messageType The type of message to listen for (e.g., 'notification', 'user_update').
   * @param {function} callback The function to call when a message of this type is received.
   *                           The parsed 'payload' of the message will be passed to this function.
   */
  registerHandler(messageType, callback) {
    if (typeof messageType !== "string" || typeof callback !== "function") {
      console.error(
        "Invalid arguments for registerHandler. messageType must be a string and callback must be a function.",
      );
      return;
    }

    if (!this.handlers.has(messageType)) {
      this.handlers.set(messageType, new Set());
    }
    this.handlers.get(messageType).add(callback);
    console.log(`Handler registered for message type: '${messageType}'`);
  }

  /**
   * Unregisters a handler function for a specific message type.
   * @param {string} messageType The type of message the handler was for.
   * @param {function} callback The handler function to remove.
   */
  unregisterHandler(messageType, callback) {
    if (this.handlers.has(messageType)) {
      this.handlers.get(messageType).delete(callback);
      if (this.handlers.get(messageType).size === 0) {
        this.handlers.delete(messageType); // Clean up empty sets
      }
      console.log(`Handler unregistered for message type: '${messageType}'`);
    }
  }

  /**
   * Internal method to process incoming raw messages from the source.
   * @private
   * @param {MessageEvent} event The raw message event from the WebSocket.
   */
  _handleRawMessage(incomingEvent) {
    let parsedMessage;
    try {
      parsedMessage = JSON.parse(incomingEvent.data);
    } catch (error) {
      console.error(
        "IncomingMessageHandler: Failed to parse message as JSON.",
        incomingEvent.data,
        error,
      );
      return;
    }

    const { event, payload } = parsedMessage;

    if (!event) {
      console.warn(
        'IncomingMessageHandler: Received a message without a "event" field.',
        parsedMessage,
      );
      return;
    }

    const callbacks = this.handlers.get(event);
    if (callbacks && callbacks.size > 0) {
      console.log(
        `IncomingMessageHandler: Routing message of event '${event}' to ${callbacks.size} handler(s).`,
      );
      callbacks.forEach((callback) => {
        try {
          callback(payload);
        } catch (error) {
          console.error(
            `Error in handler for message event '${event}':`,
            error,
          );
        }
      });
    } else {
      console.warn(
        `IncomingMessageHandler: No handlers registered for message event '${event}'.`,
      );
    }
  }

  /**
   * Stops listening to the message source and clears all handlers.
   * Call this when you are done with the handler to prevent memory leaks.
   */
  disconnect() {
    this.messageSource.removeEventListener(
      "message",
      this._boundHandleRawMessage,
    );
    this.handlers.clear();
    console.log(
      "IncomingMessageHandler: Disconnected and all handlers cleared.",
    );
  }
}
