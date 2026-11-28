from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
)

from lead_management.models import LeadStatus, lead_management

from .crm_adapters.aksn.lead import (
    get_aksn_lead_features,
    get_aksn_training_data,
)
from .lead_scoring.scoring_engine import (
    train_scoring_model,
    score_leads,
)
from .conversion_prediction.model import train_test_conversion_model
from .conversion_prediction.pipeline import (
    train_conversion_pipeline,
    predict_conversion_pipeline,
)
from .recommendation_engine.engine import (
    recommend_leads,
    bucket_leads,
)


def _build_aksn_intelligence():
    training_features, outcome_records = get_aksn_training_data()
    feature_records = get_aksn_lead_features()

    targets = [int(item["converted"]) for item in outcome_records]
    total_training = len(training_features)

    if total_training < 10 or len(set(targets)) < 2:
        return {
            "available": False,
            "features": feature_records,
            "training_records": total_training,
            "message": (
                "At least 10 verified AKSN outcomes and both conversion "
                "classes are required for development training."
            ),
        }

    # Stratified holdout evaluation using AKSN records only.
    X_train, X_test, y_train, y_test = train_test_split(
        training_features,
        targets,
        test_size=0.20,
        random_state=42,
        stratify=targets,
    )

    # Random Forest evaluation.
    scoring_test_model = train_scoring_model(X_train, y_train)
    scoring_predictions = scoring_test_model.predict(pd.DataFrame(X_test))
    scoring_probabilities = scoring_test_model.predict_proba(pd.DataFrame(X_test))

    scoring_classes = list(
        scoring_test_model.named_steps["classifier"].classes_
    )
    positive_index = scoring_classes.index(1)

    scoring_metrics = {
        "accuracy": round(float(accuracy_score(y_test, scoring_predictions)), 4),
        "precision": round(float(precision_score(
            y_test, scoring_predictions, zero_division=0
        )), 4),
        "recall": round(float(recall_score(
            y_test, scoring_predictions, zero_division=0
        )), 4),
        "f1": round(float(f1_score(
            y_test, scoring_predictions, zero_division=0
        )), 4),
        "roc_auc": round(float(roc_auc_score(
            y_test, scoring_probabilities[:, positive_index]
        )), 4),
    }

    # Logistic Regression evaluation.
    conversion_test_result = train_test_conversion_model(
        training_features,
        targets,
        test_size=0.20,
        random_state=42,
    )

    # Retrain both models on all verified AKSN outcomes.
    scoring_model = train_scoring_model(training_features, targets)
    conversion_model = train_conversion_pipeline(
        training_features,
        outcome_records,
    )

    # Generate predictions for actual AKSN leads.
    scored_records = score_leads(feature_records, scoring_model)
    conversion_outputs = predict_conversion_pipeline(
        conversion_model,
        feature_records,
    )

    conversion_by_id = {
        str(item["lead_id"]): item
        for item in conversion_outputs
    }

    for record in scored_records:
        conversion = conversion_by_id.get(str(record["lead_id"]), {})
        record["conversion_probability"] = conversion.get(
            "conversion_probability"
        )
        record["conversion_prediction"] = conversion.get(
            "conversion_prediction"
        )

    # Recommendations are generated only for open AKSN leads.
    active_ids = {
        str(lead_id)
        for lead_id in lead_management.objects.filter(
            status=LeadStatus.OPEN
        ).values_list("id", flat=True)
    }

    recommendation_inputs = [
        dict(record)
        for record in scored_records
        if str(record.get("lead_id")) in active_ids
    ]

    recommendations = recommend_leads(recommendation_inputs)

    return {
        "available": True,
        "features": feature_records,
        "scored_records": scored_records,
        "conversion_outputs": conversion_outputs,
        "recommendations": recommendations,
        "buckets": bucket_leads(recommendations),
        "training_records": total_training,
        "converted_records": sum(targets),
        "not_converted_records": total_training - sum(targets),
        "train_records": len(X_train),
        "test_records": len(X_test),
        "scoring_metrics": scoring_metrics,
        "conversion_metrics": conversion_test_result["metrics"],
    }


class LeadScoringView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = _build_aksn_intelligence()

        if not result["available"]:
            return Response({
                "crm": "AKSN CRM",
                "model": "Random Forest Classifier",
                "model_type": None,
                "production_ready": False,
                "status": "model_unavailable",
                "total_leads": len(result["features"]),
                "scoring_notice": result["message"],
                "leads": [],
            })

        return Response({
            "crm": "AKSN CRM",
            "model": "Random Forest Classifier",
            "model_type": "development",
            "production_ready": False,
            "status": "available",
            "total_leads": len(result["scored_records"]),
            "training_records": result["training_records"],
            "train_records": result["train_records"],
            "test_records": result["test_records"],
            "evaluation_metrics": result["scoring_metrics"],
            "scoring_notice": (
                "Scores are generated by a Random Forest model trained "
                "on verified AKSN outcomes. Holdout metrics are preliminary "
                "because the available labelled dataset is small."
            ),
            "leads": result["scored_records"],
        })


class LeadConversionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = _build_aksn_intelligence()

        if not result["available"]:
            return Response({
                "crm": "AKSN CRM",
                "model": "Logistic Regression",
                "model_type": None,
                "production_ready": False,
                "status": "model_unavailable",
                "total_leads": len(result["features"]),
                "prediction_notice": result["message"],
                "production_metrics": None,
                "predictions": [],
            })

        return Response({
            "crm": "AKSN CRM",
            "model": "Logistic Regression",
            "model_type": "development",
            "production_ready": False,
            "status": "available",
            "total_leads": len(result["conversion_outputs"]),
            "training_records": result["training_records"],
            "train_records": result["train_records"],
            "test_records": result["test_records"],
            "prediction_notice": (
                "Conversion predictions are generated using a Logistic "
                "Regression model trained on verified AKSN outcomes. "
                "Holdout metrics are preliminary and not production validation."
            ),
            "production_metrics": result["conversion_metrics"],
            "predictions": result["conversion_outputs"],
        })


class LeadRecommendationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = _build_aksn_intelligence()

        if not result["available"]:
            return Response({
                "crm": "AKSN CRM",
                "model": "Random Forest Classifier",
                "model_type": None,
                "production_ready": False,
                "status": "model_unavailable",
                "total_leads": len(result["features"]),
                "recommendation_notice": result["message"],
                "buckets": {},
                "recommendations": [],
            })

        return Response({
            "crm": "AKSN CRM",
            "model": "Random Forest Classifier",
            "model_type": "development",
            "production_ready": False,
            "status": "available",
            "total_leads": len(result["recommendations"]),
            "training_records": result["training_records"],
            "recommendation_notice": (
                "Recommendations are generated for open AKSN leads using "
                "Random Forest lead scores and recorded sales activity."
            ),
            "buckets": result["buckets"],
            "recommendations": result["recommendations"],
        })
