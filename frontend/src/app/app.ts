import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { GameSocketService } from './core/game-socket.service';
import { SessionService } from './core/session.service';
import { GameComponent } from './features/game/game';
import { HomeComponent } from './features/home/home';
import { LobbyComponent } from './features/lobby/lobby';
import { ToastContainerComponent } from './shared/toast/toast';

@Component({
  selector: 'app-root',
  imports: [HomeComponent, LobbyComponent, GameComponent, ToastContainerComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly session = inject(SessionService);
  private readonly socket = inject(GameSocketService);

  protected readonly sessionState = this.session.session;
  protected readonly gameState = this.socket.state;
  protected readonly fatal = this.socket.fatal;

  constructor() {
    effect(() => {
      const session = this.session.session();
      if (session) {
        this.socket.connect(session);
      } else {
        this.socket.disconnect();
      }
    });
  }

  protected leave(): void {
    this.session.clear();
  }
}
