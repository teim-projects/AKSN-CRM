from collections import Counter


def compare_rule_and_ml_segments(customer_features, cluster_labels):
    """Compare rule segments within K-Means clusters."""

    if len(customer_features) != len(cluster_labels):
        raise ValueError(
            "Customer features and cluster labels must have the same length."
        )

    cluster_segments = {}

    for customer, label in zip(customer_features, cluster_labels):
        cluster = int(label)
        segment = customer.get("segment", "Unclassified")
        cluster_segments.setdefault(cluster, []).append(segment)

    comparisons = []

    for cluster in sorted(cluster_segments):
        segments = cluster_segments[cluster]
        counts = Counter(segments)
        dominant_segment, dominant_count = counts.most_common(1)[0]

        comparisons.append({
            "cluster": cluster,
            "customer_count": len(segments),
            "dominant_rule_segment": dominant_segment,
            "dominant_segment_count": dominant_count,
            "alignment_percentage": round(
                dominant_count / len(segments) * 100, 2
            ),
            "rule_segment_distribution": dict(counts),
            "is_singleton": len(segments) == 1,
        })

    return comparisons


def summarize_rule_ml_comparison(comparisons):
    """Summarize cluster-level dominant-segment alignment."""

    if not comparisons:
        return {
            "customer_count": 0,
            "cluster_count": 0,
            "dominant_segment_alignment_percentage": 0.0,
            "singleton_cluster_count": 0,
            "singleton_customer_count": 0,
            "warning": "No cluster comparisons are available.",
        }

    total_customers = sum(
        item["customer_count"] for item in comparisons
    )
    aligned_customers = sum(
        item["dominant_segment_count"] for item in comparisons
    )
    singleton_clusters = [
        item for item in comparisons
        if item["customer_count"] == 1
    ]

    return {
        "customer_count": total_customers,
        "cluster_count": len(comparisons),
        "dominant_segment_alignment_percentage": round(
            aligned_customers / total_customers * 100, 2
        ) if total_customers else 0.0,
        "singleton_cluster_count": len(singleton_clusters),
        "singleton_customer_count": sum(
            item["customer_count"] for item in singleton_clusters
        ),
        "warning": (
            "Singleton clusters automatically have 100% dominant-segment "
            "alignment. Alignment is descriptive, not model accuracy."
            if singleton_clusters else
            "Alignment is descriptive, not model accuracy."
        ),
    }
