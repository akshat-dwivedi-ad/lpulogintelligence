from collections import Counter

from fastapi import APIRouter, Query

from app.core.errors import AppError
from app.runtime import store

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary")
def dashboard_summary(
    dataset_id: int | None = Query(default=None, ge=1),
    analysis_id: int | None = Query(default=None, ge=1),
) -> dict:
    if dataset_id is not None and dataset_id not in store.datasets:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")

    datasets = list(store.datasets.values())
    if dataset_id is not None:
        datasets = [store.datasets[dataset_id]]
    records = [
        record
        for dataset in datasets
        for record in dataset["records"]
    ]
    runs = [run for run in store.runs.values() if analysis_id is None or run["id"] == analysis_id]
    if dataset_id is not None:
        runs = [run for run in runs if run["dataset_id"] == dataset_id]
    runs.sort(key=lambda run: (run["created_at"], run["id"]), reverse=True)
    active_run = runs[0] if runs and runs[0]["status"] == "completed" else None
    if analysis_id is not None and active_run is None:
        raise AppError(404, "analysis_not_found", "Analysis run was not found.")

    severity = Counter(record["severity"] or "Unknown" for record in records)
    sources = Counter(record["source"] for record in records if record["source"])
    dates = Counter(record["timestamp"].date().isoformat() for record in records if record["timestamp"])
    frequent = Counter(record["message"] for record in records)

    cluster_distribution = []
    anomaly_distribution = [{"name": "Anomalous", "count": 0}, {"name": "Normal", "count": 0}]
    priority_distribution = [{"name": level, "count": 0} for level in ("LOW", "MEDIUM", "HIGH")]
    important_insights = []
    if active_run:
        cluster_distribution = [
            {
                "name": f"Noise ({cluster['cluster_label']})" if cluster["cluster_label"] == -1 else f"Cluster {cluster['cluster_label']}",
                "cluster_label": cluster["cluster_label"],
                "count": cluster["record_count"],
            }
            for cluster in active_run["clusters"]
        ]
        anomalous = sum(result["is_anomaly"] is True for result in active_run["anomalies"])
        normal = sum(result["is_anomaly"] is False for result in active_run["anomalies"])
        anomaly_distribution = [{"name": "Anomalous", "count": anomalous}, {"name": "Normal", "count": normal}]
        priority_distribution = [
            {"name": level, "count": sum(result["priority"] == level for result in active_run["anomalies"])}
            for level in ("LOW", "MEDIUM", "HIGH")
        ]
        important_insights = [
            {
                "id": insight["id"], "title": insight["title"], "category": insight["category"],
                "priority": insight["priority"], "description": insight["description"],
                "confidence": insight["confidence"],
            }
            for insight in active_run["insights"][:5]
        ]

    recent_datasets = sorted(datasets, key=lambda item: item["created_at"], reverse=True)[:5]
    quality_warnings = [
        {
            "dataset_id": item["id"], "dataset_name": item["dataset_name"], "status": item["status"],
            "message": None if item["status"] == "validated" else "Dataset has not completed mapping and validation.",
        }
        for item in recent_datasets
        if item["status"] != "validated"
    ]
    priority_counts = {item["name"].lower(): item["count"] for item in priority_distribution}
    return {"data": {
        "totals": {
            "datasets": len(datasets), "processed_records": len(records),
            "clusters": len(cluster_distribution), "anomalies": anomaly_distribution[0]["count"],
            "priorities": priority_counts,
        },
        "dataset_id": dataset_id,
        "analysis_id": active_run["id"] if active_run else None,
        "logs_by_severity": [{"name": name, "count": count} for name, count in severity.most_common()],
        "logs_by_source": [{"name": name, "count": count} for name, count in sources.most_common(8)],
        "logs_over_time": [{"date": date, "count": count} for date, count in sorted(dates.items())[-30:]],
        "cluster_distribution": cluster_distribution,
        "anomaly_distribution": anomaly_distribution,
        "priority_distribution": priority_distribution,
        "frequently_seen_messages": [{"message": message[:240], "count": count} for message, count in frequent.most_common(8)],
        "important_insights": important_insights,
        "recent_datasets": [
            {key: item[key] for key in ("id", "dataset_name", "original_filename", "status", "total_records", "created_at")}
            for item in recent_datasets
        ],
        "recent_runs": [
            {
                "id": run["id"], "dataset_id": run["dataset_id"], "status": run["status"],
                "anomaly_status": run["anomaly_status"], "created_at": run["created_at"],
                "completed_at": run["completed_at"],
            }
            for run in runs[:5]
        ],
        "quality_warnings": quality_warnings,
    }}
