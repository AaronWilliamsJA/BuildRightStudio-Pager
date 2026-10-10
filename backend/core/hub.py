"""Realtime hub: live WebSocket connections, presence and voice state.

State is in-process memory, so the backend must run as a single worker
(the default on Render). Each connection has its own outbound queue and
writer task, so one slow client can never stall a broadcast.
"""
import asyncio
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, Iterable, Optional, Set

from fastapi import WebSocket

from backend.core.config import ADMIN_ROLES, logger

QUEUE_LIMIT = 512
START_TIME = time.time()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Connection:
    def __init__(self, ws: WebSocket, user: dict, session_id: str, ip: Optional[str], user_agent: str,
                 device_id: Optional[str], client: str):
        self.id = uuid.uuid4().hex
        self.ws = ws
        self.user_id = str(user["id"])
        self.username = user["username"]
        self.role = user.get("role") or "Field Responder"
        self.session_id = str(session_id)
        self.ip = ip
        self.user_agent = user_agent
        self.device_id = device_id
        self.client = client
        self.connected_at = _now_iso()
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=QUEUE_LIMIT)
        self.writer: Optional[asyncio.Task] = None
        self.closed = False

    @property
    def is_admin(self) -> bool:
        return self.role in ADMIN_ROLES

    def start(self):
        self.writer = asyncio.create_task(self._write_loop())

    async def _write_loop(self):
        try:
            while True:
                item = await self.queue.get()
                if item is None:
                    break
                await self.ws.send_json(item)
        except Exception:
            pass
        finally:
            self.closed = True

    def send(self, event: dict):
        if self.closed:
            return
        try:
            self.queue.put_nowait(event)
        except asyncio.QueueFull:
            logger.warning("Outbound queue full for %s (%s); dropping connection", self.username, self.id)
            self.closed = True
            asyncio.create_task(self.close(4008, "Client too slow"))

    async def close(self, code: int = 1000, reason: str = ""):
        self.closed = True
        try:
            self.queue.put_nowait(None)
        except asyncio.QueueFull:
            pass
        try:
            await self.ws.close(code=code, reason=reason)
        except Exception:
            pass

    def describe(self) -> dict:
        return {
            "connection_id": self.id,
            "user_id": self.user_id,
            "username": self.username,
            "role": self.role,
            "session_id": self.session_id,
            "device_id": self.device_id,
            "client": self.client,
            "ip_address": self.ip,
            "user_agent": self.user_agent,
            "connected_at": self.connected_at,
        }


class Hub:
    def __init__(self):
        self.connections: Dict[str, Connection] = {}
        self.by_user: Dict[str, Set[str]] = {}
        self.voice_states: Dict[str, dict] = {}
        self.pending_offline: Dict[str, asyncio.Task] = {}
        self.loop: Optional[asyncio.AbstractEventLoop] = None
        self._background: Set[asyncio.Task] = set()

    def spawn(self, coro) -> asyncio.Task:
        """Fire-and-forget a coroutine while keeping a reference so it isn't garbage collected."""
        task = asyncio.ensure_future(coro, loop=self.loop)
        self._background.add(task)
        task.add_done_callback(self._background.discard)
        return task

    def spawn_threadsafe(self, fn, *args, **kwargs):
        """Run a blocking function in a worker thread, scheduled from any thread."""
        if not self.loop:
            fn(*args, **kwargs)
            return
        self.call_threadsafe(lambda: self.spawn(asyncio.to_thread(fn, *args, **kwargs)))

    # ------------------------------------------------------------ lifecycle
    def bind_loop(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop

    def add(self, conn: Connection) -> bool:
        """Register a connection. Returns True if the user just came online."""
        was_online = self.is_online(conn.user_id) or conn.user_id in self.pending_offline
        pending = self.pending_offline.pop(conn.user_id, None)
        if pending:
            pending.cancel()
        self.connections[conn.id] = conn
        self.by_user.setdefault(conn.user_id, set()).add(conn.id)
        conn.start()
        return not was_online

    def remove(self, conn: Connection) -> bool:
        """Unregister a connection. Returns True if it was the user's last one."""
        self.connections.pop(conn.id, None)
        ids = self.by_user.get(conn.user_id)
        if ids is not None:
            ids.discard(conn.id)
            if not ids:
                del self.by_user[conn.user_id]
                return True
        return False

    def is_online(self, user_id) -> bool:
        return bool(self.by_user.get(str(user_id)))

    def online_user_ids(self) -> Set[str]:
        return set(self.by_user.keys())

    def user_connections(self, user_id) -> list:
        return [self.connections[c] for c in self.by_user.get(str(user_id), ()) if c in self.connections]

    def connection_count(self) -> int:
        return len(self.connections)

    def describe_connections(self) -> list:
        return [c.describe() for c in self.connections.values()]

    # ------------------------------------------------------------ emitting
    def emit(self, event_type: str, data, *, user_ids: Optional[Iterable] = None, admins_only: bool = False,
             exclude_connection: Optional[str] = None):
        event = {"t": event_type, "d": data}
        if user_ids is not None:
            targets = []
            for uid in {str(u) for u in user_ids}:
                targets.extend(self.user_connections(uid))
        else:
            targets = list(self.connections.values())
        for conn in targets:
            if admins_only and not conn.is_admin:
                continue
            if exclude_connection and conn.id == exclude_connection:
                continue
            conn.send(event)

    def emit_threadsafe(self, event_type: str, data, **kwargs):
        """Emit from synchronous code running in a worker thread."""
        if not self.loop:
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is self.loop:
            self.emit(event_type, data, **kwargs)
        else:
            self.loop.call_soon_threadsafe(lambda: self.emit(event_type, data, **kwargs))

    def call_threadsafe(self, fn, *args):
        if not self.loop:
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is self.loop:
            fn(*args)
        else:
            self.loop.call_soon_threadsafe(fn, *args)

    # ------------------------------------------------------------ admin actions
    def close_where(self, predicate, code: int, reason: str, notice: Optional[dict] = None) -> int:
        count = 0
        for conn in list(self.connections.values()):
            if predicate(conn):
                if notice:
                    conn.send(notice)
                asyncio.ensure_future(self._close_later(conn, code, reason), loop=self.loop)
                count += 1
        return count

    @staticmethod
    async def _close_later(conn: Connection, code: int, reason: str):
        await asyncio.sleep(0.2)  # let the notice flush first
        await conn.close(code, reason)

    def update_user(self, user_id, *, role: Optional[str] = None, username: Optional[str] = None):
        for conn in self.user_connections(user_id):
            if role:
                conn.role = role
            if username:
                conn.username = username

    # ------------------------------------------------------------ voice
    def set_voice_state(self, user_id: str, state: Optional[dict]):
        if state is None:
            return self.voice_states.pop(user_id, None)
        self.voice_states[user_id] = state
        return state

    def voice_state_list(self) -> list:
        return [{"user_id": uid, **state} for uid, state in self.voice_states.items()]


hub = Hub()
