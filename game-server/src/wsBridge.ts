import type http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type { RoomManager } from './roomManager.js';

interface WsEnvelope {
  type?: string;
  reqId?: string;
  payload?: Record<string, unknown>;
}

export function attachNativeWsBridge(httpServer: http.Server, roomManager: RoomManager): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws: WebSocket) => {
    const clientId = `ws:${crypto.randomUUID().slice(0, 12)}`;

    roomManager.registerTransport({
      id: clientId,
      protocol: 'ws',
      emit: (event, payload) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: event, payload }));
        }
      },
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as WsEnvelope;
        const eventType = typeof msg?.type === 'string' ? msg.type : '';
        if (!eventType) return;
        if (eventType === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', reqId: msg.reqId, payload: { ts: Date.now() } }));
          }
          return;
        }
        const ack = msg.reqId
          ? (resp: unknown) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'ack', reqId: msg.reqId, data: resp }));
              }
            }
          : undefined;
        roomManager.handleEvent(clientId, eventType, msg.payload ?? {}, ack);
      } catch {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: '无效的 JSON 消息格式' } }));
        }
      }
    });

    ws.on('close', () => {
      roomManager.unregisterTransport(clientId);
    });

    ws.on('error', () => {
      roomManager.unregisterTransport(clientId);
    });
  });

  return wss;
}
