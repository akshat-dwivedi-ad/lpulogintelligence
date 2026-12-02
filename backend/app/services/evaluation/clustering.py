import numpy as np
from sklearn.metrics import davies_bouldin_score, silhouette_score


def evaluate_clustering(features: np.ndarray, labels: np.ndarray, noise_label: int | None = None) -> dict:
    labels = np.asarray(labels)
    features = np.asarray(features)
    mask = labels != noise_label if noise_label is not None else np.ones(labels.shape[0], dtype=bool)
    included_labels = labels[mask]
    included_features = features[mask]
    unique, counts = np.unique(labels, return_counts=True)
    clusters = {
        str(int(label)): int(count)
        for label, count in zip(unique, counts)
        if noise_label is None or label != noise_label
    }
    noise_count = int(np.sum(labels == noise_label)) if noise_label is not None else 0
    cluster_count = len(clusters)
    result = {
        "records_analyzed": int(labels.shape[0]),
        "number_of_clusters": cluster_count,
        "cluster_sizes": clusters,
        "noise_count": noise_count,
        "silhouette_score": None,
        "silhouette_status": None,
        "davies_bouldin_index": None,
        "davies_bouldin_status": None,
    }
    if cluster_count < 2:
        reason = "Requires at least two non-noise clusters."
        result["silhouette_status"] = reason
        result["davies_bouldin_status"] = reason
        return result
    if len(included_labels) <= cluster_count:
        reason = "Requires more non-noise records than clusters."
        result["silhouette_status"] = reason
        result["davies_bouldin_status"] = reason
        return result
    try:
        result["silhouette_score"] = float(silhouette_score(included_features, included_labels))
        result["silhouette_status"] = "available"
    except (ValueError, FloatingPointError) as exc:
        result["silhouette_status"] = f"Unavailable: {exc}"
    try:
        result["davies_bouldin_index"] = float(
            davies_bouldin_score(included_features, included_labels)
        )
        result["davies_bouldin_status"] = "available"
    except (ValueError, FloatingPointError) as exc:
        result["davies_bouldin_status"] = f"Unavailable: {exc}"
    return result
