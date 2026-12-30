import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GameSocketService } from '../../core/game-socket.service';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../core/models';
import { SessionService } from '../../core/session.service';
import { ToastService } from '../../core/toast.service';
import { PlayerBadgeComponent } from '../../shared/player-badge/player-badge';

@Component({
  selector: 'app-lobby',
  imports: [PlayerBadgeComponent],
  templateUrl: './lobby.html',
  styleUrl: './lobby.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LobbyComponent {
  private readonly socket = inject(GameSocketService);
  private readonly session = inject(SessionService);
  private readonly toasts = inject(ToastService);

  protected readonly minPlayers = MIN_PLAYERS;
  protected readonly maxPlayers = MAX_PLAYERS;

  protected readonly state = this.socket.state;
  protected readonly online = computed(() => this.socket.status() === 'online');
  protected readonly code = computed(
    () => this.state()?.code ?? this.session.session()?.code ?? '',
  );
  protected readonly me = computed(() => this.state()?.me ?? 0);
  protected readonly players = computed(() => this.state()?.players ?? []);
  protected readonly count = computed(() => this.players().length);
  protected readonly isHost = computed(() => this.me() === 0);
  protected readonly canStart = computed(() => this.isHost() && this.count() >= MIN_PLAYERS);
  protected readonly emptySlots = computed(() =>
    Array.from({ length: Math.max(0, MAX_PLAYERS - this.count()) }, (_, i) => i),
  );

  protected readonly copied = signal(false);
  protected readonly starting = signal(false);

  protected async copyCode(): Promise<void> {
    const code = this.code();
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      copied = this.legacyCopy(code);
    }
    if (copied) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
      this.toasts.success(`Code copié : ${code}`);
    } else {
      this.toasts.error(`Copie impossible. Code de la partie : ${code}`);
    }
  }

  protected start(): void {
    if (!this.canStart() || this.starting()) {
      return;
    }
    this.starting.set(true);
    this.socket.start();
    setTimeout(() => this.starting.set(false), 1500);
  }

  protected leave(): void {
    this.session.clear();
  }

  private legacyCopy(text: string): boolean {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
