"""Statistical Anomaly Detection for incoming environmental & hazard telemetry."""

import math
from app.schemas import AnomalyCheckRequest, AnomalyCheckResult


def detect_observation_anomaly(req: AnomalyCheckRequest) -> AnomalyCheckResult:
    n = len(req.historical_values)
    mean = sum(req.historical_values) / n
    variance = sum((x - mean) ** 2 for x in req.historical_values) / max(1, n - 1)
    std_dev = math.sqrt(variance)

    if std_dev < 1e-6:
        z_score = 0.0 if abs(req.latest_value - mean) < 1e-6 else (10.0 if req.latest_value > mean else -10.0)
    else:
        z_score = (req.latest_value - mean) / std_dev

    sorted_vals = sorted(req.historical_values)
    q1 = sorted_vals[int(0.25 * (n - 1))]
    q3 = sorted_vals[int(0.75 * (n - 1))]
    iqr = q3 - q1
    iqr_outlier = False
    if iqr > 0:
        iqr_outlier = req.latest_value < (q1 - 1.5 * iqr) or req.latest_value > (q3 + 1.5 * iqr)

    bounds_violated = False
    if req.physical_min is not None and req.latest_value < req.physical_min:
        bounds_violated = True
    if req.physical_max is not None and req.latest_value > req.physical_max:
        bounds_violated = True

    abs_z = abs(z_score)
    if bounds_violated or abs_z >= 3.5:
        severity = "severe_anomaly"
        is_anomaly = True
    elif abs_z >= 2.2 or iqr_outlier:
        severity = "moderate_anomaly"
        is_anomaly = True
    else:
        severity = "normal"
        is_anomaly = False

    if bounds_violated:
        explanation = (
            f"{req.metric_name} reading {req.latest_value} {req.unit} violates configured physical bounds "
            f"[{req.physical_min}, {req.physical_max}]. Likely sensor fault or extreme event."
        )
    elif is_anomaly:
        explanation = (
            f"{req.metric_name} reading {req.latest_value} {req.unit} deviates by z={z_score:.2f} "
            f"from baseline mean {mean:.2f} {req.unit} (IQR outlier={iqr_outlier})."
        )
    else:
        explanation = (
            f"{req.metric_name} reading {req.latest_value} {req.unit} is within expected baseline range "
            f"(mean={mean:.2f}, z={z_score:.2f})."
        )

    return AnomalyCheckResult(
        metric_name=req.metric_name,
        latest_value=round(req.latest_value, 3),
        mean=round(mean, 3),
        std_dev=round(std_dev, 3),
        z_score=round(z_score, 3),
        iqr_outlier=iqr_outlier,
        physical_bounds_violated=bounds_violated,
        is_anomaly=is_anomaly,
        severity=severity,
        explanation=explanation,
    )

