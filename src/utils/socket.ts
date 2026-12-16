import { getGatewayWsUrl } from '../services/apiClient';

type EventHandler<T = unknown> = (data: T) => void;

class BRGSocketService {
  private listeners: Map<string, Set<EventHandler>> = new Map();
  private ws: WebSocket | null = null;
  private isConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private currentToken: string | null = null;

  connect(accessToken?: string | null): void {
    const wsBase = getGatewayWsUrl();
    if (!wsBase || typeof WebSocket === 'undefined') {
      this.isConnected = false;
      this.emit('connection:status', 'disconnected');
      return;
    }

    this.currentToken = accessToken ?? null;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.ws.close();
    }

    const url = this.currentToken ? `${wsBase}?token=${encodeURIComponent(this.currentToken)}` : wsBase;
    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.isConnected = true;
        this.emit('connection:status', 'connected');
      };

      socket.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as { event?: string; payload?: unknown };
          if (parsed.event) {
            this.emit(parsed.event, parsed.payload);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      socket.onclose = () => {
        this.isConnected = false;
        this.emit('connection:status', 'reconnecting');
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(this.currentToken), 5000);
      };

      socket.onerror = () => {
        this.isConnected = false;
        this.emit('connection:status', 'disconnected');
      };
    } catch {
      this.isConnected = false;
      this.emit('connection:status', 'disconnected');
    }
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.currentToken = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.emit('connection:status', 'disconnected');
  }

  on<T = unknown>(event: string, handler: EventHandler<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as EventHandler);
    return () => this.off(event, handler);
  }

  off<T = unknown>(event: string, handler: EventHandler<T>): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.delete(handler as EventHandler);
    }
  }

  emit<T = unknown>(event: string, data: T): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(data);
        } catch (err) {
          console.error(`[BRG Socket Error] Event ${event}:`, err);
        }
      });
    }
  }

  get connected(): boolean {
    return this.isConnected;
  }
}

export const brgSocket = new BRGSocketService();
