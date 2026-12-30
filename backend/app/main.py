import asyncio
import json
import secrets

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from fastapi import WebSocket, WebSocketDisconnect

from .game import Game, Player

from .cards import MAX_JOUEURS

app = FastAPI()

# Sans I, O, 0 et 1, trop faciles à confondre
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"



games: dict[str, Game] = {}


class PlayerRequest(BaseModel):
    name: str = Field(min_length=1, max_length=20)


def generate_code() -> str:
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(5))
        if code not in games:
            return code


def add_player(game: Game, name: str) -> dict:
    player = Player(name, secrets.token_urlsafe(16))
    game.players.append(player)
    return {"code": game.code, "token": player.token}


@app.post("/api/games", status_code=201)
def create_game(request: PlayerRequest):
    game = Game(generate_code())
    games[game.code] = game
    return add_player(game, request.name)


@app.post("/api/games/{code}/join")
def join_game(code: str, request: PlayerRequest):
    game = games.get(code.upper())
    if game is None:
        raise HTTPException(404, "Partie introuvable")
    if game.started:
        raise HTTPException(409, "La partie a déjà commencé")
    if len(game.players) >= MAX_JOUEURS:
        raise HTTPException(409, "La partie est complète")
    return add_player(game, request.name)


class ConnectionManager:
    """Connexions WebSocket par partie et par joueur (index dans game.players)."""

    def __init__(self) -> None:
        self._sockets: dict[str, dict[int, WebSocket]] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    def lock(self, code: str) -> asyncio.Lock:
        return self._locks.setdefault(code, asyncio.Lock())

    def get(self, code: str, index: int) -> WebSocket | None:
        return self._sockets.get(code, {}).get(index)

    def register(self, code: str, index: int, websocket: WebSocket) -> None:
        self._sockets.setdefault(code, {})[index] = websocket

    def unregister(self, code: str, index: int, websocket: WebSocket) -> None:
        sockets = self._sockets.get(code)
        if sockets is not None and sockets.get(index) is websocket:
            del sockets[index]
            if not sockets:
                self._sockets.pop(code, None)

    async def send_state(self, game: Game, index: int) -> None:
        websocket = self._sockets.get(game.code, {}).get(index)
        if websocket is None:
            return
        try:
            await websocket.send_json(game.state_for(index))
        except Exception:
            self.unregister(game.code, index, websocket)

    async def broadcast_state(self, game: Game) -> None:
        for index in list(self._sockets.get(game.code, {})):
            await self.send_state(game, index)


manager = ConnectionManager()


async def handle_action(game: Game, me: int, data: dict, websocket: WebSocket) -> bool:
    action = data.get("action")
    try:
        if action == "start":
            game.start(me)
        elif action == "bid":
            value = data.get("value")
            if isinstance(value, bool) or not isinstance(value, int):
                raise ValueError("Pari invalide")
            game.bid(me, value)
        elif action == "play":
            card = data.get("card")
            play_as = data.get("as")
            if not isinstance(card, str):
                raise ValueError("Carte non jouable")
            if play_as is not None and not isinstance(play_as, str):
                raise ValueError("Choisis pirate ou fuite")
            game.play(me, card, play_as)
        else:
            raise ValueError("Action inconnue")
    except ValueError as exc:
        await websocket.send_json({"type": "error", "message": str(exc)})
        return False
    return True


@app.websocket("/api/ws/{code}")
async def game_socket(websocket: WebSocket, code: str, token: str = ""):
    normalized = code.upper()
    game = games.get(normalized)
    index = None
    if game is not None:
        index = next(
            (i for i, p in enumerate(game.players) if secrets.compare_digest(p.token, token)),
            None,
        )

    await websocket.accept()
    if game is None or index is None:
        message = "Partie introuvable" if game is None else "Jeton invalide"
        await websocket.send_json({"type": "error", "message": message})
        await websocket.close(code=4404 if game is None else 4401)
        return

    previous = manager.get(game.code, index)
    manager.register(game.code, index, websocket)
    if previous is not None and previous is not websocket:
        try:
            await previous.close(code=4000)
        except Exception:
            pass

    try:
        async with manager.lock(game.code):
            await manager.send_state(game, index)
            await manager.broadcast_state(game)

        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Message invalide"})
                continue
            if not isinstance(data, dict):
                await websocket.send_json({"type": "error", "message": "Message invalide"})
                continue

            async with manager.lock(game.code):
                changed = await handle_action(game, index, data, websocket)
                if changed:
                    await manager.broadcast_state(game)
    except WebSocketDisconnect:
        pass
    finally:
        manager.unregister(normalized, index, websocket)