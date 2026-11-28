from django.utils import timezone

from lead_management.models import LeadStatus, lead_management


SOURCE_QUALITY = {
    "cold_call": 0.45,
    "visit": 0.65,
    "new visit": 0.65,
}

STAGE_STRENGTH = {
    "new_lead": 0.30,
    "contacted": 0.45,
    "requirement_gathering": 0.65,
    "proposal_sent": 0.85,
    "negotiation": 0.95,
}

SERVICE_KEYWORDS = (
    "service", "training", "implementation", "support",
    "integration", "cloud", "renewal", "tss", "subscription",
)


def get_source_quality(source):
    return SOURCE_QUALITY.get(
        (source or "").strip().lower(),
        0.50,
    )


def get_stage_strength(pipeline_stage, status=None):
    # Never use conversion outcome/status as a prediction feature.
    return STAGE_STRENGTH.get(
        (pipeline_stage or "").strip().lower(),
        0.30,
    )


def get_engagement_level(followup_count):
    if followup_count >= 3:
        return 1.0
    if followup_count == 2:
        return 0.7
    if followup_count == 1:
        return 0.4
    return 0.0


def _days_since(value, today):
    if not value:
        return 0

    if hasattr(value, "date"):
        value = value.date()

    return max(0, (today - value).days)


def get_aksn_lead_features():
    today = timezone.localdate()
    results = []

    leads = lead_management.objects.select_related(
        "converted_to_customer"
    ).prefetch_related(
        "followups",
        "quotations__versions",
    )

    for lead in leads:
        followups = list(lead.followups.all())
        followup_count = len(followups)

        latest_followup = max(
            followups,
            key=lambda item: (
                item.followup_date or item.created_at.date()
            ),
            default=None,
        )

        activity_date = (
            latest_followup.followup_date
            if latest_followup
            else lead.last_followup_date or lead.enquiry_date
        )

        quotations = [
            quotation
            for quotation in lead.quotations.all()
            if not quotation.is_dropped
        ]

        quote_value = 0.0

        for quotation in quotations:
            active_versions = [
                version
                for version in quotation.versions.all()
                if version.is_active
            ]

            if active_versions:
                quote_value += float(
                    active_versions[0].grand_total or 0
                )

        interest = lead.product_interested or []
        if not isinstance(interest, (list, tuple)):
            interest = [str(interest)]

        requirement_text = (
            lead.requirement_details or ""
        ).lower()

        interest_text = " ".join(
            str(item) for item in interest
        ).lower()

        combined_text = f"{requirement_text} {interest_text}"

        is_service_lead = int(
            any(word in combined_text for word in SERVICE_KEYWORDS)
        )

        positive_responses = {
            "positive",
            "very_positive",
        }

        qualified = (
            any(
                (item.client_response or "").lower()
                in positive_responses
                for item in followups
            )
            or any(
                (item.budget_status or "").lower()
                in {"approved", "allocated"}
                for item in followups
            )
            or any(
                (item.decision_maker_contacted or "").lower()
                == "yes_final"
                for item in followups
            )
            or (lead.pipeline_stage or "").lower()
            in {
                "requirement_gathering",
                "proposal_sent",
                "negotiation",
            }
            or bool(quotations)
        )

        results.append({
            "lead_id": lead.id,
            "customer": (
                lead.converted_to_customer.name
                if lead.converted_to_customer
                else lead.company_name or "-"
            ),
            "source_quality": get_source_quality(
                lead.lead_source
            ),
            "stage_strength": get_stage_strength(
                lead.pipeline_stage,
                lead.status,
            ),
            "followup_count": followup_count,
            "engagement_level": get_engagement_level(
                followup_count
            ),
            "lead_age_days": _days_since(
                lead.enquiry_date,
                today,
            ),
            "activity_age_days": _days_since(
                activity_date,
                today,
            ),
            "has_quotation": int(bool(quotations)),
            "quote_value": quote_value,
            "is_qualified": int(bool(qualified)),
            "is_service_lead": is_service_lead,
            "lead_type": (
                "organization"
                if (lead.company_name or "").strip()
                else "individual"
            ),
        })

    return results



def get_aksn_training_data():
    """Return AKSN-only training features aligned with verified outcomes."""
    leads = list(
        lead_management.objects.only(
            "id", "status", "converted_to_customer"
        )
    )

    features_by_id = {
        str(item["lead_id"]): item
        for item in get_aksn_lead_features()
    }

    training_features = []
    outcome_records = []

    for lead in leads:
        if (
            lead.status == LeadStatus.CLOSE_WIN
            and lead.converted_to_customer_id
        ):
            converted = True
        elif (
            lead.status == LeadStatus.CLOSE_LOSS
            and not lead.converted_to_customer_id
        ):
            converted = False
        else:
            continue

        features = features_by_id.get(str(lead.pk))
        if not features:
            continue

        training_features.append(dict(features))
        outcome_records.append({
            "lead_id": str(lead.pk),
            "converted": converted,
        })

    return training_features, outcome_records
