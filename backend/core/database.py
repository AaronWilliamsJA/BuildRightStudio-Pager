"""Postgres access helpers.

The pool is synchronous (psycopg 3). HTTP handlers are plain ``def`` functions,
so FastAPI runs them in its thread pool. Async code (the WebSocket gateway and
background loops) must go through :func:`run` so a query never blocks the
event loop.
"""
import asyncio
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from backend.core.config import DATABASE_URL, DB_POOL_MIN, DB_POOL_MAX, logger

pool = ConnectionPool(
    conninfo=DATABASE_URL,
    min_size=DB_POOL_MIN,
    max_size=DB_POOL_MAX,
    # prepare_threshold=None keeps us compatible with PgBouncer / Supabase poolers.
    kwargs={"row_factory": dict_row, "prepare_threshold": None},
    # Render free instances sleep; drop dead connections instead of erroring.
    check=ConnectionPool.check_connection,
    max_idle=300,
    open=False,
    name="pager-pool",
)


def open_pool():
    pool.open(wait=True, timeout=30)
    logger.info("Database pool opened (min=%s max=%s)", DB_POOL_MIN, DB_POOL_MAX)


def close_pool():
    pool.close()


def fetch_one(sql: str, params=None):
    with pool.connection() as conn:
        return conn.execute(sql, params).fetchone()


def fetch_all(sql: str, params=None) -> list:
    with pool.connection() as conn:
        return conn.execute(sql, params).fetchall()


def fetch_value(sql: str, params=None, default=None):
    row = fetch_one(sql, params)
    if not row:
        return default
    return next(iter(row.values()))


def execute(sql: str, params=None) -> int:
    with pool.connection() as conn:
        return conn.execute(sql, params).rowcount


@contextmanager
def transaction():
    """Yield a connection inside a transaction (committed on success)."""
    with pool.connection() as conn:
        with conn.transaction():
            yield conn


async def run(fn, *args, **kwargs):
    """Run a blocking DB function off the event loop."""
    return await asyncio.to_thread(fn, *args, **kwargs)
