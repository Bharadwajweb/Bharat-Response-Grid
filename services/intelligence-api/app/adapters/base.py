"""Base adapter with timeout, retry, response validation, and cache fallback."""

from abc import ABC, abstractmethod
from datetime import datetime, timezone
import logging
from typing import Any

import httpx

from app.config import settings
from app.engines.confidence import compute_data_confidence
from app.schemas import DataConfidenceRequest, DataSourceName, FeedStatus, ObservationEnvelope

logger = logging.getLogger("brg.adapters")


class BaseDataAdapter(ABC):
    source: DataSourceName
    source_url: str
    license_note: str
    expected_fields: list[str] = []

    def __init__(self) -> None:
        self._cache: dict[str, tuple[datetime, list[dict[str, Any]], datetime | None]] = {}

    @abstractmethod
    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        """Fetch raw payload from upstream API."""

    @abstractmethod
    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        """Validate response structure and normalize records. Returns (records, observed_at, validation_errors)."""

    def _cache_key(self, **params: Any) -> str:
        items = sorted((k, str(v)) for k, v in params.items())
        return f"{self.source.value}:{items}"

    def _build_envelope(
        self,
        *,
        feed_status: FeedStatus,
        records: list[dict[str, Any]],
        observed_at: datetime | None,
        is_available: bool,
        error: str | None = None,
        validation_errors: list[str] | None = None,
    ) -> ObservationEnvelope:
        now = datetime.now(timezone.utc)
        age_seconds = None
        if observed_at is not None:
            obs_utc = observed_at if observed_at.tzinfo else observed_at.replace(tzinfo=timezone.utc)
            age_seconds = round(max(0.0, (now - obs_utc).total_seconds()), 2)

        present_fields = list(records[0].keys()) if records else []
        conf = compute_data_confidence(
            DataConfidenceRequest(
                source=self.source,
                feed_status=feed_status,
                observed_at=observed_at,
                expected_fields=self.expected_fields,
                present_fields=present_fields,
                schema_valid=not bool(validation_errors),
            )
        )
        return ObservationEnvelope(
            source=self.source,
            feed_status=feed_status,
            observed_at=observed_at,
            ingested_at=now,
            age_seconds=age_seconds,
            confidence_score=conf.confidence_score,
            source_url=self.source_url,
            license_note=self.license_note,
            is_available=is_available,
            error=error,
            validation_errors=validation_errors or [],
            records=records,
        )

    async def fetch(self, transport: httpx.AsyncBaseTransport | None = None, **params: Any) -> ObservationEnvelope:
        key = self._cache_key(**params)
        last_error: str | None = None

        for attempt in range(settings.http_max_retries + 1):
            try:
                async with httpx.AsyncClient(
                    timeout=settings.http_timeout_seconds,
                    transport=transport,
                    follow_redirects=True,
                ) as client:
                    raw = await self.fetch_raw(client, **params)
                records, observed_at, val_errors = self.validate_and_normalize(raw)
                if val_errors:
                    last_error = f"Validation failed: {'; '.join(val_errors)}"
                    logger.warning("Adapter %s validation errors: %s", self.source.value, last_error)
                    break

                now = datetime.now(timezone.utc)
                self._cache[key] = (now, records, observed_at)
                return self._build_envelope(
                    feed_status=FeedStatus.LIVE,
                    records=records,
                    observed_at=observed_at or now,
                    is_available=True,
                )
            except (httpx.HTTPError, ValueError, RuntimeError) as exc:
                last_error = str(exc)
                logger.warning("Adapter %s attempt %d failed: %s", self.source.value, attempt + 1, last_error)

        # Graceful fallback to cache if available — never invent live responses
        if key in self._cache:
            cached_at, cached_records, cached_obs = self._cache[key]
            age = (datetime.now(timezone.utc) - cached_at).total_seconds()
            status = FeedStatus.STALE if age > settings.stale_after_seconds else FeedStatus.CACHED
            return self._build_envelope(
                feed_status=status,
                records=cached_records,
                observed_at=cached_obs or cached_at,
                is_available=True,
                error=f"Upstream unavailable ({last_error}); serving {status.value} snapshot.",
            )

        return self._build_envelope(
            feed_status=FeedStatus.OFFLINE,
            records=[],
            observed_at=None,
            is_available=False,
            error=last_error or "Upstream unavailable and no cached data exists.",
        )

