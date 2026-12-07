from datetime import date
from decimal import Decimal
from django.db.models import Q, Count, Sum
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from api.permissions import is_admin_or_subadmin
from lead_management.models import Customer, lead_management, Project
from amc.models import AMCContract
from datetime import date
from django.utils import timezone
from quotation.models import Quotation, QuotationVersion

def has_ai_permission(user):
    if user.is_superuser or (getattr(getattr(user, "role", None), "name", "").lower() in ("admin", "superuser")):
        return True
    permissions = getattr(getattr(user, "role", None), "permissions", {}) or {}
    return bool((permissions.get("ai_analytics") or {}).get("view", False))


class AiAnalyticsBaseView(APIView):
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not has_ai_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You do not have permission to view AI Analytics.")

    def scoped_leads(self, user):
        qs = lead_management.objects.all()
        if not is_admin_or_subadmin(user):
            qs = qs.filter(Q(assigned_executive=user) | Q(created_by=user))
        return qs

    def scoped_customers(self, user):
        qs = Customer.objects.all()
        if not is_admin_or_subadmin(user):
            qs = qs.filter(Q(sales_executive=user) | Q(lead__assigned_executive=user) | Q(lead__created_by=user))
        return qs.distinct()


class LeadConversionView(AiAnalyticsBaseView):
    def get(self, request):
        leads = self.scoped_leads(request.user)
        total = leads.count()
        converted = leads.filter(status="close_win").count()
        lost = leads.filter(status="close_loss").count()
        open_count = leads.filter(status="open").count()
        # Aggregate conversion rates by source and industry; small CRM samples are descriptive,
        # not a validated predictive model or individual probability.
        by_source = list(leads.values("lead_source").annotate(total=Count("id"), won=Count("id", filter=Q(status="close_win"))).order_by("-total"))
        by_industry = list(leads.values("industry_type").annotate(total=Count("id"), won=Count("id", filter=Q(status="close_win"))).order_by("-total"))
        def rates(rows, key):
            return [{"name": row[key] or "Not specified", "total": row["total"], "converted": row["won"],
                     "conversion_rate": round((row["won"] / row["total"]) * 100, 1) if row["total"] else 0} for row in rows]
        return Response({"total_leads": total, "converted": converted, "lost": lost, "open": open_count,
                         "conversion_rate": round(converted / total * 100, 1) if total else 0,
                         "by_source": rates(by_source, "lead_source"), "by_industry": rates(by_industry, "industry_type"),
                         "method_note": "Exploratory CRM conversion analysis using recorded outcomes and grouped conversion rates. This small dataset is not presented as a validated machine-learning probability model."})


class CustomerLifetimeValueView(AiAnalyticsBaseView):
    def get(self, request):
        customers = self.scoped_customers(request.user).annotate(project_count=Count("projects", distinct=True))
        rows = []
        total_value = Decimal("0")
        valued = 0
        for c in customers.order_by("-project_value"):
            value = c.project_value
            if value is not None:
                total_value += value
                valued += 1
            rows.append({"id": c.id, "name": c.name, "customer_status": c.customer_status,
                         "project_value": float(value) if value is not None else None,
                         "project_count": c.project_count,
                         "indicator": "CRM-stored project value; not realized lifetime revenue" if value is not None else "No project value recorded"})
        return Response({"customer_count": len(rows), "customers_with_value": valued,
                         "total_recorded_project_value": float(total_value),
                         "average_recorded_project_value": round(float(total_value / valued), 2) if valued else 0,
                         "customers": rows,
                         "method_note": "Project value is used as a transparent CRM-stored value indicator. Invoices, gross margin, repeat-purchase frequency, and relationship duration are not assumed; therefore this is not a full financial CLV calculation. Linked project values are not added again."})


class ChurnRiskView(AiAnalyticsBaseView):
    def get(self, request):
        today = date.today()
        customers = self.scoped_customers(request.user).prefetch_related("amc_contracts")
        rows = []
        counts = {"high": 0, "medium": 0, "low": 0}
        for c in customers:
            contracts = list(c.amc_contracts.all())
            expired = [x for x in contracts if x.end_date and x.end_date < today]
            active = [x for x in contracts if x.start_date and x.end_date and x.start_date <= today <= x.end_date]
            reasons = []
            level = "low"
            if c.customer_status == "inactive":
                level = "high"; reasons.append("Customer status is inactive")
            elif expired and not active:
                level = "high"; reasons.append("One or more AMC contracts have expired and none are currently active")
            elif c.customer_status == "on_hold":
                level = "medium"; reasons.append("Customer status is on hold")
            elif any(x.end_date and 0 <= (x.end_date - today).days <= 30 for x in active):
                level = "medium"; reasons.append("An active AMC contract expires within 30 days")
            elif c.customer_status == "prospect":
                level = "low"; reasons.append("Customer is marked as a prospect; this is not evidence of churn")
            else:
                reasons.append("No configured retention-risk indicator found")
            counts[level] += 1
            rows.append({"id": c.id, "name": c.name, "customer_status": c.customer_status,
                         "risk_level": level, "reasons": reasons, "amc_contracts": len(contracts),
                         "expired_contracts": len(expired), "active_contracts": len(active)})
        return Response({"customer_count": len(rows), "risk_counts": counts, "customers": rows,
                         "method_note": "Explainable rule-based retention-risk indicators from CRM customer status and AMC dates/status. These are not ML predictions or churn probabilities; verify with account owners before action."})



class QuoteConversionView(AiAnalyticsBaseView):

    def get(self, request):
        today = date.today()

        # Apply the same user-level access restrictions as other analytics.
        quotations = Quotation.objects.select_related(
            "lead", "created_by"
        ).prefetch_related(
            "versions__items",
            "lead__followups"
        )

        if not is_admin_or_subadmin(request.user):
            quotations = quotations.filter(
                Q(lead__assigned_executive=request.user)
                | Q(lead__created_by=request.user)
                | Q(created_by=request.user)
            ).distinct()

        rows = []
        training_records = []
        finalized_count = 0
        dropped_count = 0
        open_count = 0
        skipped_count = 0

        def get_quote_features(quote):
            versions = list(quote.versions.all())

            if not versions:
                return None

            # Prefer the active version; otherwise use the latest version.
            active_versions = [v for v in versions if v.is_active]
            version = active_versions[0] if active_versions else versions[0]

            lead = quote.lead

            quote_value = float(version.grand_total or 0)
            discount_amount = float(version.extra_discount_amount or 0)
            subtotal = float(version.subtotal or 0)

            discount_percentage = (
                round((discount_amount / subtotal) * 100, 2)
                if subtotal > 0 else 0
            )

            followups = list(lead.followups.all()) if lead else []
            followup_count = len(followups)

            quote_date = quote.quotation_date or today
            days_since_quote = max((today - quote_date).days, 0)

            return {
                "quote_value": quote_value,
                "discount_percentage": discount_percentage,
                "version_count": len(versions),
                "followup_count": followup_count,
                "days_since_quote": days_since_quote,
                "lead_source": lead.lead_source if lead and lead.lead_source else "unknown",
                "industry": lead.industry_type if lead and lead.industry_type else "unknown",
                "pipeline_stage": lead.pipeline_stage if lead else "unknown",
                "lead_priority": lead.priority if lead and lead.priority else "unknown",
            }

        def get_priority(features):
            lead_priority = features["lead_priority"]
            stage = features["pipeline_stage"]
            followups = features["followup_count"]
            age = features["days_since_quote"]

            reasons = []

            if lead_priority in ("critical", "high"):
                reasons.append("Lead has high or critical priority")

            if stage == "negotiation":
                reasons.append("Lead is in negotiation stage")

            if age >= 30 and followups == 0:
                reasons.append("Quotation is at least 30 days old with no recorded follow-ups")

            if reasons:
                return "high", reasons

            if stage in (
                "proposal_sent",
                "demo_completed",
                "requirement_gathering",
            ) or followups >= 2:
                return "medium", ["Quotation has active engagement indicators"]

            return "low", ["No high-priority indicators found"]

        for quote in quotations:
            features = get_quote_features(quote)

            if features is None:
                skipped_count += 1
                continue

            if quote.is_finalized and not quote.is_dropped:
                outcome = 1
                finalized_count += 1
            elif quote.is_dropped and not quote.is_finalized:
                outcome = 0
                dropped_count += 1
            elif not quote.is_finalized and not quote.is_dropped:
                outcome = None
                open_count += 1
            else:
                # Conflicting outcome flags are not suitable for training.
                outcome = None
                skipped_count += 1

            priority, priority_reasons = get_priority(features)

            record = {
                "id": quote.id,
                "quotation_no": quote.quotation_no,
                "company_name": quote.company_name or (
                    quote.lead.company_name if quote.lead else "—"
                ),
                "quote_value": features["quote_value"],
                "discount_percentage": features["discount_percentage"],
                "version_count": features["version_count"],
                "followup_count": features["followup_count"],
                "days_since_quote": features["days_since_quote"],
                "status": (
                    "finalized" if outcome == 1
                    else "dropped" if outcome == 0
                    else "open"
                ),
                "priority": priority,
                "priority_reasons": priority_reasons,
                "conversion_probability": None,
            }

            rows.append(record)

            if outcome is not None:
                training_records.append({
                    "features": features,
                    "outcome": outcome,
                    "record": record,
                })

        # Model is not trained until there are enough genuine labelled records.
        class_counts = {
            "converted": finalized_count,
            "not_converted": dropped_count,
        }

        model_status = "insufficient_data"
        method_note = (
            "Logistic Regression is awaiting genuine historical quotation "
            "outcomes. Open quotations are not treated as failed conversions. "
            "Priority is a separate rule-based indicator, not an ML probability."
        )

        # Require at least 20 labelled quotations and 5 records in each class.
        enough_data = (
            len(training_records) >= 20
            and finalized_count >= 5
            and dropped_count >= 5
        )

        if enough_data:
            try:
                from sklearn.compose import ColumnTransformer
                from sklearn.preprocessing import StandardScaler, OneHotEncoder
                from sklearn.pipeline import Pipeline
                from sklearn.impute import SimpleImputer
                from sklearn.linear_model import LogisticRegression
                from sklearn.model_selection import train_test_split

                numeric_features = [
                    "quote_value",
                    "discount_percentage",
                    "version_count",
                    "followup_count",
                    "days_since_quote",
                ]

                categorical_features = [
                    "lead_source",
                    "industry",
                    "pipeline_stage",
                    "lead_priority",
                ]

                feature_names = numeric_features + categorical_features

                X = [
                    [item["features"][name] for name in feature_names]
                    for item in training_records
                ]
                y = [item["outcome"] for item in training_records]

                preprocessor = ColumnTransformer([
                    (
                        "numeric",
                        Pipeline([
                            ("imputer", SimpleImputer(strategy="median")),
                            ("scaler", StandardScaler()),
                        ]),
                        numeric_features,
                    ),
                    (
                        "categorical",
                        Pipeline([
                            ("imputer", SimpleImputer(strategy="most_frequent")),
                            ("encoder", OneHotEncoder(handle_unknown="ignore")),
                        ]),
                        categorical_features,
                    ),
                ])

                model = Pipeline([
                    ("preprocessor", preprocessor),
                    ("classifier", LogisticRegression(
                        max_iter=1000,
                        class_weight="balanced",
                        random_state=42,
                    )),
                ])

                X_train, X_test, y_train, y_test = train_test_split(
                    X,
                    y,
                    test_size=0.25,
                    random_state=42,
                    stratify=y,
                )

                model.fit(X_train, y_train)

                open_records = [
                    item for item in training_records
                    if item["outcome"] is None
                ]

                # Open quotations are not part of training_records.
                # Build prediction inputs from open quotation rows.
                open_quotes = [
                    item for item in rows if item["status"] == "open"
                ]

                # Rebuild their feature vectors from the corresponding
                # quotation records.
                open_feature_vectors = []

                for quote in quotations:
                    if quote.is_finalized or quote.is_dropped:
                        continue

                    features = get_quote_features(quote)
                    if features is not None:
                        open_feature_vectors.append([
                            features[name] for name in feature_names
                        ])

                if open_feature_vectors:
                    probabilities = model.predict_proba(open_feature_vectors)

                    for record, probability_row in zip(
                        open_quotes, probabilities
                    ):
                        converted_index = list(
                            model.named_steps["classifier"].classes_
                        ).index(1)

                        record["conversion_probability"] = round(
                            float(probability_row[converted_index]) * 100,
                            2,
                        )

                model_status = "trained"
                method_note = (
                    "Logistic Regression trained on historical finalized and "
                    "dropped quotations. Open quotation probabilities are "
                    "model estimates, not guarantees. Validation results "
                    "should be interpreted cautiously because CRM data may "
                    "be limited."
                )

            except ImportError:
                model_status = "dependency_missing"
                method_note = (
                    "Historical data is sufficient for the configured "
                    "training threshold, but scikit-learn is not installed. "
                    "Install it in the backend environment before training."
                )
            except Exception as exc:
                model_status = "training_error"
                method_note = (
                    "The model could not be trained. Check the feature data "
                    "and training records. Details: " + str(exc)
                )

        return Response({
            "total_quotations": len(rows),
            "finalized": finalized_count,
            "dropped": dropped_count,
            "open": open_count,
            "skipped": skipped_count,
            "class_counts": class_counts,
            "model_status": model_status,
            "training_records": len(training_records),
            "minimum_training_records": 20,
            "priority_counts": {
                "high": sum(1 for r in rows if r["priority"] == "high"),
                "medium": sum(1 for r in rows if r["priority"] == "medium"),
                "low": sum(1 for r in rows if r["priority"] == "low"),
            },
            "quotations": rows,
            "method_note": method_note,
        })
