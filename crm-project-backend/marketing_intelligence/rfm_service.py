
import re
from collections import defaultdict
from decimal import Decimal

from django.utils import timezone

from lead_management.models import Customer
from tally.models import TallyInvoice
from marketing_intelligence.rfm import calculate_rfm


GSTIN_PATTERN = re.compile(
    r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$"
)


def normalize_valid_gstin(value):
    if not value:
        return None

    gstin = re.sub(r"[^A-Z0-9]", "", str(value).upper())

    if not GSTIN_PATTERN.fullmatch(gstin):
        return None

    return gstin


def build_rfm_results():
    """
    Calculate two separate RFM datasets using the existing algorithm:

    1. CRM-customer RFM: only invoices with a unique, valid GSTIN match.
    2. Provisional Tally-party RFM: invoices grouped by normalized party name.

    Party-level results are not automatically attributed to CRM customers.
    """
    customers_by_gstin = defaultdict(list)

    for customer in Customer.objects.all().only(
        "id", "name", "gst_number"
    ):
        gstin = normalize_valid_gstin(customer.gst_number)

        if gstin:
            customers_by_gstin[gstin].append(customer)

    transaction_features = {}
    party_features = {}
    party_display_names = {}

    matched_invoice_count = 0
    unmatched_invoice_count = 0
    sales_invoice_count = 0
    invoices_missing_date = 0
    invoices_missing_party = 0

    invoices = TallyInvoice.objects.filter(
        voucher_type__iexact="Sales"
    ).order_by("date", "id")

    for invoice in invoices:
        sales_invoice_count += 1

        # 1. Verified CRM-customer matching
        gstin = normalize_valid_gstin(invoice.gstin)
        matches = customers_by_gstin.get(gstin, []) if gstin else []

        if len(matches) != 1 or not invoice.date:
            unmatched_invoice_count += 1
        else:
            customer = matches[0]
            customer_id = customer.id

            if customer_id not in transaction_features:
                transaction_features[customer_id] = {
                    "transaction_count": 0,
                    "latest_invoice": None,
                    "monetary": Decimal("0"),
                }

            features = transaction_features[customer_id]
            features["transaction_count"] += 1

            if (
                features["latest_invoice"] is None
                or invoice.date > features["latest_invoice"]
            ):
                features["latest_invoice"] = invoice.date

            features["monetary"] += (
                invoice.total_amount or Decimal("0")
            )
            matched_invoice_count += 1

        # 2. Provisional Tally-party grouping
        if not invoice.date:
            invoices_missing_date += 1
            continue

        party_name = (invoice.party_name or "").strip()

        if party_name:
            # Group case variations of the same party name.
            party_key = party_name.casefold()
            display_name = party_name
        else:
            # Keep invoices with blank party names separate.
            party_key = f"invoice:{invoice.pk}"
            display_name = f"Unknown party (Invoice {invoice.pk})"
            invoices_missing_party += 1

        if party_key not in party_features:
            party_features[party_key] = {
                "transaction_count": 0,
                "latest_invoice": None,
                "monetary": Decimal("0"),
            }
            party_display_names[party_key] = display_name

        features = party_features[party_key]
        features["transaction_count"] += 1

        if (
            features["latest_invoice"] is None
            or invoice.date > features["latest_invoice"]
        ):
            features["latest_invoice"] = invoice.date

        features["monetary"] += (
            invoice.total_amount or Decimal("0")
        )

    # Convert monetary values before calling the existing algorithm.
    for features in transaction_features.values():
        features["monetary"] = float(features["monetary"])

    for features in party_features.values():
        features["monetary"] = float(features["monetary"])

    analysis_date = timezone.localdate()

    # Calculate verified CRM-customer RFM.
    rfm_results = calculate_rfm(
        transaction_features,
        analysis_date=analysis_date,
    )

    # The existing algorithm requires numeric keys, so temporarily map
    # provisional party keys to numeric IDs.
    party_key_to_numeric_id = {
        party_key: index
        for index, party_key in enumerate(
            party_features.keys(), start=1
        )
    }

    numeric_party_features = {
        party_key_to_numeric_id[party_key]: features
        for party_key, features in party_features.items()
    }

    party_rfm_results = calculate_rfm(
        numeric_party_features,
        analysis_date=analysis_date,
    )

    # Restore the original party keys.
    numeric_id_to_party_key = {
        numeric_id: party_key
        for party_key, numeric_id in party_key_to_numeric_id.items()
    }

    party_rfm_results = {
        numeric_id_to_party_key[numeric_id]: result
        for numeric_id, result in party_rfm_results.items()
    }

    # Attach readable party names.
    invoice_party_results = []

    for party_key, result in party_rfm_results.items():
        row = dict(result)
        row["party_key"] = str(party_key)
        row["party_name"] = party_display_names.get(
            party_key, str(party_key)
        )
        invoice_party_results.append(row)

    invoice_party_results.sort(
        key=lambda row: (
            row.get("customer_value", ""),
            row.get("party_name", "").casefold(),
        )
    )

    return {
        # Verified CRM-customer results only.
        "results": rfm_results,

        # Provisional party-level results for Tally invoices.
        "invoice_party_results": invoice_party_results,

        "summary": {
            "sales_invoice_count": sales_invoice_count,
            "matched_invoice_count": matched_invoice_count,
            "unmatched_invoice_count": unmatched_invoice_count,
            "customers_with_rfm": len(rfm_results),
            "invoice_parties_with_rfm": len(invoice_party_results),
            "invoices_missing_date": invoices_missing_date,
            "invoices_missing_party": invoices_missing_party,
        },

        "matching_method": "Exact valid GSTIN match",
        "invoice_party_matching_method": (
            "Provisional normalized Tally party-name grouping"
        ),
        "analysis_date": analysis_date.isoformat(),
    }
