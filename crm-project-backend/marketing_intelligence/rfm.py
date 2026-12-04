
DEFAULT_VALUE_THRESHOLDS = {
    "high": 12,
    "medium": 9,
}

MIN_RFM_SCORE = 1
MAX_RFM_SCORE = 5


def _rank_based_scores(customers, metric, higher_is_better=True):
    """
    Assign scores from 1 to 5 using average ranks.

    Identical metric values receive identical scores.
    The best value receives 5 and the worst receives 1.
    If there is only one customer, assign a neutral score of 3.
    """
    if not customers:
        return {}

    ordered = sorted(
        customers.items(),
        key=lambda item: item[1][metric],
    )

    count = len(ordered)

    if count == 1:
        customer_id = ordered[0][0]
        return {customer_id: 3}

    scores = {}
    position = 0

    while position < count:
        value = ordered[position][1][metric]
        group_start = position

        while (
            position < count
            and ordered[position][1][metric] == value
        ):
            position += 1

        group_end = position - 1

        # Average rank for tied values; ranks start at 1.
        average_rank = (
            (group_start + 1) + (group_end + 1)
        ) / 2

        if higher_is_better:
            rank = average_rank
        else:
            rank = count + 1 - average_rank

        # Map the rank onto the 1–5 scale.
        raw_score = 1 + (
            (rank - 1) * (MAX_RFM_SCORE - MIN_RFM_SCORE)
            / (count - 1)
        )

        # Round half up rather than using Python's banker's rounding.
        score = int(raw_score + 0.5)
        score = max(MIN_RFM_SCORE, min(MAX_RFM_SCORE, score))

        for index in range(group_start, group_end + 1):
            customer_id = ordered[index][0]
            scores[customer_id] = score

    return scores


def calculate_rfm(transaction_features, analysis_date):
    """
    Calculate Recency, Frequency and Monetary metrics and scores.

    R: more recent purchases receive higher scores.
    F: more transactions receive higher scores.
    M: higher total transaction value receives higher scores.

    Each component score is between 1 and 5. Equal metric values
    receive equal scores. A single observation receives neutral
    component scores of 3 because there is no comparison group.

    Parameters
    ----------
    transaction_features : dict
        Transaction data keyed by customer ID. Each value contains:
        transaction_count, latest_invoice and monetary.

    analysis_date : date
        Reference date for calculating recency.

    Returns
    -------
    dict
        RFM results keyed by the original customer ID.
    """
    rfm_customers = {}

    for customer_id, data in transaction_features.items():
        transaction_count = int(data.get("transaction_count", 0) or 0)
        latest_invoice = data.get("latest_invoice")
        monetary = float(data.get("monetary", 0) or 0)

        if transaction_count <= 0 or not latest_invoice:
            continue

        recency = (analysis_date - latest_invoice).days

        rfm_customers[customer_id] = {
            "recency": recency,
            "frequency": transaction_count,
            "monetary": monetary,
        }

    if not rfm_customers:
        return {}

    # R: fewer days since the latest purchase is better.
    r_scores = _rank_based_scores(
        rfm_customers,
        metric="recency",
        higher_is_better=False,
    )

    # F: more transactions are better.
    f_scores = _rank_based_scores(
        rfm_customers,
        metric="frequency",
        higher_is_better=True,
    )

    # M: greater total monetary value is better.
    m_scores = _rank_based_scores(
        rfm_customers,
        metric="monetary",
        higher_is_better=True,
    )

    for customer_id, data in rfm_customers.items():
        data["R"] = r_scores[customer_id]
        data["F"] = f_scores[customer_id]
        data["M"] = m_scores[customer_id]

        # Preserve the three-digit string format used by the dashboard.
        data["rfm_score"] = (
            f"{data['R']}{data['F']}{data['M']}"
        )

        total_score = data["R"] + data["F"] + data["M"]
        data["total_score"] = total_score

        if total_score >= DEFAULT_VALUE_THRESHOLDS["high"]:
            data["customer_value"] = "High Value"
        elif total_score >= DEFAULT_VALUE_THRESHOLDS["medium"]:
            data["customer_value"] = "Medium Value"
        else:
            data["customer_value"] = "Low Value"

    return rfm_customers
