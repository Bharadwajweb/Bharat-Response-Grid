"""Redis cache & coordination client with graceful in-memory fallback."""

from datetime import datetime, timezone
import json
import logging
from typing import Any

from redis.asyncio import Redis

from app.config import settings

logger = logging.getLogger("brg.cache")


class CacheBackend:
    def __init__(self) -> None:
        self._redis: Redis | None = None
        self._memory: dict[str, tuple[float, str]] = {}

    async def connect(self) -> None:
        if not settings.redis_url:
            return
        try:
            client = Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=2.0)
            await client.ping()
            self._redis = client
            logger.info("Connected to Redis coordination cache")
        except Exception as exc:
            logger.warning("Redis unavailable (%s); using in-memory cache fallback", exc)
            self._redis = None

    async def close(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None

    async def get_json(self, key: str) -> Any | None:
        if self._redis is not None:
            try:
                raw = await self._redis.get(key)
                return json.loads(raw) if raw else None
            except Exception:
                pass
        entry = self._memory.get(key)
        if not entry:
            return None
        expires_ts, raw = entry
        if datetime.now(timezone.utc).timestamp() > expires_ts:
            self._memory.pop(key, None)
            return None
        return json.loads(raw)

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 300) -> None:
        raw = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                await self._redis.set(key, raw, ex=ttl_seconds)
                return
            except Exception:
                pass
        expires_ts = datetime.now(timezone.utc).timestamp() + ttl_seconds
        self._memory[key] = (expires_ts, raw)


cache_backend = CacheBackend()
