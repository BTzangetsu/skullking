import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PlayerState } from '../../core/models';

export interface RankedPlayer extends PlayerState {
  index: number;
  rank: number;
}

@Component({
  selector: 'app-scoreboard',
  templateUrl: './scoreboard.html',
  styleUrl: './scoreboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoreboardComponent {
  readonly players = input.required<PlayerState[]>();
  readonly me = input(0);
  readonly leave = output<void>();

  protected readonly ranked = computed<RankedPlayer[]>(() =>
    this.players()
      .map((player, index) => ({ ...player, index, rank: 0 }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr'))
      .map((player, position) => ({ ...player, rank: position + 1 })),
  );

  protected readonly podium = computed(() => {
    const ranked = this.ranked();
    return { first: ranked[0], second: ranked[1], third: ranked[2] };
  });

  protected initial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : '?';
  }
}
