import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyAccessToken } from '../security/crypto.js';

interface ClientMeta {
  ws: WebSocket;
  isPublicCitizen: boolean;
  role: string;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientMeta>();

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      const url = new URL(req.url || '/ws', 'http://localhost');
      const token = url.searchParams.get('token');
      let meta: ClientMeta = { ws, isPublicCitizen: true, role: 'citizen' };

      if (token) {
        try {
          const claims = verifyAccessToken(token);
          meta = { ws, isPublicCitizen: false, role: claims.role };
        } catch {
          ws.close(4401, 'Invalid WebSocket access token');
          return;
        }
      }

      this.clients.add(meta);
      ws.send(
        JSON.stringify({
          event: 'connection:ack',
          payload: { role: meta.role, timestamp: new Date().toISOString() },
        }),
      );

      ws.on('close', () => {
        this.clients.delete(meta);
      });
    });
  }

  broadcast(event: string, payload: unknown, publicVisible = true): void {
    const frame = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    for (const client of this.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.isPublicCitizen && !publicVisible) continue;
      client.ws.send(frame);
    }
  }

  getConnectedCount(): number {
    return this.clients.size;
  }
}

export const wsHub = new WsHub();

