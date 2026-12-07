import numpy as np
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score


def evaluate_kmeans(
    X_scaled,
    k_range=range(2, 7),
    random_state=42,
):
    """Evaluate candidate K values using inertia and silhouette score."""
    X_scaled = np.asarray(X_scaled, dtype=float)

    if X_scaled.ndim != 2 or X_scaled.shape[0] < 3:
        raise ValueError("At least 3 customers with valid features are required.")

    if not np.isfinite(X_scaled).all():
        raise ValueError("Clustering features contain non-finite values.")

    n_samples = X_scaled.shape[0]
    distinct_samples = np.unique(X_scaled, axis=0).shape[0]
    results = []

    for k in k_range:
        if k < 2 or k >= n_samples or k > distinct_samples:
            continue

        model = KMeans(
            n_clusters=k,
            random_state=random_state,
            n_init=10,
        )
        labels = model.fit_predict(X_scaled)

        # Silhouette score requires between 2 and n_samples - 1 labels.
        if len(np.unique(labels)) < 2 or len(np.unique(labels)) >= n_samples:
            continue

        results.append({
            "k": k,
            "inertia": float(model.inertia_),
            "silhouette": float(silhouette_score(X_scaled, labels)),
        })

    return results


def fit_kmeans(
    X_scaled,
    n_clusters,
    random_state=42,
):
    """Fit the final K-Means model and return its labels."""
    X_scaled = np.asarray(X_scaled, dtype=float)

    if X_scaled.ndim != 2:
        raise ValueError("X_scaled must be a two-dimensional matrix.")

    n_samples = X_scaled.shape[0]
    distinct_samples = np.unique(X_scaled, axis=0).shape[0]

    if not 2 <= n_clusters < n_samples:
        raise ValueError("n_clusters must be between 2 and n_samples - 1.")

    if n_clusters > distinct_samples:
        raise ValueError("There are fewer distinct feature rows than clusters.")

    if not np.isfinite(X_scaled).all():
        raise ValueError("Clustering features contain non-finite values.")

    model = KMeans(
        n_clusters=n_clusters,
        random_state=random_state,
        n_init=10,
    )
    labels = model.fit_predict(X_scaled)

    return {
        "model": model,
        "labels": labels,
        "n_clusters": n_clusters,
    }


def select_best_k(evaluation_results):
    """Select the candidate K with the highest silhouette score."""
    if not evaluation_results:
        raise ValueError("No valid K-Means evaluation results provided.")

    best_result = max(
        evaluation_results,
        key=lambda result: result["silhouette"],
    )
    return best_result["k"]
