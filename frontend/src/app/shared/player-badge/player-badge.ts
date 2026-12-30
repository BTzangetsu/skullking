import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-player-badge',
  templateUrl: './player-badge.html',
  styleUrl: './player-badge.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.badge-host--stacked]': 'stacked()',
  },
})
export class PlayerBadgeComponent {
  readonly name = input.required<string>();
  readonly score = input(0);
  readonly won = input(0);
  readonly bid = input<number | null>(null);
  readonly hasBid = input(false);
  readonly active = input(false);
  readonly stacked = input(false);
  readonly isMe = input(false);
  readonly isHost = input(false);

  protected readonly initial = computed(() => {
    const trimmed = this.name().trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : '?';
  });

  protected readonly bidText = computed(() => {
    const bid = this.bid();
    if (bid !== null) {
      return String(bid);
    }
    return this.hasBid() ? '✓' : '?';
  });

  protected readonly bidTitle = computed(() => {
    const bid = this.bid();
    if (bid !== null) {
      return `Pari : ${bid}`;
    }
    return this.hasBid() ? 'Pari enregistré (secret)' : 'Pari en attente';
  });
}
