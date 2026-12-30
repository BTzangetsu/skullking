import random
from dataclasses import dataclass
from enum import Enum


class CardType(Enum):
    NUMEROTEE = "numerotee"
    FUITE = "fuite"
    PIRATE = "pirate"
    SIRENE = "sirene"
    SKULL_KING = "skull_king"
    TIGRESSE = "tigresse"


class Suit(Enum):
    VERT = "vert"
    JAUNE = "jaune"
    VIOLET = "violet"
    NOIR = "noir"  # atout


@dataclass(frozen=True)
class Card:
    id: str
    card_type: CardType
    suit: Suit | None = None
    value: int | None = None


SPECIALES = {
    CardType.FUITE: 5,
    CardType.PIRATE: 5,
    CardType.SIRENE: 2,
    CardType.SKULL_KING: 1,
    CardType.TIGRESSE: 1,
}

MIN_JOUEURS = 2
MAX_JOUEURS = 7


def build_deck() -> list[Card]:
    numerotees = [
        Card(f"{suit.value}-{value}", CardType.NUMEROTEE, suit, value)
        for suit in Suit
        for value in range(1, 15)
    ]
    speciales = [
        Card(f"{card_type.value}-{i}", card_type)
        for card_type, quantite in SPECIALES.items()
        for i in range(1, quantite + 1)
    ]
    return numerotees + speciales


def deal(nb_players: int, round_number: int) -> list[list[Card]]:
    if not MIN_JOUEURS <= nb_players <= MAX_JOUEURS:
        raise ValueError("Il faut entre 2 et 7 joueurs")
    if not 1 <= round_number <= 10:
        raise ValueError("La manche doit être entre 1 et 10")

    deck = build_deck()
    random.shuffle(deck)
    n = min(round_number, len(deck) // nb_players)
    return [deck[i * n:(i + 1) * n] for i in range(nb_players)]