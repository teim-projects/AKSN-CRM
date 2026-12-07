from decimal import Decimal

from django.db.models import Q

from lead_management.models import Customer


def build_customer_features():
    """
    Build read-only customer engagement and business features
    using the existing AKSN CRM models.
    No database records are created or modified.
    """
    results = []

    customers = (
        Customer.objects
        .select_related("lead")
        .prefetch_related(
            "converted_from_lead",
            "projects",
            "amc_contracts",
        )
        .all()
        .order_by("id")
    )

    for customer in customers:
        # A customer may be associated with leads through either
        # its direct lead field or the reverse conversion relationship.
        linked_leads = {}

        if customer.lead_id:
            linked_leads[customer.lead_id] = customer.lead

        for lead in customer.converted_from_lead.all():
            linked_leads[lead.id] = lead

        leads = list(linked_leads.values())

        active_leads = sum(
            1
            for lead in leads
            if str(lead.status or "").strip().lower() == "open"
        )

        followup_count = sum(
            lead.followups.count()
            for lead in leads
        )

        projects = list(customer.projects.all())
        contracts = list(customer.amc_contracts.all())

        project_value = sum(
            (project.project_value or Decimal("0"))
            for project in projects
        )

        amc_annual_value = sum(
            (contract.annual_value or Decimal("0"))
            for contract in contracts
        )

        results.append({
            "customer_id": customer.id,
            "customer_name": customer.name,
            "customer_status": customer.customer_status,
            "industry_category": customer.industry_category,
            "city": customer.city,
            "state": customer.state,
            "lead_count": len(leads),
            "active_leads": active_leads,
            "followup_count": followup_count,
            "project_count": len(projects),
            "project_value": float(project_value),
            "amc_contract_count": len(contracts),
            "amc_annual_value": float(amc_annual_value),
        })

    return results



def assign_engagement_segment(features):
    """
    Assign a transparent, rule-based engagement segment.
    These rules are operational heuristics, not a predictive model.
    """
    segments = []

    for customer in features:
        if (
            customer["followup_count"] >= 5
            or customer["project_count"] >= 2
        ):
            segment = "High Engagement"
        elif (
            customer["active_leads"] >= 1
            or customer["project_count"] >= 1
            or customer["amc_contract_count"] >= 1
        ):
            segment = "Active Engagement"
        else:
            segment = "Needs Attention"

        segments.append({
            **customer,
            "engagement_segment": segment,
        })

    return segments


def build_next_best_actions():
    """
    Generate read-only next-best-action recommendations.
    All follow-ups are checked for overdue dates.
    """
    from datetime import date
    from django.utils import timezone
    from lead_management.models import LeadFollowUp

    today = timezone.localdate() if timezone.is_aware(timezone.now()) else date.today()

    customers = (
        Customer.objects
        .select_related("lead")
        .prefetch_related("converted_from_lead")
        .order_by("id")
    )

    results = []

    for customer in customers:
        linked_leads = {}

        if customer.lead_id:
            linked_leads[customer.lead_id] = customer.lead

        for lead in customer.converted_from_lead.all():
            linked_leads[lead.id] = lead

        followups = list(
            LeadFollowUp.objects.filter(
                lead_id__in=list(linked_leads)
            ).order_by("-created_at", "-id")
        ) if linked_leads else []

        latest = followups[0] if followups else None

        overdue = [
            f for f in followups
            if f.next_followup_date and f.next_followup_date < today
            and str(f.status or "").strip().lower() == "open"
        ]

        if overdue:
            oldest_overdue = min(
                overdue,
                key=lambda f: f.next_followup_date
            )
            action = "Complete overdue follow-up"
            reason = (
                f"{len(overdue)} open follow-up record(s) have past dates; "
                f"oldest is {oldest_overdue.next_followup_date}"
            )
            priority = "High"
        elif latest and latest.ready_to_send_quotation:
            action = "Review and send quotation"
            reason = "Latest follow-up is marked ready for quotation"
            priority = "High"
        elif latest and str(latest.client_response or "").strip().lower() == "positive":
            action = "Contact customer to progress the opportunity"
            reason = "Latest recorded client response is positive"
            priority = "Medium"
        elif latest and not latest.next_followup_date:
            action = "Schedule the next follow-up"
            reason = "No next-follow-up date is recorded on the latest follow-up"
            priority = "Medium"
        elif latest and latest.next_followup_date:
            action = "Prepare for the scheduled follow-up"
            reason = f"Next follow-up date: {latest.next_followup_date}"
            priority = "Medium"
        elif customer.customer_status == "prospect":
            action = "Review prospect and schedule an initial follow-up"
            reason = "No follow-up records found for linked leads"
            priority = "Medium"
        else:
            action = "Review account for new requirements"
            reason = "No linked lead follow-up is available"
            priority = "Low"

        results.append({
            "customer_id": customer.id,
            "customer_name": customer.name,
            "action": action,
            "reason": reason,
            "priority": priority,
            "overdue_followup_count": len(overdue),
            "latest_followup_id": latest.id if latest else None,
            "next_followup_date": (
                str(latest.next_followup_date)
                if latest and latest.next_followup_date else None
            ),
        })

    return results
