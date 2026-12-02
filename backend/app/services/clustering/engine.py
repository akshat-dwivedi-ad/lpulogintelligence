import numpy as np
from scipy.spatial.distance import cdist
from sklearn.cluster import DBSCAN, KMeans
from sklearn.metrics.pairwise import euclidean_distances
from sklearn.preprocessing import StandardScaler

from app.services.evaluation.clustering import evaluate_clustering
from app.services.feature_engineering.text import TextFeatures, reduce_sparse_text


def _cluster_keywords(
    matrix, vocabulary: list[str], labels: np.ndarray, limit: int = 8
) -> dict[int, list[str]]:
    output = {}
    for label in sorted(set(int(value) for value in labels)):
        if label == -1:
            mask = labels == -1
        else:
            mask = labels == label
        if not vocabulary or not np.any(mask):
            output[label] = []
            continue
        means = np.asarray(matrix[mask].mean(axis=0)).ravel()
        indexes = np.argsort(means)[::-1]
        output[label] = [vocabulary[i] for i in indexes if means[i] > 0][:limit]
    return output


def cluster_text(
    text_features: TextFeatures,
    algorithm: str,
    messages: list[str],
    parameters: dict,
) -> dict:
    matrix = text_features.matrix
    row_count = matrix.shape[0]
    if row_count == 0:
        raise ValueError("No log records are available for clustering.")
    if algorithm == "kmeans":
        requested = int(parameters.get("n_clusters", 3))
        if requested > row_count:
            raise ValueError(f"n_clusters ({requested}) cannot exceed record count ({row_count}).")
        n_clusters = max(1, requested)
        estimator = KMeans(
            n_clusters=n_clusters,
            random_state=int(parameters.get("random_state", 42)),
            n_init=int(parameters.get("n_init", 10)),
        )
        labels = estimator.fit_predict(matrix)
        embedding = reduce_sparse_text(matrix, 32)
        centers = estimator.cluster_centers_
        distances = euclidean_distances(matrix, centers)[np.arange(row_count), labels]
        parameters = {**parameters, "n_clusters": n_clusters}
    elif algorithm == "dbscan":
        embedding = reduce_sparse_text(matrix, int(parameters.get("svd_components", 32)))
        if embedding.shape[1] > 1:
            embedding = StandardScaler().fit_transform(embedding)
        estimator = DBSCAN(
            eps=float(parameters.get("eps", 0.8)),
            min_samples=int(parameters.get("min_samples", 3)),
            metric="euclidean",
        )
        labels = estimator.fit_predict(embedding)
        distances = np.full(row_count, np.nan, dtype=float)
        for label in set(int(value) for value in labels if value != -1):
            member_indexes = np.flatnonzero(labels == label)
            center = embedding[member_indexes].mean(axis=0, keepdims=True)
            distances[member_indexes] = cdist(embedding[member_indexes], center).ravel()
        parameters = {
            **parameters,
            "eps": float(parameters.get("eps", 0.8)),
            "min_samples": int(parameters.get("min_samples", 3)),
        }
    else:
        raise ValueError("algorithm must be either 'kmeans' or 'dbscan'.")

    keywords = _cluster_keywords(matrix, text_features.vocabulary, labels)
    clusters = []
    for label in sorted(set(int(value) for value in labels)):
        indexes = np.flatnonzero(labels == label)
        representative_indexes = (
            indexes[:3]
            if label == -1
            else sorted(indexes, key=lambda idx: distances[idx])[:3]
        )
        clusters.append(
            {
                "cluster_label": label,
                "record_count": int(len(indexes)),
                "keywords": keywords[label],
                "representative_records": [
                    {
                        "record_index": int(index),
                        "message": messages[index][:500],
                        "distance": (
                            float(distances[index]) if np.isfinite(distances[index]) else None
                        ),
                    }
                    for index in representative_indexes
                ],
            }
        )
    metrics = evaluate_clustering(embedding, labels, noise_label=-1 if algorithm == "dbscan" else None)
    return {
        "labels": np.asarray(labels, dtype=int),
        "distances": distances,
        "clusters": clusters,
        "metrics": metrics,
        "parameters": parameters,
        "embedding": embedding,
    }
