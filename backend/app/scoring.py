from .cards import Card, CardType, Suit
from .rules import trick_winner


def round_score(bid: int, tricks_won: int, round_number: int) -> int:
    if bid == 0:
        return 10 * round_number if tricks_won == 0 else -10 * round_number
    if tricks_won == bid:
        return 20 * bid
    return -10 * abs(bid - tricks_won)


def trick_bonus(trick: list[Card]) -> int:
    winner = trick[trick_winner(trick)].card_type
    bonus = 0

    for card in trick:
        if card.value == 14:
            bonus += 20 if card.suit == Suit.NOIR else 10
        elif card.card_type == CardType.SIRENE and winner == CardType.PIRATE:
            bonus += 20
        elif card.card_type == CardType.PIRATE and winner == CardType.SKULL_KING:
            bonus += 30

    if winner == CardType.SIRENE and any(c.card_type == CardType.SKULL_KING for c in trick):
        bonus += 40

    return bonus