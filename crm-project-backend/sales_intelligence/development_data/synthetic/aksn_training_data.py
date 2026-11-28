"""
AKSN-specific synthetic lead conversion training data.

All records are fabricated for development and model testing.
They are not actual customer records or verified conversion outcomes.

Feature schema is identical to the shared Sales Intelligence model.
"""

import random

random.seed(2026)

AKSN_SOURCE_QUALITY_MAP = {
    "cold_call": 0.45,
    "visit": 0.65,
    "new visit": 0.65,
}

AKSN_STAGE_STRENGTH_MAP = {
    "new_lead": 0.30,
    "contacted": 0.45,
    "requirement_gathering": 0.65,
    "proposal_sent": 0.85,
    "negotiation": 0.95,
}

AKSN_FOLLOWUP_DISTRIBUTION = [0, 1, 3, 4, 5, 6, 9, 11]
AKSN_FOLLOWUP_WEIGHTS = [13, 1, 12, 4, 4, 4, 2, 1]

AKSN_QUOTATION_VALUES = [
    354, 472, 5310, 9558, 26550
]


def calculate_conversion_tendency(
    source_quality,
    stage_strength,
    followup_count,
    engagement_level,
    has_quotation,
    quote_value,
    is_qualified,
    is_service_lead,
    lead_age_days,
    activity_age_days,
):
    score = source_quality * 15
    score += stage_strength * 20

    if followup_count >= 3:
        score += 15
    elif followup_count == 2:
        score += 10
    elif followup_count == 1:
        score += 5

    score += engagement_level * 15

    if has_quotation:
        score += 10

    if quote_value > 25000:
        score += 15
    elif quote_value > 10000:
        score += 10
    elif quote_value > 0:
        score += 5

    if is_qualified:
        score += 10

    if is_service_lead:
        score -= 2

    if activity_age_days <= 30:
        score += 5
    elif activity_age_days <= 60:
        score += 2

    if lead_age_days <= 60:
        score += 2

    score += random.randint(-8, 8)
    return score


def generate_record(index):
    # AKSN source distribution: 29 cold calls, 8 visits,
    # and 4 new visits out of 41 observed leads.
    source = random.choices(
        ["cold_call", "visit", "new visit"],
        weights=[29, 8, 4],
        k=1,
    )[0]

    source_quality = AKSN_SOURCE_QUALITY_MAP[source]

    # Observed AKSN pipeline distribution.
    stage = random.choices(
        [
            "contacted",
            "new_lead",
            "proposal_sent",
            "negotiation",
            "requirement_gathering",
        ],
        weights=[25, 12, 2, 1, 1],
        k=1,
    )[0]

    stage_strength = AKSN_STAGE_STRENGTH_MAP[stage]

    # Observed follow-up count distribution.
    followup_count = random.choices(
        AKSN_FOLLOWUP_DISTRIBUTION,
        weights=AKSN_FOLLOWUP_WEIGHTS,
        k=1,
    )[0]

    if followup_count >= 3:
        engagement_level = 1.0
    elif followup_count == 2:
        engagement_level = 0.7
    elif followup_count == 1:
        engagement_level = 0.4
    else:
        engagement_level = 0.0

    # AKSN has quotations for only 2 of 41 leads.
    has_quotation = random.choices(
        [0, 1],
        weights=[39, 2],
        k=1,
    )[0]

    quote_value = (
        random.choice(AKSN_QUOTATION_VALUES)
        if has_quotation
        else 0.0
    )

    # Development-only assumptions for qualification and lead type.
    is_qualified = random.choices(
        [0, 1],
        weights=[70, 30],
        k=1,
    )[0]

    lead_type = random.choices(
        ["organization", "individual"],
        weights=[85, 15],
        k=1,
    )[0]

    # AKSN's Tally/software CRM context.
    is_service_lead = random.choices(
        [0, 1],
        weights=[70, 30],
        k=1,
    )[0]

    lead_age_days = random.randint(1, 240)
    activity_age_days = random.randint(
        0,
        lead_age_days,
    )

    score = calculate_conversion_tendency(
        source_quality=source_quality,
        stage_strength=stage_strength,
        followup_count=followup_count,
        engagement_level=engagement_level,
        has_quotation=has_quotation,
        quote_value=quote_value,
        is_qualified=is_qualified,
        is_service_lead=is_service_lead,
        lead_age_days=lead_age_days,
        activity_age_days=activity_age_days,
    )

    conversion_threshold = random.randint(35, 50)
    converted = int(score >= conversion_threshold)

    return {
        "source_quality": source_quality,
        "stage_strength": stage_strength,
        "followup_count": followup_count,
        "engagement_level": engagement_level,
        "lead_age_days": lead_age_days,
        "activity_age_days": activity_age_days,
        "has_quotation": has_quotation,
        "quote_value": quote_value,
        "is_qualified": is_qualified,
        "is_service_lead": is_service_lead,
        "lead_type": lead_type,
        "converted": converted,
    }


AKSN_SYNTHETIC_LEAD_CONVERSION_DATA = [
    generate_record(index)
    for index in range(500)
]
