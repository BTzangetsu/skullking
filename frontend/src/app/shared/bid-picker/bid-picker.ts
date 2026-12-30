import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';

@Component({
  selector: 'app-bid-picker',
  templateUrl: './bid-picker.html',
  styleUrl: './bid-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BidPickerComponent {
  readonly max = input.required<number>();
  readonly confirmed = output<number>();

  protected readonly options = computed(() => Array.from({ length: this.max() + 1 }, (_, i) => i));
  protected readonly selected = linkedSignal<number | null>(() => {
    this.max();
    return null;
  });

  protected select(value: number): void {
    this.selected.set(value);
  }

  protected confirm(): void {
    const value = this.selected();
    if (value !== null) {
      this.confirmed.emit(value);
    }
  }
}
