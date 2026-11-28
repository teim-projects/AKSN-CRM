"""Load only explicitly approved AKSN production conversion models."""

import os
from pathlib import Path

import joblib


DEFAULT_MODEL_PATH = (
    Path(__file__).resolve().parents[2]
    / "artifacts"
    / "aksn_lead_conversion_model.joblib"
)


def get_production_model_path():
    configured_path = os.environ.get(
        "AKSN_LEAD_CONVERSION_MODEL_PATH"
    )

    if configured_path:
        return Path(configured_path)

    return DEFAULT_MODEL_PATH


def load_approved_production_model():
    """Load an approved model explicitly trained for AKSN only."""

    model_path = get_production_model_path()

    if not model_path.is_file():
        return None

    artifact = joblib.load(model_path)

    if not isinstance(artifact, dict):
        raise ValueError("Invalid AKSN production model artifact.")

    if artifact.get("crm") != "AKSN":
        raise ValueError(
            "Model artifact is not trained specifically for AKSN."
        )

    if (
        artifact.get("model_type") != "production"
        or artifact.get("approved") is not True
    ):
        raise ValueError(
            "AKSN model artifact is not explicitly approved."
        )

    if artifact.get("model") is None:
        raise ValueError("AKSN artifact contains no model.")

    return artifact
