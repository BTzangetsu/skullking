from dataclasses import dataclass, field, replace

from .cards import Card, CardType, deal
from .rules import legal_cards, trick_winner
from .scoring import round_score, trick_bonus


@dataclass
class Player:
    name: str
    token: str
    hand: list[Card] = field(default_factory=list)
    bid: int | None = None
    won: int = 0
    bonus: int = 0
    score: int = 0


def card_json(card: Card) -> dict:
    suit = card.suit.value if card.suit else None
    return {"id": card.id, "type": card.card_type.value, "suit": suit, "value": card.value}


@dataclass
class Game:
    code: str
    players: list[Player] = field(default_factory=list)
    phase: str = "lobby"  # lobby, bidding, playing, finished
    round: int = 0
    turn: int = 0
    trick: list[tuple[int, Card]] = field(default_factory=list)
    last_trick: dict | None = None

    @property
    def started(self) -> bool:
        return self.phase != "lobby"

    def start(self, me: int):
        if me != 0 or self.started or len(self.players) < 2:
            raise ValueError("Seul le créateur peut lancer, à 2 joueurs minimum")
        self.next_round()

    def next_round(self):
        self.round += 1
        hands = deal(len(self.players), self.round)
        for player, hand in zip(self.players, hands):
            player.hand, player.bid, player.won, player.bonus = hand, None, 0, 0
        self.turn = (self.round - 1) % len(self.players)
        self.phase = "bidding"

    def bid(self, me: int, value: int):
        player = self.players[me]
        if self.phase != "bidding" or player.bid is not None:
            raise ValueError("Pari impossible maintenant")
        if not isinstance(value, int) or not 0 <= value <= len(player.hand):
            raise ValueError("Pari invalide")
        player.bid = value
        if all(p.bid is not None for p in self.players):
            self.phase = "playing"

    def play(self, me: int, card_id: str, play_as: str | None = None):
        if self.phase != "playing" or me != self.turn:
            raise ValueError("Ce n'est pas ton tour")
        player = self.players[me]
        card = next((c for c in player.hand if c.id == card_id), None)
        if card is None or card not in legal_cards(player.hand, [c for _, c in self.trick]):
            raise ValueError("Carte non jouable")

        played = card
        if card.card_type == CardType.TIGRESSE:
            if play_as not in ("pirate", "fuite"):
                raise ValueError("Choisis pirate ou fuite")
            played = replace(card, card_type=CardType(play_as))

        player.hand.remove(card)
        self.trick.append((me, played))

        if len(self.trick) < len(self.players):
            self.turn = (self.turn + 1) % len(self.players)
        else:
            self.end_trick()

    def end_trick(self):
        cards = [c for _, c in self.trick]
        winner = self.trick[trick_winner(cards)][0]
        self.players[winner].won += 1
        self.players[winner].bonus += trick_bonus(cards)
        self.last_trick = {
            "winner": winner,
            "cards": [{"player": i, **card_json(c)} for i, c in self.trick],
        }
        self.trick = []
        self.turn = winner
        if not self.players[winner].hand:
            self.end_round()

    def end_round(self):
        dealt = min(self.round, 70 // len(self.players))
        for p in self.players:
            p.score += round_score(p.bid, p.won, dealt)
            if p.won == p.bid:
                p.score += p.bonus
        if self.round == 10:
            self.phase = "finished"
        else:
            self.next_round()

    def state_for(self, me: int) -> dict:
        hand = self.players[me].hand
        my_turn = self.phase == "playing" and self.turn == me
        playable = legal_cards(hand, [c for _, c in self.trick]) if my_turn else []
        return {
            "type": "state",
            "code": self.code,
            "phase": self.phase,
            "round": self.round,
            "turn": self.turn,
            "me": me,
            "hand": [card_json(c) for c in hand],
            "playable": [c.id for c in playable],
            "trick": [{"player": i, **card_json(c)} for i, c in self.trick],
            "last_trick": self.last_trick,
            "players": [
                {
                    "name": p.name,
                    "score": p.score,
                    "won": p.won,
                    "has_bid": p.bid is not None,
                    # les paris restent secrets tant que tous n'ont pas parié
                    "bid": p.bid if self.phase != "bidding" or i == me else None,
                }
                for i, p in enumerate(self.players)
            ],
        }