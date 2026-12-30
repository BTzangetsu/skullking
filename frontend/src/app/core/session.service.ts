import { Injectable, signal } from '@angular/core';
import { Session } from './models';

const STORAGE_KEY = 'skullking.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly _session = signal<Session | null>(this.read());

  readonly session = this._session.asReadonly();

  save(session: Session): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Stockage indisponible : la session reste en mémoire pour cet onglet.
    }
    this._session.set(session);
  }

  clear(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Rien à nettoyer.
    }
    this._session.set(null);
  }

  private read(): Session | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        typeof (parsed as Record<string, unknown>)['code'] === 'string' &&
        typeof (parsed as Record<string, unknown>)['token'] === 'string' &&
        typeof (parsed as Record<string, unknown>)['name'] === 'string'
      ) {
        const value = parsed as Record<string, unknown>;
        return {
          code: value['code'] as string,
          token: value['token'] as string,
          name: value['name'] as string,
        };
      }
    } catch {
      // Session illisible : on repart de l'accueil.
    }
    return null;
  }
}
