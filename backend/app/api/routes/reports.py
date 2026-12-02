from io import BytesIO
from types import SimpleNamespace

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.core.errors import AppError
from app.runtime import store
from app.services.reporting.documents import build_excel_report, build_pdf_report

router = APIRouter(prefix="/reports", tags=["reports"])


def _report_data(analysis_id: int) -> dict:
    run = store.runs.get(analysis_id)
    if not run:
        raise AppError(404, "analysis_not_found", "Analysis run was not found.")
    if run["status"] != "completed":
        raise AppError(409, "analysis_not_complete", "Reports require a completed analysis run.")
    dataset = store.datasets.get(run["dataset_id"])
    if not dataset:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    records = dataset["records"]
    anomalies = {item["log_record_id"]: item for item in run["anomalies"]}
    record_results = [
        (
            SimpleNamespace(
                id=record["id"], timestamp=record["timestamp"], message=record["message"],
                severity=record["severity"], source=record["source"], user=record["user"],
                source_file=record["source_file"], sheet_name=record["sheet_name"],
                original_row=record["original_row"], original_data=record["original_data"],
            ),
            SimpleNamespace(**anomalies[record["id"]]),
        )
        for record in records
        if record["id"] in anomalies
    ]
    clusters = [SimpleNamespace(**cluster) for cluster in run["clusters"]]
    insights = [SimpleNamespace(**insight) for insight in run["insights"]]
    priority_counts = {
        level: sum(item["priority"] == level for item in run["anomalies"])
        for level in ("LOW", "MEDIUM", "HIGH")
    }
    validation = dataset["validation"] or {}
    quality = {
        "status": "available" if validation else "not_validated",
        "total_rows": validation.get("total_rows"),
        "valid_rows": len(records),
        "empty_rows": validation.get("empty_rows"),
        "duplicate_rows": validation.get("duplicate_rows"),
        "missing_messages": validation.get("missing_messages"),
        "invalid_timestamps": validation.get("invalid_timestamps"),
        "missing_optional_fields": validation.get("missing_optional_fields", {}),
        "mapping_warnings": validation.get("mapping_warnings", []),
    }
    return {
        "dataset": {
            "id": dataset["id"], "dataset_name": dataset["dataset_name"],
            "original_filename": dataset["original_filename"], "total_sheets": dataset["total_sheets"],
            "file_size": dataset["file_size"],
        },
        "run": {
            "id": run["id"], "dataset_id": run["dataset_id"], "status": run["status"],
            "anomaly_status": run["anomaly_status"], "algorithm_configuration": run["algorithm_configuration"],
            "feature_configuration": run["feature_configuration"], "result_metrics": run["result_metrics"],
            "created_at": run["created_at"], "completed_at": run["completed_at"],
        },
        "quality": quality, "record_count": len(records), "records": record_results,
        "clusters": clusters, "insights": insights, "priority_counts": priority_counts,
    }


@router.get("")
def list_reports(analysis_id: int | None = Query(default=None, ge=1)) -> dict:
    reports = [
        report for report in store.reports
        if analysis_id is None or report["analysis_run_id"] == analysis_id
    ]
    reports.sort(key=lambda report: report["created_at"], reverse=True)
    return {"data": [
        {
            "id": report["id"], "analysis_id": report["analysis_run_id"],
            "dataset_id": report["dataset_id"], "report_type": report["report_type"],
            "created_at": report["created_at"],
        }
        for report in reports
    ]}


def _create_report(analysis_id: int, report_type: str) -> StreamingResponse:
    data = _report_data(analysis_id)
    content = build_pdf_report(data) if report_type == "pdf" else build_excel_report(data)
    extension = "xlsx" if report_type == "excel" else "pdf"
    media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" if report_type == "excel" else "application/pdf"
    report_id = store.next_report_id
    store.next_report_id += 1
    store.reports.append({
        "id": report_id, "dataset_id": data["dataset"]["id"],
        "analysis_run_id": analysis_id, "report_type": report_type,
        "created_at": store.now(),
    })
    return StreamingResponse(
        BytesIO(content),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="lpu_analysis_{analysis_id}.{extension}"'},
    )


@router.get("/{analysis_id}/pdf")
def download_pdf_report(analysis_id: int) -> StreamingResponse:
    return _create_report(analysis_id, "pdf")


@router.get("/{analysis_id}/excel")
def download_excel_report(analysis_id: int) -> StreamingResponse:
    return _create_report(analysis_id, "excel")
