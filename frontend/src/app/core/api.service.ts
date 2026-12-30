import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Credentials } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  createGame(name: string): Observable<Credentials> {
    return this.http.post<Credentials>('/api/games', { name });
  }

  joinGame(code: string, name: string): Observable<Credentials> {
    return this.http.post<Credentials>(`/api/games/${encodeURIComponent(code)}/join`, { name });
  }
}

export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Une erreur est survenue.';
  }
  if (error.status === 0) {
    return 'Serveur injoignable. Réessaie dans un instant.';
  }
  const body: unknown = error.error;
  if (isRecord(body)) {
    const detail = body['detail'];
    if (typeof detail === 'string' && detail.length > 0) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first: unknown = detail[0];
      if (isRecord(first)) {
        const msg = first['msg'];
        const loc = first['loc'];
        if (typeof msg === 'string') {
          if (Array.isArray(loc) && loc.includes('name')) {
            return 'Choisis un pseudo entre 1 et 20 caractères.';
          }
          return msg;
        }
      }
    }
  }
  return `Erreur ${error.status}.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
