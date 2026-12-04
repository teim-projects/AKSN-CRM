import math


def profile_clusters(
    customer_features,
    labels,
    feature_names,
):
    """
    Create cluster-level customer counts and average feature values.
    """
    if len(customer_features) != len(labels):
        raise ValueError(
            "Customer features and cluster labels must have the same length."
        )

    clusters = {}

    for customer, label in zip(customer_features, labels):
        cluster = int(label)
        clusters.setdefault(cluster, []).append(customer)

    profiles = []

    for cluster in sorted(clusters):
        cluster_customers = clusters[cluster]

        profile = {
            "cluster": cluster,
            "customer_count": len(cluster_customers),
        }

        for feature in feature_names:
            values = []

            for customer in cluster_customers:
                value = customer.get(feature, 0)

                try:
                    value = float(value or 0)
                    if not math.isfinite(value):
                        value = 0.0
                except (TypeError, ValueError):
                    value = 0.0

                values.append(value)

            profile[f"avg_{feature}"] = round(
                sum(values) / len(values), 2
            )

        profiles.append(profile)

    return profiles
