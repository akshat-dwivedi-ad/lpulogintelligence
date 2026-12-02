from datetime import datetime, timedelta
from types import SimpleNamespace

import numpy as np
import pytest
from scipy import sparse

from app.services.anomaly.detector import detect_anomalies
from app.services.clustering.engine import cluster_text
from app.services.evaluation.clustering import evaluate_clustering
from app.services.feature_engineering.anomaly import build_anomaly_features
from app.services.feature_engineering.text import build_tfidf, reduce_sparse_text
from app.services.interpretation.engine import build_cluster_insights, identify_category
from app.services.priority.engine import estimate_priorities


def synthetic_messages():
    return [
        "Synthetic database connection pool timeout",
        "Synthetic SQL database transaction deadlock",
        "Synthetic user authentication login denied",
        "Synthetic account password authentication failure",
    ]


def test_tfidf_supports_technical_tokens_bigrams_and_small_or_empty_inputs():
    features = build_tfidf(["db_node-01 timeout", "db_node-02 timeout"])
    assert sparse.issparse(features.matrix)
    assert any("db_node" in term for term in features.vocabulary)
    assert any("timeout" in term for term in features.vocabulary)
    small = build_tfidf(["only one synthetic message"])
    assert small.matrix.shape[0] == 1
    empty = build_tfidf(["", "  "])
    assert empty.matrix.shape == (2, 1)
    assert empty.configuration["empty_vocabulary"] is True
    assert reduce_sparse_text(empty.matrix).shape == (2, 1)


def test_tfidf_falls_back_when_large_corpus_frequency_filters_remove_vocabulary():
    messages = [f"common service errorcode_{index}" for index in range(20)]
    features = build_tfidf(messages)
    assert features.configuration["small_corpus_fallback"] is True
    assert features.matrix.shape[0] == 20
    assert features.vocabulary


def test_kmeans_clustering_and_invalid_cluster_count():
    messages = synthetic_messages()
    text = build_tfidf(messages)
    result = cluster_text(text, "kmeans", messages, {"n_clusters": 2, "random_state": 7})
    assert len(result["labels"]) == len(messages)
    assert result["metrics"]["number_of_clusters"] == 2
    assert len(result["clusters"]) == 2
    assert all(cluster["representative_records"] for cluster in result["clusters"])
    with pytest.raises(ValueError, match="cannot exceed record count"):
        cluster_text(text, "kmeans", messages, {"n_clusters": 5})


def test_dbscan_preserves_noise_and_handles_all_noise_metrics():
    messages = synthetic_messages()
    text = build_tfidf(messages)
    result = cluster_text(
        text,
        "dbscan",
        messages,
        {"eps": 0.00001, "min_samples": 10, "svd_components": 3},
    )
    assert set(result["labels"]) == {-1}
    assert result["metrics"]["noise_count"] == 4
    assert np.isnan(result["distances"]).all()
    assert result["metrics"]["number_of_clusters"] == 0
    assert result["metrics"]["silhouette_score"] is None
    assert result["metrics"]["silhouette_status"]


def test_dbscan_handles_single_cluster_without_claiming_valid_metrics():
    messages = ["Synthetic repeated message"] * 4
    text = build_tfidf(messages)
    result = cluster_text(
        text,
        "dbscan",
        messages,
        {"eps": 10, "min_samples": 2},
    )
    assert result["metrics"]["number_of_clusters"] == 1
    assert result["metrics"]["noise_count"] == 0
    assert result["metrics"]["silhouette_score"] is None


def test_evaluation_reports_metrics_unavailable_for_one_cluster():
    metrics = evaluate_clustering(np.array([[0.0], [1.0]]), np.array([4, 4]))
    assert metrics["number_of_clusters"] == 1
    assert metrics["silhouette_score"] is None
    assert "at least two" in metrics["silhouette_status"]
    assert metrics["davies_bouldin_index"] is None


def test_feature_engineering_is_numeric_with_missing_optional_fields():
    records = [
        SimpleNamespace(message="Synthetic API event", timestamp=None, severity=None, source=None),
        SimpleNamespace(message="Synthetic API event", timestamp=None, severity=None, source=None),
    ]
    matrix, names = build_anomaly_features(records, sparse.csr_matrix([[1, 0], [0, 1]]), np.array([0.0, 0.1]))
    assert matrix.shape[0] == 2
    assert np.isfinite(matrix).all()
    assert "repeated_message_count" in names
    assert "severity_level" not in names
    assert "timestamp_hour" not in names
    assert "source_event_count" not in names


def test_isolation_forest_scores_orientation_and_invalid_contamination():
    features = np.array([[0.0, 0.0]] * 20 + [[20.0, 20.0]])
    result = detect_anomalies(features, {"contamination": 0.1, "random_state": 19})
    assert result["scores"][-1] > np.median(result["scores"][:-1])
    assert result["scores"].shape == (21,)
    assert result["is_anomaly"][-1]
    with pytest.raises(ValueError, match="contamination"):
        detect_anomalies(features, {"contamination": 0.9})


def test_priority_is_deterministic_and_anomaly_alone_is_not_high():
    record = SimpleNamespace(
        message="Synthetic isolated event",
        severity=None,
        source="SYNTH_NODE_1",
        timestamp=datetime(2026, 1, 1),
    )
    first = estimate_priorities([record], [True], [0.9])
    second = estimate_priorities([record], [True], [0.9])
    assert first == second
    assert first[0]["priority"] != "HIGH"
    assert first[0]["evidence"][0]["type"] == "anomaly"


def test_priority_combines_operational_evidence_with_configurable_thresholds():
    records = [
        SimpleNamespace(
            message="Synthetic repeated critical event",
            severity="CRITICAL",
            source=f"SYNTH_SOURCE_{index % 3}",
            timestamp=datetime(2026, 1, 1) + timedelta(seconds=index * 30),
        )
        for index in range(6)
    ]
    results = estimate_priorities(
        records,
        [True] * len(records),
        [0.8] * len(records),
        {"high_threshold": 4, "medium_threshold": 2},
    )
    assert results[0]["priority"] == "HIGH"
    evidence_types = {item["type"] for item in results[0]["evidence"]}
    assert {"severity", "anomaly", "repeated_message", "affected_sources"} <= evidence_types


def test_interpretation_and_unknown_insight_are_qualified():
    category, _ = identify_category(["Database connection timeout"], ["sql"], ["ERROR"])
    assert category == "Database"
    unknown, confidence = identify_category(["Synthetic event with no category terms"], [], [None])
    assert unknown == "Unknown"
    assert confidence < 0.5
    code_category, _ = identify_category(["Synthetic database SQLSTATE 40001"], [], ["ERROR"])
    assert code_category == "Database"
    records = [SimpleNamespace(message="Synthetic event", severity=None)]
    insights = build_cluster_insights(
        [{"cluster_label": 0, "record_indexes": [0], "keywords": []}], records
    )
    assert insights[0]["category"] == "Unknown"
    assert "no verified root cause" in insights[0]["possible_explanation"]
