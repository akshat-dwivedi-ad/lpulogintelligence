from datetime import datetime

from fastapi import APIRouter, Query

from app.core.errors import AppError
from app.runtime import store

router = APIRouter(prefix="/datasets", tags=["records"])


@router.get("/{dataset_id}/records")
def list_log_records(
    dataset_id: int,
    analysis_id: int | None = Query(default=None, ge=1),
    q: str | None = Query(default=None, max_length=500),
    source: str | None = Query(default=None, max_length=255),
    severity: str | None = Query(default=None, max_length=32),
    timestamp_from: datetime | None = None,
    timestamp_to: datetime | None = None,
    cluster_label: int | None = None,
    is_anomaly: bool | None = None,
    priority: str | None = Query(default=None, pattern="^(LOW|MEDIUM|HIGH)$"),
    sort_by: str = Query(default="timestamp", pattern="^(timestamp|severity|source|message|original_row)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> dict:
    dataset = store.datasets.get(dataset_id)
    if not dataset:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    if timestamp_from and timestamp_to and timestamp_from > timestamp_to:
        raise AppError(422, "invalid_time_range", "timestamp_from must be before timestamp_to.")
    if any(value is not None for value in (cluster_label, is_anomaly, priority)) and analysis_id is None:
        raise AppError(422, "analysis_filter_required", "Cluster, anomaly, and priority filters require an analysis_id.")

    anomaly_by_record = {}
    if analysis_id is not None:
        run = store.runs.get(analysis_id)
        if not run or run["dataset_id"] != dataset_id:
            raise AppError(404, "analysis_not_found", "Analysis run was not found for this dataset.")
        anomaly_by_record = {item["log_record_id"]: item for item in run["anomalies"]}

    records = list(dataset["records"])
    if q:
        records = [record for record in records if q.lower() in record["message"].lower()]
    if source:
        records = [record for record in records if record["source"] and source.lower() in record["source"].lower()]
    if severity:
        records = [record for record in records if record["severity"] == severity]
    if timestamp_from:
        records = [record for record in records if record["timestamp"] and record["timestamp"] >= timestamp_from]
    if timestamp_to:
        records = [record for record in records if record["timestamp"] and record["timestamp"] <= timestamp_to]
    if analysis_id is not None:
        if cluster_label is not None:
            records = [record for record in records if (anomaly_by_record.get(record["id"]) or {}).get("cluster_label") == cluster_label]
        if is_anomaly is not None:
            records = [record for record in records if (anomaly_by_record.get(record["id"]) or {}).get("is_anomaly") == is_anomaly]
        if priority:
            records = [record for record in records if (anomaly_by_record.get(record["id"]) or {}).get("priority") == priority]

    def sort_value(record):
        value = record[sort_by]
        return "" if value is None else value
    records.sort(key=lambda record: (sort_value(record), record["id"]), reverse=sort_order == "desc")
    total = len(records)
    items = []
    for record in records[offset:offset + limit]:
        result = anomaly_by_record.get(record["id"])
        items.append({
            "id": record["id"], "timestamp": record["timestamp"].isoformat() if record["timestamp"] else None,
            "message": record["message"], "severity": record["severity"], "source": record["source"],
            "user": record["user"], "dataset_id": dataset_id, "source_file": record["source_file"],
            "sheet_name": record["sheet_name"], "original_row": record["original_row"],
            "original_data": record["original_data"],
            "cluster_label": result["cluster_label"] if result else None,
            "distance_to_centroid": result["distance_to_centroid"] if result else None,
            "visualization_x": result["visualization_x"] if result else None,
            "visualization_y": result["visualization_y"] if result else None,
            "anomaly_score": result["anomaly_score"] if result else None,
            "is_anomaly": result["is_anomaly"] if result else None,
            "detection_reason": result["detection_reason"] if result else None,
            "priority": result["priority"] if result else None,
            "priority_score": result["priority_score"] if result else None,
            "priority_evidence": result["priority_evidence"] if result else [],
        })
    return {"data": {"items": items, "total": total, "limit": limit, "offset": offset, "has_more": offset + len(items) < total}}
