
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from marketing_intelligence.rfm_service import build_rfm_results
from marketing_intelligence.services import (
    build_customer_features,
    assign_engagement_segment,
)
from marketing_intelligence.preprocessing import prepare_customer_features
from marketing_intelligence.segmentation import (
    evaluate_kmeans,
    fit_kmeans,
    select_best_k,
)
from marketing_intelligence.profiling import profile_clusters
from marketing_intelligence.comparison import (
    compare_rule_and_ml_segments,
    summarize_rule_ml_comparison,
)


class CustomerIntelligenceOverviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        customers = build_customer_features()
        engagement = assign_engagement_segment(customers)

        # RFM uses the existing algorithm and verified invoice matches.
        rfm_data = build_rfm_results()
        rfm_results = rfm_data["results"]
        rfm_summary = rfm_data["summary"]

        feature_names = [
            "lead_count",
            "active_leads",
            "followup_count",
            "project_count",
            "project_value",
            "amc_contract_count",
            "amc_annual_value",
        ]

        prepared = prepare_customer_features(
            customers,
            feature_names=feature_names,
            log_transform_features=[
                "project_value",
                "amc_annual_value",
            ],
        )

        cluster_labels = []
        cluster_profiles = []
        comparisons = []
        evaluation = []
        selected_k = None
        clustering_status = "Not enough distinct customers to cluster"

        X_scaled = prepared["X_scaled"]
        sample_count = X_scaled.shape[0]

        if sample_count >= 3:
            evaluation = evaluate_kmeans(
                X_scaled,
                k_range=range(2, min(7, sample_count)),
            )

            distinct_count = len(set(map(tuple, X_scaled.tolist())))

            # Preserve the existing provisional K=5 selection.
            valid_ks = {item["k"] for item in evaluation}

            if 5 in valid_ks:
                selected_k = 5
            elif evaluation:
                selected_k = select_best_k(evaluation)

            if selected_k is not None and selected_k <= distinct_count:
                fitted = fit_kmeans(X_scaled, n_clusters=selected_k)
                cluster_labels = [
                    int(label) for label in fitted["labels"]
                ]

                cluster_profiles = profile_clusters(
                    customers,
                    cluster_labels,
                    feature_names,
                )

                comparable_customers = [
                    {
                        **customer,
                        "segment": customer["engagement_segment"],
                    }
                    for customer in engagement
                ]

                comparisons = compare_rule_and_ml_segments(
                    comparable_customers,
                    cluster_labels,
                )

                clustering_status = "Provisional"

        segment_counts = {}
        for customer in engagement:
            segment = customer["engagement_segment"]
            segment_counts[segment] = (
                segment_counts.get(segment, 0) + 1
            )

        customer_rows = []
        for index, customer in enumerate(engagement):
            row = dict(customer)

            if cluster_labels:
                row["cluster"] = cluster_labels[index]
            else:
                row["cluster"] = None

            customer_rfm = rfm_results.get(customer["customer_id"])
            row["rfm"] = customer_rfm
            customer_rows.append(row)

        return Response({
            "status": "success",
            "data_status": {
                "customer_features": "Available",
                "rule_segmentation": "Operational engagement heuristics",
                "kmeans": clustering_status,
                "rfm": (
                    "Operational"
                    if rfm_summary["customers_with_rfm"] > 0
                    else "No verified invoice-to-customer matches"
                ),
                "revenue_from_invoices": (
                    "Partially attributed"
                    if rfm_summary["matched_invoice_count"] > 0
                    else "Not attributed to CRM customers"
                ),
            },
            "summary": {
                "total_customers": len(customers),
                "total_leads_linked": sum(
                    item["lead_count"] for item in customers
                ),
                "active_leads_linked": sum(
                    item["active_leads"] for item in customers
                ),
                "total_followups_linked": sum(
                    item["followup_count"] for item in customers
                ),
                "total_projects": sum(
                    item["project_count"] for item in customers
                ),
                "customers_with_amc": sum(
                    item["amc_contract_count"] > 0
                    for item in customers
                ),
                "segment_counts": segment_counts,
                "selected_k": selected_k,
                "rfm_customers": rfm_summary["customers_with_rfm"],
                "sales_invoices": rfm_summary["sales_invoice_count"],
                "matched_invoices": rfm_summary["matched_invoice_count"],
                "unmatched_invoices": rfm_summary["unmatched_invoice_count"],
            },

            "customers": customer_rows,
            "cluster_profiles": cluster_profiles,
            "rfm_summary": rfm_summary,
            "rfm_matching_method": rfm_data["matching_method"],
            "invoice_party_results": rfm_data["invoice_party_results"],
            "invoice_party_matching_method": (
                rfm_data["invoice_party_matching_method"]
            ),
            "analysis_date": rfm_data["analysis_date"],
            "k_evaluation": evaluation,
            "comparison": comparisons,
            "comparison_summary": summarize_rule_ml_comparison(comparisons),
        })
