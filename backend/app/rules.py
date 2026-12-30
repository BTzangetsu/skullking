from .cards import Card, CardType, Suit


def lead_suit(trick: list[Card]) -> Suit | None:
    for card in trick:
        if card.card_type == CardType.NUMEROTEE:
            return card.suit
        if card.card_type != CardType.FUITE:
            return None  # un personnage a ouvert : pas de couleur
    return None


def legal_cards(hand: list[Card], trick: list[Card]) -> list[Card]:
    suit = lead_suit(trick)
    if suit is None or not any(c.suit == suit for c in hand):
        return list(hand)
    return [c for c in hand if c.suit is None or c.suit == suit]


def trick_winner(trick: list[Card]) -> int:
    if not trick:
        raise ValueError("Le pli est vide")

    def first(card_type: CardType) -> int | None:
        return next((i for i, c in enumerate(trick) if c.card_type == card_type), None)

    king = first(CardType.SKULL_KING)
    pirate = first(CardType.PIRATE)
    mermaid = first(CardType.SIRENE)

    if king is not None:
        return mermaid if mermaid is not None else king
    if pirate is not None:
        return pirate
    if mermaid is not None:
        return mermaid

    suit = Suit.NOIR if any(c.suit == Suit.NOIR for c in trick) else lead_suit(trick)
    if suit is None:
        return 0  # que des fuites
    best = max((c for c in trick if c.suit == suit), key=lambda c: c.value)
    return trick.index(best)