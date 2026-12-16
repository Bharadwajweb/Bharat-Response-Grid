"""Data Confidence Engine.

Evaluates observation trustworthiness using source reliability, temporal freshness,
field completeness, and schema validation status.
"""

from datetime import datetime, timezone

from app.schemas import DataConfidenceRequest, DataConfidenceResult, DataSourceName, FeedStatus

SOURCE_RELIABILITY_PRIORS: dict[DataSourceName, float] = {
    DataSourceName.IMD: 0.95,
    DataSourceName.CWC: 0.94,
    DataSourceName.INCOIS: 0.94,
    DataSourceName.USGS: 0.97,
    DataSourceName.NASA_FIRMS: 0.92,
    DataSourceName.ISRO_BHUVAN: 0.93,
    DataSourceName.OPEN_METEO: 0.88,
    DataSourceName.OSM: 0.82,
}


def compute_data_confidence(req: DataConfidenceRequest) -> DataConfidenceResult:
    notes: list[str] = []
    prior = SOURCE_RELIABILITY_PRIORS.get(req.source, 0.70)
    reliability_component = round(prior * 100.0, 2)

    # Freshness decay
    now = datetime.now(timezone.utc)
    if req.feed_status == FeedStatus.OFFLINE:
        freshness_component = 0.0
        notes.append("Source feed is OFFLINE; observation cannot be verified.")
    elif req.feed_status == FeedStatus.SIMULATED:
        freshness_component = 40.0
        notes.append("Data is marked SIMULATED; do not treat as live operational telemetry.")
    elif req.observed_at is None:
        freshness_component = 25.0
        notes.append("Observation timestamp missing; freshness penalized.")
    else:
        observed_utc = req.observed_at if req.observed_at.tzinfo else req.observed_at.replace(tzinfo=timezone.utc)
        age_sec = max(0.0, (now - observed_utc).total_seconds())
        if age_sec <= 300:
            freshness_component = 100.0
        elif age_sec <= 1800:
            freshness_component = round(100.0 - ((age_sec - 300.0) / 1500.0) * 30.0, 2)
        elif age_sec <= 7200:
            freshness_component = round(70.0 - ((age_sec - 1800.0) / 5400.0) * 40.0, 2)
            notes.append(f"Observation is aging ({round(age_sec / 60)} min old).")
        else:
            freshness_component = 15.0
            notes.append(f"Observation is STALE ({round(age_sec / 3600, 1)} hours old).")

    # Completeness
    if req.expected_fields:
        present_set = set(req.present_fields)
        matched = sum(1 for f in req.expected_fields if f in present_set)
        completeness_component = round((matched / len(req.expected_fields)) * 100.0, 2)
        missing_count = len(req.expected_fields) - matched
        if missing_count > 0:
            notes.append(f"{missing_count} expected telemetry field(s) missing.")
    else:
        completeness_component = 100.0 if req.feed_status != FeedStatus.OFFLINE else 0.0

    validation_component = 100.0 if req.schema_valid else 20.0
    if not req.schema_valid:
        notes.append("External payload failed schema validation.")

    # Weighted aggregation
    confidence = round(
        0.30 * reliability_component
        + 0.35 * freshness_component
        + 0.20 * completeness_component
        + 0.15 * validation_component,
        2,
    )

    if req.feed_status == FeedStatus.OFFLINE:
        confidence = min(confidence, 15.0)
    elif req.feed_status == FeedStatus.STALE:
        confidence = min(confidence, 55.0)

    return DataConfidenceResult(
        confidence_score=confidence,
        reliability_component=reliability_component,
        freshness_component=freshness_component,
        completeness_component=completeness_component,
        validation_component=validation_component,
        freshness_status=req.feed_status,
        notes=notes,
    )

