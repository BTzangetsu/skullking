import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { GameSocketService } from '../../core/game-socket.service';
import {
  Card,
  GameState,
  LastTrick,
  PlayAs,
  PlayerState,
  TOTAL_ROUNDS,
  cardLabel,
  cardsDealt,
} from '../../core/models';
import { SessionService } from '../../core/session.service';
import { BidPickerComponent } from '../../shared/bid-picker/bid-picker';
import { CardComponent } from '../../shared/card/card';
import { PlayerBadgeComponent } from '../../shared/player-badge/player-badge';
import { ScoreboardComponent } from '../../shared/scoreboard/scoreboard';

interface LastTrickBanner {
  key: string;
  trick: LastTrick;
  winnerName: string;
}

interface HandCardLayout {
  card: Card;
  rotation: number;
  lift: number;
}

@Component({
  selector: 'app-game',
  imports: [CardComponent, PlayerBadgeComponent, BidPickerComponent, ScoreboardComponent],
  templateUrl: './game.html',
  styleUrl: './game.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class GameComponent {
  private readonly socket = inject(GameSocketService);
  private readonly session = inject(SessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly totalRounds = TOTAL_ROUNDS;
  protected readonly hiddenCard: Card = { id: 'dos', type: 'fuite', suit: null, value: null };

  protected readonly state = this.socket.state;
  protected readonly online = computed(() => this.socket.status() === 'online');

  protected readonly phase = computed(() => this.state()?.phase ?? 'lobby');
  protected readonly round = computed(() => this.state()?.round ?? 1);
  protected readonly me = computed(() => this.state()?.me ?? 0);
  protected readonly players = computed<PlayerState[]>(() => this.state()?.players ?? []);
  protected readonly myPlayer = computed<PlayerState | null>(() => this.players()[this.me()] ?? null);
  protected readonly hand = computed<Card[]>(() => this.state()?.hand ?? []);
  protected readonly playableIds = computed(() => new Set(this.state()?.playable ?? []));
  protected readonly trick = computed(() => this.state()?.trick ?? []);
  protected readonly myTurn = computed(() => {
    const state = this.state();
    return !!state && state.phase === 'playing' && state.turn === state.me;
  });
  protected readonly canBid = computed(() => {
    const state = this.state();
    return !!state && state.phase === 'bidding' && !state.players[state.me].has_bid;
  });
  protected readonly myBid = computed(() => this.myPlayer()?.bid ?? null);
  protected readonly bidRecorded = computed(() => this.phase() === 'bidding' && this.myBid() !== null);
  protected readonly waitingForOthers = computed(() => {
    const mine = this.myPlayer();
    return (
      this.phase() === 'bidding' &&
      !!mine &&
      mine.has_bid &&
      this.players().some((player) => !player.has_bid)
    );
  });

  protected readonly handLayout = computed<HandCardLayout[]>(() => {
    const cards = this.hand();
    const count = cards.length;
    const spread = count <= 4 ? 4.5 : count <= 7 ? 3.4 : 2.4;
    return cards.map((card, index) => {
      const offset = index - (count - 1) / 2;
      return {
        card,
        rotation: Math.round(offset * spread * 10) / 10,
        lift: Math.round(offset * offset * 1.6 * 10) / 10,
      };
    });
  });
  protected readonly handGaps = computed(() => Math.max(1, this.hand().length - 1));

  protected readonly opponents = computed(() => {
    const state = this.state();
    if (!state) {
      return [];
    }
    const list = state.players
      .map((player, index) => ({ player, index }))
      .filter((entry) => entry.index !== state.me);
    const count = list.length;
    return list.map((entry, i) => {
      const t = count <= 1 ? 0 : i / (count - 1);
      const angle = (t - 0.5) * 2;
      return {
        ...entry,
        x: 50 + Math.sin(angle * 1.05) * 37,
        y: (1 - Math.cos(angle * 1.05)) * 36,
        active: state.phase === 'playing' && state.turn === entry.index,
        cards: this.cardsLeftFor(entry.index, state),
      };
    });
  });

  protected readonly statusText = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    if (state.phase === 'finished') {
      return 'Partie terminée';
    }
    if (state.phase === 'bidding') {
      const mine = state.players[state.me];
      return mine.has_bid ? 'En attente des autres paris…' : 'À toi de parier';
    }
    if (state.phase === 'playing') {
      if (state.turn === state.me) {
        return 'À toi de jouer';
      }
      const active = state.players[state.turn];
      return active ? `Au tour de ${active.name}` : '';
    }
    return '';
  });

  protected readonly lastTrickBanner = signal<LastTrickBanner | null>(null);
  protected readonly pendingTigress = signal<Card | null>(null);
  protected readonly confirmLeave = signal(false);

  private actionLock = false;
  private actionTimer: ReturnType<typeof setTimeout> | null = null;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTrickSignature = '';

  constructor() {
    effect(() => {
      const state = this.state();
      this.actionLock = false;
      this.pendingTigress();
      if (state) {
        this.syncLastTrickBanner(state);
      }
    });

    effect(() => {
      const pending = this.pendingTigress();
      if (!pending) {
        return;
      }
      if (!this.myTurn() || !this.playableIds().has(pending.id)) {
        this.pendingTigress.set(null);
        return;
      }
      setTimeout(() => {
        this.host.nativeElement.querySelector<HTMLButtonElement>('.tigress__choice')?.focus();
      });
    });
  }

  protected isPlayable(card: Card): boolean {
    return this.myTurn() && this.playableIds().has(card.id);
  }

  protected label(card: Card): string {
    return cardLabel(card);
  }

  protected playerName(index: number): string {
    return this.players()[index]?.name ?? '';
  }

  protected backFan(count: number): number[] {
    return Array.from({ length: Math.min(Math.max(count, 0), 3) }, (_, i) => i);
  }

  protected onCardClick(card: Card): void {
    if (!this.isPlayable(card)) {
      return;
    }
    if (card.type === 'tigresse') {
      this.pendingTigress.set(card);
      return;
    }
    if (!this.guardAction()) {
      return;
    }
    this.socket.play(card.id);
  }

  protected chooseTigress(role: PlayAs): void {
    const card = this.pendingTigress();
    if (!card) {
      return;
    }
    this.pendingTigress.set(null);
    if (!this.guardAction()) {
      return;
    }
    this.socket.play(card.id, role);
  }

  protected cancelTigress(): void {
    this.pendingTigress.set(null);
  }

  protected onEscape(): void {
    if (this.pendingTigress()) {
      this.cancelTigress();
    }
  }

  protected placeBid(value: number): void {
    if (!this.canBid() || !this.guardAction()) {
      return;
    }
    this.socket.bid(value);
  }

  protected leave(): void {
    if (!this.confirmLeave()) {
      this.confirmLeave.set(true);
      if (this.leaveTimer !== null) {
        clearTimeout(this.leaveTimer);
      }
      this.leaveTimer = setTimeout(() => {
        this.confirmLeave.set(false);
        this.leaveTimer = null;
      }, 3000);
      return;
    }
    this.leaveNow();
  }

  protected leaveNow(): void {
    this.session.clear();
  }

  private guardAction(): boolean {
    if (this.actionLock) {
      return false;
    }
    this.actionLock = true;
    if (this.actionTimer !== null) {
      clearTimeout(this.actionTimer);
    }
    this.actionTimer = setTimeout(() => {
      this.actionLock = false;
      this.actionTimer = null;
    }, 1200);
    return true;
  }

  private syncLastTrickBanner(state: GameState): void {
    if (state.phase === 'finished') {
      if (this.bannerTimer !== null) {
        clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
      }
      this.lastTrickBanner.set(null);
      return;
    }
    const trick = state.last_trick;
    if (!trick) {
      return;
    }
    const signature = `${state.round}|${trick.winner}|${trick.cards
      .map((card) => `${card.player}-${card.id}`)
      .join(',')}`;
    if (signature === this.lastTrickSignature) {
      return;
    }
    this.lastTrickSignature = signature;
    this.lastTrickBanner.set({
      key: signature,
      trick,
      winnerName: state.players[trick.winner]?.name ?? '',
    });
    if (this.bannerTimer !== null) {
      clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = setTimeout(() => {
      this.lastTrickBanner.set(null);
      this.bannerTimer = null;
    }, 4500);
  }

  private cardsLeftFor(index: number, state: GameState): number {
    if (state.phase === 'lobby' || state.phase === 'finished') {
      return 0;
    }
    const dealt = cardsDealt(state.players.length, state.round);
    if (state.phase === 'bidding') {
      return dealt;
    }
    const completed = state.players.reduce((total, player) => total + player.won, 0);
    const playedNow = state.trick.some((card) => card.player === index) ? 1 : 0;
    return Math.max(0, dealt - completed - playedNow);
  }
}
