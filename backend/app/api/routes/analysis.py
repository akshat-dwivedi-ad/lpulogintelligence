import numpy as np
from fastapi import APIRouter, Query
from types import SimpleNamespace

from app.core.errors import AppError
from app.runtime import store
from app.schemas.analysis import AnomalyRequest, ClusteringRequest, ComparisonRequest
from app.services.anomaly.detector import detect_anomalies
from app.services.clustering.engine import cluster_text
from app.services.feature_engineering.anomaly import build_anomaly_features
from app.services.feature_engineering.text import build_tfidf
from app.services.interpretation.engine import build_cluster_insights, identify_category
from app.services.priority.engine import estimate_priorities

router = APIRouter(prefix="/analysis", tags=["analysis"])


def _run_or_404(analysis_id: int) -> dict:
    run = store.runs.get(analysis_id)
    if not run:
        raise AppError(404, "analysis_not_found", "Analysis run was not found.")
    return run


def _check_complete(run: dict) -> None:
    if run["status"] == "failed":
        raise AppError(409, "analysis_failed", run.get("error_message") or "Analysis run failed.")
    if run["status"] != "completed":
        raise AppError(409, "analysis_not_complete", "Analysis run has not completed clustering.")


def _run_json(run: dict) -> dict:
    return {
        "analysis_id": run["id"], "dataset_id": run["dataset_id"], "status": run["status"],
        "anomaly_status": run["anomaly_status"], "algorithm_configuration": run["algorithm_configuration"],
        "feature_configuration": run["feature_configuration"], "metrics": run["result_metrics"],
        "error_message": run.get("error_message"), "created_at": run["created_at"],
        "completed_at": run.get("completed_at"),
    }


@router.post("/{dataset_id}/clustering", status_code=201)
def create_clustering_analysis(dataset_id: int, payload: ClusteringRequest) -> dict:
    dataset = store.datasets.get(dataset_id)
    if not dataset:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    records = dataset["records"]
    if not records:
        raise AppError(422, "dataset_has_no_records", "Dataset has no standardized log records.")

    run_id = store.next_run_id
    store.next_run_id += 1
    run = {
        "id": run_id, "dataset_id": dataset_id, "status": "processing", "anomaly_status": "pending",
        "algorithm_configuration": payload.model_dump(), "feature_configuration": {},
        "result_metrics": {}, "error_message": None, "created_at": store.now(),
        "completed_at": None, "clusters": [], "anomalies": [], "insights": [],
    }
    store.runs[run_id] = run
    try:
        if payload.algorithm == "kmeans" and payload.n_clusters > len(records):
            raise AppError(422, "cluster_count_exceeds_records", f"n_clusters ({payload.n_clusters}) cannot exceed record count ({len(records)}).")
        messages = [str(record["message"]) for record in records]
        text_features = build_tfidf(messages, payload.vectorizer)
        clustering = cluster_text(text_features, payload.algorithm, messages, {
            "n_clusters": payload.n_clusters, "eps": payload.eps, "min_samples": payload.min_samples,
            "random_state": payload.random_state, "n_init": payload.n_init,
            "svd_components": payload.svd_components,
        })
        labels = clustering["labels"]
        clusters = []
        for cluster in clustering["clusters"]:
            label = cluster["cluster_label"]
            indexes = np.flatnonzero(labels == label).tolist()
            members = [records[index] for index in indexes]
            category, _ = identify_category(
                [record["message"] for record in members], cluster["keywords"],
                [record["severity"] for record in members],
            )
            representatives = []
            for representative in cluster["representative_records"]:
                record = records[representative["record_index"]]
                representatives.append({
                    "log_record_id": record["id"], "message": record["message"][:500],
                    "original_filename": record["source_file"], "original_row": record["original_row"],
                    "sheet_name": record["sheet_name"], "distance": representative["distance"],
                })
            clusters.append({
                "cluster_label": label, "record_count": cluster["record_count"],
                "percentage": round(cluster["record_count"] * 100 / len(records), 2),
                "keywords": cluster["keywords"], "representative_records": representatives,
                "likely_category": category, "record_indexes": indexes,
            })

        record_objects = [SimpleNamespace(**record) for record in records]
        base_priorities = estimate_priorities(record_objects, configuration=payload.priority_rules)
        anomalies = []
        for index, record in enumerate(records):
            embedding = clustering["embedding"]
            anomalies.append({
                "dataset_id": dataset_id, "analysis_run_id": run_id, "log_record_id": record["id"],
                "cluster_label": int(labels[index]),
                "visualization_x": float(embedding[index, 0]) if embedding.shape[1] else 0.0,
                "visualization_y": float(embedding[index, 1]) if embedding.shape[1] > 1 else 0.0,
                "distance_to_centroid": float(clustering["distances"][index]) if np.isfinite(clustering["distances"][index]) else None,
                "priority": base_priorities[index]["priority"],
                "priority_score": base_priorities[index]["score"],
                "priority_evidence": base_priorities[index]["evidence"],
                "anomaly_score": None, "is_anomaly": None, "detection_reason": None,
            })
        anomaly_flags = None
        insights = build_cluster_insights(
            [{**cluster} for cluster in clusters], record_objects, anomaly_flags
        )
        run["clusters"] = [{**cluster} for cluster in clusters]
        run["anomalies"] = anomalies
        run["insights"] = [{"id": index + 1, **insight} for index, insight in enumerate(insights)]
        run["algorithm_configuration"] = {**payload.model_dump(), "parameters": clustering["parameters"]}
        run["feature_configuration"] = {
            "text_features": "tfidf", "vectorizer": text_features.configuration,
            "vocabulary_size": len(text_features.vocabulary),
        }
        run["result_metrics"] = {
            **clustering["metrics"], "algorithm": payload.algorithm,
            "representative_records_inspected": sum(len(cluster["representative_records"]) for cluster in clusters),
            "vectorizer": text_features.configuration, "anomaly_detection": "pending",
        }
        run["status"] = "completed"
        run["completed_at"] = store.now()
        return {"data": {**_run_json(run), "clusters": run["clusters"]}}
    except AppError as exc:
        run["status"] = "failed"
        run["error_message"] = exc.message
        run["completed_at"] = store.now()
        raise
    except (ValueError, TypeError) as exc:
        run["status"] = "failed"
        run["error_message"] = str(exc)
        run["completed_at"] = store.now()
        raise AppError(422, "analysis_configuration_invalid", str(exc)) from exc


@router.get("/datasets/{dataset_id}/runs")
def list_analysis_runs(dataset_id: int) -> dict:
    if dataset_id not in store.datasets:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    runs = [run for run in store.runs.values() if run["dataset_id"] == dataset_id]
    runs.sort(key=lambda run: (run["created_at"], run["id"]), reverse=True)
    return {"data": [_run_json(run) for run in runs]}


@router.post("/{dataset_id}/clustering/compare", status_code=201)
def compare_clustering_configurations(dataset_id: int, payload: ComparisonRequest) -> dict:
    if dataset_id not in store.datasets:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    outputs = [create_clustering_analysis(dataset_id, config)["data"] for config in payload.configurations]
    return {"data": {"analyses": outputs, "comparison_note": "Configurations are reported side by side; no single metric is treated as proof of overall superiority."}}


@router.get("/{analysis_id}/clusters")
def get_clusters(analysis_id: int) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    return {"data": [
        {
            "cluster_id": index + 1,
            **{key: value for key, value in cluster.items() if key != "record_indexes"},
        }
        for index, cluster in enumerate(run["clusters"])
    ]}


@router.get("/{analysis_id}/metrics")
def get_metrics(analysis_id: int) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    return {"data": run["result_metrics"]}


@router.post("/{analysis_id}/anomalies")
def run_anomaly_detection(analysis_id: int, payload: AnomalyRequest) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    records = store.datasets[run["dataset_id"]]["records"]
    record_objects = [SimpleNamespace(**record) for record in records]
    results = run["anomalies"]
    if len(results) != len(records):
        raise AppError(409, "cluster_results_missing", "Clustering assignments are unavailable.")
    try:
        text_features = build_tfidf(
            [str(record["message"]) for record in records],
            run["feature_configuration"].get("vectorizer", {}),
        )
        distances = np.asarray([result["distance_to_centroid"] if result["distance_to_centroid"] is not None else np.nan for result in results])
        features, feature_names = build_anomaly_features(record_objects, text_features.matrix, distances)
        detection = detect_anomalies(features, payload.model_dump())
        priority_rules = payload.priority_rules or run["algorithm_configuration"].get("priority_rules", {})
        priorities = estimate_priorities(
            record_objects, detection["is_anomaly"].tolist(), detection["scores"].tolist(), priority_rules
        )
        for index, result in enumerate(results):
            result["anomaly_score"] = float(detection["scores"][index])
            result["is_anomaly"] = bool(detection["is_anomaly"][index])
            result["detection_reason"] = f"Isolation Forest anomaly score {result['anomaly_score']:.6f}; configured threshold {detection['threshold']:.6f}."
            result["priority"] = priorities[index]["priority"]
            result["priority_score"] = priorities[index]["score"]
            result["priority_evidence"] = priorities[index]["evidence"]
        run["anomaly_status"] = "completed"
        run["algorithm_configuration"] = {
            **run["algorithm_configuration"], "anomaly_detection": detection["configuration"],
            "priority_rules": priority_rules,
        }
        run["feature_configuration"] = {**run["feature_configuration"], "anomaly_features": feature_names}
        run["result_metrics"] = {
            **run["result_metrics"], "anomaly_detection": {
                "records_analyzed": len(records),
                "anomalies_detected": int(np.sum(detection["is_anomaly"])),
                "threshold": detection["threshold"],
                "score_orientation": "higher means stronger anomaly evidence",
            },
        }
        run["insights"] = [
            {"id": index + 1, **insight}
            for index, insight in enumerate(build_cluster_insights(run["clusters"], record_objects, detection["is_anomaly"].tolist()))
        ]
        return {"data": {
            "analysis_id": run["id"], "records_analyzed": len(records),
            "anomalies_detected": int(np.sum(detection["is_anomaly"])),
            "threshold": detection["threshold"], "score_orientation": "higher means stronger anomaly evidence",
            "features_used": feature_names, "anomaly_status": run["anomaly_status"],
        }}
    except (ValueError, TypeError) as exc:
        raise AppError(422, "anomaly_configuration_invalid", str(exc)) from exc


@router.get("/{analysis_id}/anomalies")
def get_anomalies(
    analysis_id: int, only_flagged: bool = Query(default=True),
    limit: int = Query(default=100, ge=1, le=1000), offset: int = Query(default=0, ge=0),
) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    records = {record["id"]: record for record in store.datasets[run["dataset_id"]]["records"]}
    items = [item for item in run["anomalies"] if not only_flagged or item["is_anomaly"] is True]
    items.sort(key=lambda item: (item["anomaly_score"] is None, -(item["anomaly_score"] or 0), item["log_record_id"]))
    total = len(items)
    output = []
    for result in items[offset:offset + limit]:
        record = records[result["log_record_id"]]
        output.append({
            **result, "message": record["message"], "timestamp": record["timestamp"].isoformat() if record["timestamp"] else None,
            "severity": record["severity"], "source": record["source"], "user": record["user"],
            "original_filename": record["source_file"], "original_row": record["original_row"],
            "sheet_name": record["sheet_name"],
        })
    return {"data": {"analysis_id": run["id"], "anomaly_status": run["anomaly_status"], "total": total, "items": output}}


@router.get("/{analysis_id}/priority-summary")
def get_priority_summary(analysis_id: int) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    counts = {level: 0 for level in ("LOW", "MEDIUM", "HIGH")}
    evidence_counts = {}
    for result in run["anomalies"]:
        counts[result["priority"]] = counts.get(result["priority"], 0) + 1
        for item in result["priority_evidence"]:
            evidence_counts[item["type"]] = evidence_counts.get(item["type"], 0) + 1
    return {"data": {
        "analysis_id": run["id"], "records_scored": len(run["anomalies"]), "priority_counts": counts,
        "contributing_evidence_counts": evidence_counts, "anomaly_detection_status": run["anomaly_status"],
        "note": "Operational priority is rule-based and distinct from anomaly classification.",
    }}


@router.get("/{analysis_id}/insights")
def get_insights(analysis_id: int) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    return {"data": [
        {**insight, "confidence_note": "Heuristic qualification, not measured model accuracy."}
        for insight in run["insights"]
    ]}


@router.get("/{analysis_id}/summary")
def get_analysis_summary(analysis_id: int) -> dict:
    run = _run_or_404(analysis_id)
    _check_complete(run)
    return {"data": {
        **_run_json(run), "cluster_count": len(run["clusters"]),
        "anomalies_detected": sum(result["is_anomaly"] is True for result in run["anomalies"]),
        "records_analyzed": len(run["anomalies"]), "insights_count": len(run["insights"]),
        "priority_summary": {level: sum(result["priority"] == level for result in run["anomalies"]) for level in ("LOW", "MEDIUM", "HIGH")},
        "metrics": run["result_metrics"],
    }}
