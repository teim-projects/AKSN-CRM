import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler


DEFAULT_CLUSTER_FEATURES = [
    "lead_count",
    "active_leads",
    "followup_count",
    "transaction_count",
    "revenue",
]


def prepare_customer_features(
    customer_features,
    feature_names=None,
    log_transform_features=None,
):
    """
    Prepare customer-level numerical features for clustering.

    Steps:
    1. Select configurable numerical features.
    2. Convert values to numeric.
    3. Impute missing values using the median.
    4. Apply log1p to selected non-negative features.
    5. Standardize the features.

    Returns customer IDs, feature names, processed matrices,
    and the fitted imputer and scaler.
    """
    feature_names = list(
        DEFAULT_CLUSTER_FEATURES if feature_names is None else feature_names
    )
    log_transform_features = (
        ["revenue"]
        if log_transform_features is None
        else list(log_transform_features)
    )

    if not feature_names:
        raise ValueError("At least one clustering feature must be selected.")

    customer_ids = [
        customer.get("customer_id") for customer in customer_features
    ]

    matrix = []
    for customer in customer_features:
        row = []
        for feature in feature_names:
            value = customer.get(feature)

            try:
                value = float(value)
                if not np.isfinite(value):
                    value = np.nan
            except (TypeError, ValueError):
                value = np.nan

            row.append(value)

        matrix.append(row)

    # Return correctly shaped empty matrices when there are no customers.
    if not matrix:
        empty_matrix = np.empty((0, len(feature_names)), dtype=float)
        return {
            "customer_ids": customer_ids,
            "feature_names": feature_names,
            "X": empty_matrix.copy(),
            "X_scaled": empty_matrix.copy(),
            "imputer": None,
            "scaler": None,
        }

    X = np.asarray(matrix, dtype=float)

    # Preserve columns even if a feature is entirely missing.
    imputer = SimpleImputer(
        strategy="median",
        keep_empty_features=True,
    )
    X = imputer.fit_transform(X)

    for index, feature in enumerate(feature_names):
        if feature in log_transform_features:
            X[:, index] = np.log1p(np.maximum(X[:, index], 0))

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    return {
        "customer_ids": customer_ids,
        "feature_names": feature_names,
        "X": X,
        "X_scaled": X_scaled,
        "imputer": imputer,
        "scaler": scaler,
    }
