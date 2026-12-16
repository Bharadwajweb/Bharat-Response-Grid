"""Background ingestion scheduler for official telemetry feeds."""

import asyncio
import logging

from app.adapters.official_feeds import ADAPTER_REGISTRY
from app.cache import cache_backend
from app.schemas import DataSourceName

logger = logging.getLogger("brg.ingestion")

MONITORED_CITIES = [
    ("visakhapatnam", 17.6868, 83.2185),
    ("chennai", 13.0827, 80.2707),
    ("bhubaneswar", 20.2961, 85.8245),
    ("mumbai", 19.0760, 72.8777),
    ("guwahati", 26.1445, 91.7362),
]


async def run_ingestion_cycle() -> dict[str, str]:
    summary: dict[str, str] = {}
    usgs = ADAPTER_REGISTRY[DataSourceName.USGS]
    usgs_env = await usgs.fetch()
    await cache_backend.set_json("feed:USGS:india", usgs_env.model_dump(mode="json"), ttl_seconds=600)
    summary["USGS"] = usgs_env.feed_status.value

    meteo = ADAPTER_REGISTRY[DataSourceName.OPEN_METEO]
    for slug, lat, lng in MONITORED_CITIES:
        env = await meteo.fetch(lat=lat, lng=lng)
        await cache_backend.set_json(f"feed:OPEN_METEO:{slug}", env.model_dump(mode="json"), ttl_seconds=600)
        summary[f"OPEN_METEO:{slug}"] = env.feed_status.value

    return summary


async def ingestion_loop(interval_seconds: int = 300) -> None:
    while True:
        try:
            res = await run_ingestion_cycle()
            logger.info("Background ingestion cycle completed: %s", res)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Background ingestion cycle error: %s", exc)
        await asyncio.sleep(interval_seconds)
