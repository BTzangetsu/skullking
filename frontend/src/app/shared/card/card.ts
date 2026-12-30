import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Card, SUIT_LABELS, cardImageName, cardLabel } from '../../core/models';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-card',
  templateUrl: './card.html',
  styleUrl: './card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-size]': 'size()',
  },
})
export class CardComponent {
  readonly card = input.required<Card>();
  readonly faceDown = input(false);
  readonly playable = input(false);
  readonly disabled = input(false);
  readonly size = input<CardSize>('md');

  protected readonly failed = linkedSignal<boolean>(() => {
    this.card();
    this.faceDown();
    return false;
  });

  protected readonly imageSrc = computed(() => `assets/${cardImageName(this.card())}.png`);
  protected readonly label = computed(() => cardLabel(this.card()));
  protected readonly numbered = computed(() => this.card().type === 'numerotee');
  protected readonly suitLabel = computed(() => {
    const suit = this.card().suit;
    return suit ? SUIT_LABELS[suit] : '';
  });
}
