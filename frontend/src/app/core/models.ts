export type Suit = 'vert' | 'jaune' | 'violet' | 'noir';

export type CardType =
  | 'numerotee'
  | 'fuite'
  | 'pirate'
  | 'sirene'
  | 'skull_king'
  | 'tigresse';

export type PlayAs = 'pirate' | 'fuite';

export type Phase = 'lobby' | 'bidding' | 'playing' | 'finished';

export interface Card {
  id: string;
  type: CardType;
  suit: Suit | null;
  value: number | null;
}

export interface TrickCard extends Card {
  player: number;
}

export interface LastTrick {
  winner: number;
  cards: TrickCard[];
}

export interface PlayerState {
  name: string;
  score: number;
  won: number;
  has_bid: boolean;
  bid: number | null;
}

export interface GameState {
  type: 'state';
  code: string;
  phase: Phase;
  round: number;
  turn: number;
  me: number;
  hand: Card[];
  playable: string[];
  trick: TrickCard[];
  last_trick: LastTrick | null;
  players: PlayerState[];
}

export interface ServerError {
  type: 'error';
  message: string;
}

export type ServerMessage = GameState | ServerError;

export type ClientAction =
  | { action: 'start' }
  | { action: 'bid'; value: number }
  | { action: 'play'; card: string; as?: PlayAs };

export interface Credentials {
  code: string;
  token: string;
}

export interface Session extends Credentials {
  name: string;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 7;
export const TOTAL_ROUNDS = 10;
export const DECK_SIZE = 70;

export const SUIT_LABELS: Record<Suit, string> = {
  vert: 'Vert',
  jaune: 'Jaune',
  violet: 'Violet',
  noir: 'Noir',
};

export function cardImageName(card: Card): string {
  if (card.type === 'numerotee') {
    return card.suit ?? 'noir';
  }
  if (card.type === 'fuite') {
    return 'fuite';
  }
  return card.id;
}

export function cardLabel(card: Card): string {
  switch (card.type) {
    case 'numerotee': {
      const suit = card.suit ? SUIT_LABELS[card.suit] : '';
      return `${suit} ${card.value ?? ''}`.trim();
    }
    case 'fuite':
      return 'Fuite';
    case 'pirate':
      return 'Pirate';
    case 'sirene':
      return 'Sirène';
    case 'skull_king':
      return 'Skull King';
    case 'tigresse':
      return 'Tigresse';
  }
}

export function cardsDealt(players: number, round: number): number {
  if (players <= 0) {
    return 0;
  }
  return Math.min(round, Math.floor(DECK_SIZE / players));
}
