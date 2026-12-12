function requestJson(baseUrl, pathname, method = 'GET', data = undefined) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl.replace(/\/+$/, '')}${pathname}`,
      method,
      data,
      header: { 'Content-Type': 'application/json' },
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && body.ok !== false) {
          resolve(body);
        } else {
          reject(new Error(body.error || `请求失败 (${res.statusCode})`));
        }
      },
      fail(err) {
        reject(new Error((err && err.errMsg) || '网络连接失败'));
      },
    });
  });
}

class DuckTownWsClient {
  constructor(wsUrl, handlers = {}) {
    this.wsUrl = wsUrl;
    this.handlers = handlers;
    this.socketTask = null;
    this.connected = false;
    this.reqSeq = 1;
    this.pendingAcks = new Map();
    this.heartbeatTimer = null;
    this.lastMoveAt = 0;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const task = wx.connectSocket({ url: this.wsUrl });
      this.socketTask = task;

      task.onOpen(() => {
        this.connected = true;
        this.startHeartbeat();
        if (this.handlers.onOpen) this.handlers.onOpen();
        resolve();
      });

      task.onMessage((res) => {
        try {
          const msg = JSON.parse(String(res.data));
          if (msg.type === 'ack' && msg.reqId && this.pendingAcks.has(msg.reqId)) {
            const { res: ok } = this.pendingAcks.get(msg.reqId);
            this.pendingAcks.delete(msg.reqId);
            ok(msg.data);
            return;
          }
          if (msg.type === 'pong' && msg.reqId && this.pendingAcks.has(msg.reqId)) {
            const { res: ok } = this.pendingAcks.get(msg.reqId);
            this.pendingAcks.delete(msg.reqId);
            ok(msg.payload);
            return;
          }
          if (msg.type && this.handlers.onEvent) {
            this.handlers.onEvent(msg.type, msg.payload);
          }
        } catch {
          // Ignore malformed message
        }
      });

      task.onClose(() => {
        this.connected = false;
        this.stopHeartbeat();
        if (this.handlers.onClose) this.handlers.onClose();
      });

      task.onError((err) => {
        this.connected = false;
        this.stopHeartbeat();
        if (this.handlers.onError) this.handlers.onError(err);
        reject(err);
      });
    });
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.connected) {
        this.send('ping', {});
      }
    }, 20000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  send(type, payload = {}) {
    if (!this.socketTask || !this.connected) return;
    this.socketTask.send({ data: JSON.stringify({ type, payload }) });
  }

  sendWithAck(type, payload = {}, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (!this.socketTask || !this.connected) {
        reject(new Error('WebSocket 未连接'));
        return;
      }
      const reqId = `wx_${this.reqSeq++}`;
      const timer = setTimeout(() => {
        this.pendingAcks.delete(reqId);
        reject(new Error(`WS ack timeout: ${type}`));
      }, timeoutMs);
      this.pendingAcks.set(reqId, {
        res: (data) => {
          clearTimeout(timer);
          resolve(data);
        },
      });
      this.socketTask.send({ data: JSON.stringify({ type, reqId, payload }) });
    });
  }

  emitMoveThrottled(x, y, dir) {
    const now = Date.now();
    if (now - this.lastMoveAt < 50) return;
    this.lastMoveAt = now;
    this.send('player:move', { x: Math.round(x), y: Math.round(y), dir });
  }

  close() {
    this.stopHeartbeat();
    this.connected = false;
    if (this.socketTask) {
      try {
        this.socketTask.close({});
      } catch {
        // ignore
      }
      this.socketTask = null;
    }
  }
}

module.exports = {
  requestJson,
  DuckTownWsClient,
};
