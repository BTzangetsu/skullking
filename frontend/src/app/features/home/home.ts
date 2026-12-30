import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService, apiErrorMessage } from '../../core/api.service';
import { SessionService } from '../../core/session.service';

@Component({
  selector: 'app-home',
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly name = signal('');
  protected readonly code = signal('');
  protected readonly loading = signal<'create' | 'join' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly logoFailed = signal(false);

  protected readonly trimmedName = computed(() => this.name().trim());
  protected readonly nameValid = computed(() => {
    const length = this.trimmedName().length;
    return length >= 1 && length <= 20;
  });
  protected readonly codeValid = computed(() => /^[A-Z0-9]{5}$/.test(this.code()));
  protected readonly busy = computed(() => this.loading() !== null);

  protected onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    if (this.error()) {
      this.error.set(null);
    }
  }

  protected onCodeInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.code.set(
      raw
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 5),
    );
    if (this.error()) {
      this.error.set(null);
    }
  }

  protected create(event: Event): void {
    event.preventDefault();
    if (!this.nameValid() || this.busy()) {
      return;
    }
    this.error.set(null);
    this.loading.set('create');
    const name = this.trimmedName();
    this.api.createGame(name).subscribe({
      next: (credentials) => {
        this.loading.set(null);
        this.session.save({ code: credentials.code, token: credentials.token, name });
      },
      error: (err: unknown) => {
        this.loading.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected join(event: Event): void {
    event.preventDefault();
    if (!this.nameValid() || !this.codeValid() || this.busy()) {
      return;
    }
    this.error.set(null);
    this.loading.set('join');
    const name = this.trimmedName();
    this.api.joinGame(this.code(), name).subscribe({
      next: (credentials) => {
        this.loading.set(null);
        this.session.save({ code: credentials.code.toUpperCase(), token: credentials.token, name });
      },
      error: (err: unknown) => {
        this.loading.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
