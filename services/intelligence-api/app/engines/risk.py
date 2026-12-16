"""Explainable Disaster Risk Engine.

Research inspiration:
- UN Sendai Framework for Disaster Risk Reduction (Hazard x Exposure x Vulnerability / Capacity).
- Multi-criteria weighted decision-support model with explicit uncertainty propagation.

IMPORTANT: Scores produced here are transparent heuristic decision-support indices (0-100),
not calibrated meteorological probabilities or scientifically validated forecasts.
Unavailable inputs are NEVER treated as zero risk.
"""

from datetime import datetime, timezone
import math

from app.schemas import (
    ExplainableRiskResult,
    FeedStatus,
    RiskAssessmentRequest,
    RiskFactorContribution,
)

MODEL_DISCLAIMER = (
    "Heuristic multi-criteria decision-support score inspired by UN Sendai risk dimensions "
    "(Hazard, Exposure, Vulnerability, Coping Capacity). Not a scientifically validated probability forecast."
)

WEIGHTS = {
    "hazard_intensity": 0.32,
    "exposure": 0.22,
    "vulnerability": 0.18,
    "infrastructure_gap": 0.14,
    "population_density": 0.14,
}


def _normalize_population_density(density: float) -> float:
    """Log-scale normalization for Indian district/urban population density (10 to 30,000+ / km2)."""
    if density <= 0:
        return 5.0
    score = (math.log10(density + 1.0) / math.log10(30001.0)) * 100.0
    return round(max(0.0, min(100.0, score)), 2)


def _freshness_penalty_and_confidence(req: RiskAssessmentRequest) -> tuple[float, float]:
    status = req.data_freshness_status
    if status == FeedStatus.OFFLINE:
        base_conf = 20.0
    elif status == FeedStatus.SIMULATED:
        base_conf = 45.0
    elif status == FeedStatus.STALE:
        base_conf = 52.0
    elif status == FeedStatus.CACHED:
        base_conf = 78.0
    else:
        base_conf = 92.0

    if req.observation_age_seconds is not None and req.observation_age_seconds > 1800:
        age_penalty = min(30.0, (req.observation_age_seconds - 1800.0) / 300.0)
        base_conf = max(15.0, base_conf - age_penalty)

    reliability_factor = 0.5 + 0.5 * req.source_reliability
    return round(base_conf * reliability_factor, 2), base_conf


def compute_explainable_risk(req: RiskAssessmentRequest) -> ExplainableRiskResult:
    missing_inputs: list[str] = []
    breakdown: list[RiskFactorContribution] = []

    # When an input is missing, assign a conservative uncertainty midpoint (50) instead of 0
    # so unavailable sensors never falsely depress risk to zero.
    CONSERVATIVE_MISSING_DEFAULT = 50.0

    if req.hazard_intensity is None:
        missing_inputs.append("hazard_intensity")
        h_val = CONSERVATIVE_MISSING_DEFAULT
        h_rationale = "Hazard intensity telemetry missing; conservative midpoint (50) applied with elevated uncertainty."
    else:
        h_val = req.hazard_intensity
        h_rationale = f"Observed hazard intensity index {h_val:.1f}/100."
    breakdown.append(
        RiskFactorContribution(
            factor="hazard_intensity",
            raw_value=req.hazard_intensity,
            normalized_score=round(h_val, 2),
            weight=WEIGHTS["hazard_intensity"],
            weighted_contribution=round(h_val * WEIGHTS["hazard_intensity"], 2),
            rationale=h_rationale,
        )
    )

    if req.exposure_index is None:
        missing_inputs.append("exposure_index")
        e_val = CONSERVATIVE_MISSING_DEFAULT
        e_rationale = "Geographic exposure index missing; conservative midpoint (50) applied."
    else:
        e_val = req.exposure_index
        e_rationale = f"Spatial asset/zone exposure index {e_val:.1f}/100."
    breakdown.append(
        RiskFactorContribution(
            factor="exposure",
            raw_value=req.exposure_index,
            normalized_score=round(e_val, 2),
            weight=WEIGHTS["exposure"],
            weighted_contribution=round(e_val * WEIGHTS["exposure"], 2),
            rationale=e_rationale,
        )
    )

    if req.vulnerability_index is None:
        missing_inputs.append("vulnerability_index")
        v_val = CONSERVATIVE_MISSING_DEFAULT
        v_rationale = "Socio-economic/structural vulnerability index missing; conservative midpoint (50) applied."
    else:
        v_val = req.vulnerability_index
        v_rationale = f"Regional vulnerability index {v_val:.1f}/100."
    breakdown.append(
        RiskFactorContribution(
            factor="vulnerability",
            raw_value=req.vulnerability_index,
            normalized_score=round(v_val, 2),
            weight=WEIGHTS["vulnerability"],
            weighted_contribution=round(v_val * WEIGHTS["vulnerability"], 2),
            rationale=v_rationale,
        )
    )

    if req.infrastructure_resilience is None:
        missing_inputs.append("infrastructure_resilience")
        infra_gap = CONSERVATIVE_MISSING_DEFAULT
        infra_rationale = "Infrastructure resilience score missing; conservative coping-gap (50) assumed."
    else:
        infra_gap = round(100.0 - req.infrastructure_resilience, 2)
        infra_rationale = (
            f"Infrastructure coping gap derived from resilience {req.infrastructure_resilience:.1f}/100."
        )
    breakdown.append(
        RiskFactorContribution(
            factor="infrastructure_gap",
            raw_value=req.infrastructure_resilience,
            normalized_score=infra_gap,
            weight=WEIGHTS["infrastructure_gap"],
            weighted_contribution=round(infra_gap * WEIGHTS["infrastructure_gap"], 2),
            rationale=infra_rationale,
        )
    )

    if req.population_density_per_km2 is None:
        missing_inputs.append("population_density_per_km2")
        pop_norm = CONSERVATIVE_MISSING_DEFAULT
        pop_rationale = "Population density data missing; conservative midpoint (50) applied."
    else:
        pop_norm = _normalize_population_density(req.population_density_per_km2)
        pop_rationale = (
            f"Log-normalized population density ({req.population_density_per_km2:.0f}/km2 -> {pop_norm:.1f}/100)."
        )
    breakdown.append(
        RiskFactorContribution(
            factor="population_density",
            raw_value=req.population_density_per_km2,
            normalized_score=pop_norm,
            weight=WEIGHTS["population_density"],
            weighted_contribution=round(pop_norm * WEIGHTS["population_density"], 2),
            rationale=pop_rationale,
        )
    )

    overall_score = round(sum(item.weighted_contribution for item in breakdown), 2)

    conf_adjusted, _ = _freshness_penalty_and_confidence(req)
    completeness_ratio = (5 - len(missing_inputs)) / 5.0
    confidence_score = round(max(5.0, min(100.0, conf_adjusted * (0.4 + 0.6 * completeness_ratio))), 2)
    uncertainty_margin = round(min(45.0, (100.0 - confidence_score) * 0.45 + len(missing_inputs) * 3.5), 2)

    # Critical safety rule: unavailable feeds / missing hazard telemetry must never report zero/low safe status
    if req.data_freshness_status == FeedStatus.OFFLINE and req.hazard_intensity is None:
        risk_level = "unknown"
    elif overall_score >= 75.0:
        risk_level = "critical"
    elif overall_score >= 55.0:
        risk_level = "high"
    elif overall_score >= 30.0:
        risk_level = "medium"
    else:
        risk_level = "low"

    return ExplainableRiskResult(
        region_code=req.region_code,
        region_name=req.region_name,
        hazard_type=req.hazard_type,
        overall_score=overall_score,
        risk_level=risk_level,
        confidence_score=confidence_score,
        uncertainty_margin=uncertainty_margin,
        data_freshness_status=req.data_freshness_status,
        factor_breakdown=breakdown,
        missing_inputs=missing_inputs,
        model_disclaimer=MODEL_DISCLAIMER,
        computed_at=datetime.now(timezone.utc),
    )

