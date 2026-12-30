import { Injectable, inject, signal } from '@angular/core';
import {
  ClientAction,
  GameState,
  PlayAs,
  ServerMessage,
  Session,
} from './models';
import { ToastService } from './toast.service';

export type SocketStatus = 'idle' | 'connecting' | 'online' | 'offline';

const CLOSE_REPLACED = 4000;
const CLOSE_BAD_TOKEN = 4401;
const CLOSE_NOT_FOUND = 4404;

@Injectable({ providedIn: 'root' })
export class GameSocketService {
  private readonly toasts = inject(ToastService);

  private readonly _state = signal<GameState | null>(null);
  private readonly _status = signal<SocketStatus>('idle');
  private readonly _fatal = signal<string | null>(null);

  readonly state = this._state.asReadonly();
  readonly status = this._status.asReadonly();
  readonly fatal = this._fatal.asReadonly();

  private session: Session | null = null;
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private manualClose = false;
  private outageNotified = false;

  connect(session: Session): void {
    this.disconnect();
    this.manualClose = false;
    this.session = session;
    this.attempts = 0;
    this.outageNotified = false;
    this._fatal.set(null);
    this._state.set(null);
    this.openSocket();
  }

  disconnect(): void {
    this.manualClose = true;
    this.session = null;
    this.clearReconnectTimer();
    this.closeSocket();
    this._state.set(null);
    this._status.set('idle');
    this._fatal.set(null);
    this.attempts = 0;
    this.outageNotified = false;
  }

  start(): void {
    this.send({ action: 'start' });
  }

  bid(value: number): void {
    this.send({ action: 'bid', value });
  }

  play(card: string, playAs?: PlayAs): void {
    this.send(playAs ? { action: 'play', card, as: playAs } : { action: 'play', card });
  }

  private send(action: ClientAction): void {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.toasts.error('Connexion en cours, réessaie dans un instant.');
      return;
    }
    socket.send(JSON.stringify(action));
  }

  private openSocket(): void {
    const session = this.session;
    if (!session || this.manualClose) {
      return;
    }

    this._status.set('connecting');
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${scheme}://${location.host}/api/ws/${encodeURIComponent(session.code)}?token=${encodeURIComponent(session.token)}`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this._status.set('offline');
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    let gotState = false;

    socket.onopen = () => {
      if (this.socket !== socket) {
        return;
      }
      const reconnected = this.attempts > 0 || this.outageNotified;
      this.attempts = 0;
      this.outageNotified = false;
      this._status.set('online');
      if (reconnected) {
        this.toasts.success('Connexion rétablie.');
      }
    };

    socket.onmessage = (event: MessageEvent<string>) => {
      if (this.socket !== socket) {
        return;
      }
      const message = parseMessage(event.data);
      if (!message) {
        return;
      }
      if (message.type === 'state') {
        gotState = true;
        this._state.set(message);
        return;
      }
      if (!gotState) {
        this._fatal.set(message.message);
        this.manualClose = true;
        this.clearReconnectTimer();
        this._status.set('offline');
        try {
          socket.close();
        } catch {
          // Déjà fermé.
        }
        return;
      }
      this.toasts.error(message.message);
    };

    socket.onclose = (event: CloseEvent) => {
      if (this.socket !== socket) {
        return;
      }
      this.socket = null;
      this._status.set('offline');
      if (this.manualClose || this._fatal()) {
        return;
      }
      if (event.code === CLOSE_BAD_TOKEN || event.code === CLOSE_NOT_FOUND) {
        this._fatal.set("Session expirée. Retourne à l'accueil pour rejoindre une partie.");
        return;
      }
      if (event.code === CLOSE_REPLACED) {
        this._fatal.set('Cette session est déjà ouverte dans un autre onglet.');
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.manualClose || !this.session) {
      return;
    }
    if (!this.outageNotified) {
      this.outageNotified = true;
      this.toasts.info('Connexion perdue, reconnexion automatique…');
    }
    const delay = Math.min(500 * 2 ** this.attempts, 6000);
    this.attempts += 1;
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private closeSocket(): void {
    const socket = this.socket;
    this.socket = null;
    if (!socket) {
      return;
    }
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close();
    } catch {
      // Déjà fermé.
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

function parseMessage(data: unknown): ServerMessage | null {
  if (typeof data !== 'string') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (record['type'] === 'state') {
    return parsed as GameState;
  }
  if (record['type'] === 'error') {
    const message = record['message'];
    return { type: 'error', message: typeof message === 'string' ? message : 'Erreur inconnue' };
  }
  return null;
}
