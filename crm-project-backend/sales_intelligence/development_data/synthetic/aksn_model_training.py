from sales_intelligence.development_data.synthetic.aksn_training_data import (
    AKSN_SYNTHETIC_LEAD_CONVERSION_DATA,
)
from sales_intelligence.lead_scoring.scoring_engine import train_scoring_model


def train_development_model():
    """
    Train the shared lead-scoring algorithm on fabricated AKSN-shaped data.
    Development/testing only; not a production model.
    """
    records = AKSN_SYNTHETIC_LEAD_CONVERSION_DATA

    features = [
        {
            key: value
            for key, value in record.items()
            if key != "converted"
        }
        for record in records
    ]

    outcomes = [
        int(record["converted"])
        for record in records
    ]

    return train_scoring_model(features, outcomes)
