from io import BytesIO

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.core.config import settings
from app.main import app
from app.runtime import store


@pytest.fixture()
def client(tmp_path, monkeypatch):
    store.reset()
    monkeypatch.setattr(settings, "max_upload_size_mb", 2)
    with TestClient(app) as test_client:
        yield test_client
    store.reset()


def workbook_bytes(sheets):
    buffer = BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for sheet_name, frame in sheets.items():
            frame.to_excel(writer, sheet_name=sheet_name, index=False)
    return buffer.getvalue()


def test_upload_invalid_and_multisheet_workbook(client, tmp_path):
    assert client.post("/api/datasets/upload").status_code == 400
    bad = client.post("/api/datasets/upload", files=[("files", ("bad.csv", b"a,b", "text/csv"))])
    assert bad.status_code == 415
    corrupt = client.post(
        "/api/datasets/upload",
        files=[("files", ("corrupt.xlsx", b"not an excel workbook", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))],
    )
    assert corrupt.status_code == 422

    content = workbook_bytes(
        {
            "Network": pd.DataFrame({"Date": ["2026-01-01"], "Message": ["Network event"]}),
            "ERP": pd.DataFrame({"Event_Time": ["2026-01-02"], "Description": ["ERP event"]}),
        }
    )
    response = client.post("/api/datasets/upload", files=[("files", ("sample.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))])
    assert response.status_code == 201, response.json()
    dataset = response.json()["data"][0]
    assert dataset["total_sheets"] == 2
    assert {sheet["sheet_name"] for sheet in dataset["sheets"]} == {"Network", "ERP"}
    assert not (tmp_path / "storage").exists()


def test_upload_enforces_file_size_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_size_mb", 0)
    content = workbook_bytes({"Logs": pd.DataFrame({"Message": ["Synthetic event"]})})
    response = client.post(
        "/api/datasets/upload",
        files=[("files", ("large.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))],
    )
    assert response.status_code == 413


def test_mapping_validation_and_records_preserve_source_data(client):
    content = workbook_bytes(
        {
            "Events": pd.DataFrame(
                {
                    "Event_Time": ["not a timestamp", None, "not a timestamp"],
                    "Description": ["Database connection timeout", None, "Database connection timeout"],
                    "Level": ["error", None, "error"],
                }
            )
        }
    )
    uploaded = client.post("/api/datasets/upload", files=[("files", ("logs.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))])
    dataset_id = uploaded.json()["data"][0]["id"]

    no_message = client.post(f"/api/datasets/{dataset_id}/mapping", json={"sheets": [{"sheet_name": "Events", "mappings": [{"original_column_name": "Event_Time", "standard_field": "timestamp"}]}]})
    assert no_message.status_code == 422

    response = client.post(
        f"/api/datasets/{dataset_id}/mapping",
        json={
            "sheets": [
                {
                    "sheet_name": "Events",
                    "mappings": [
                        {"original_column_name": "Event_Time", "standard_field": "timestamp"},
                        {"original_column_name": "Description", "standard_field": "message"},
                        {"original_column_name": "Level", "standard_field": "severity"},
                    ],
                }
            ]
        },
    )
    assert response.status_code == 200
    validation = response.json()["data"]["validation"]
    assert validation["valid_rows"] == 1
    assert validation["duplicate_rows"] == 1
    assert validation["empty_rows"] == 1
    assert validation["invalid_timestamps"] == 2
    assert validation["overall_status"] == "valid"
    assert client.get(f"/api/datasets/{dataset_id}").json()["data"]["status"] == "validated"


def test_health_reports_in_memory_runtime(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["data"] == {
        "status": "ok",
        "storage": "in_memory",
        "database": "not_used",
    }


def test_analysis_pipeline_persists_results_and_keeps_run_history(client):
    content = workbook_bytes(
        {
            "Logs": pd.DataFrame(
                {
                    "Message": [
                        "Synthetic database SQL connection timeout",
                        "Synthetic database transaction deadlock",
                        "Synthetic authentication login denied",
                        "Synthetic authentication password failure",
                    ],
                    "Severity": ["ERROR", "WARNING", "ERROR", "INFO"],
                    "Host": ["SYNTH_DB_1", "SYNTH_DB_1", "SYNTH_AUTH_1", "SYNTH_AUTH_2"],
                    "Timestamp": [
                        "2026-01-01 10:00:00",
                        "2026-01-01 10:01:00",
                        "2026-01-01 10:02:00",
                        "2026-01-01 10:03:00",
                    ],
                }
            )
        }
    )
    uploaded = client.post(
        "/api/datasets/upload",
        files=[
            (
                "files",
                ("synthetic_analysis.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            )
        ],
    )
    dataset_id = uploaded.json()["data"][0]["id"]
    mapped = client.post(
        f"/api/datasets/{dataset_id}/mapping",
        json={
            "sheets": [
                {
                    "sheet_name": "Logs",
                    "mappings": [
                        {"original_column_name": "Message", "standard_field": "message"},
                        {"original_column_name": "Severity", "standard_field": "severity"},
                        {"original_column_name": "Host", "standard_field": "source"},
                        {"original_column_name": "Timestamp", "standard_field": "timestamp"},
                    ],
                }
            ]
        },
    )
    assert mapped.status_code == 200
    missing_dataset = client.post("/api/analysis/9999/clustering", json={})
    assert missing_dataset.status_code == 404

    failed = client.post(
        f"/api/analysis/{dataset_id}/clustering",
        json={"algorithm": "kmeans", "n_clusters": 5},
    )
    assert failed.status_code == 422
    assert client.get(f"/api/analysis/datasets/{dataset_id}/runs").json()["data"][0]["status"] == "failed"

    response = client.post(
        f"/api/analysis/{dataset_id}/clustering",
        json={"algorithm": "kmeans", "n_clusters": 2, "random_state": 9},
    )
    assert response.status_code == 201, response.json()
    analysis_id = response.json()["data"]["analysis_id"]
    assert response.json()["data"]["status"] == "completed"
    assert len(client.get(f"/api/analysis/{analysis_id}/clusters").json()["data"]) >= 1
    assert client.get(f"/api/analysis/{analysis_id}/metrics").json()["data"]["records_analyzed"] == 4
    assert client.get(f"/api/analysis/{analysis_id}/insights").status_code == 200

    anomaly_response = client.post(
        f"/api/analysis/{analysis_id}/anomalies",
        json={"contamination": 0.25, "random_state": 12},
    )
    assert anomaly_response.status_code == 200
    assert anomaly_response.json()["data"]["records_analyzed"] == 4
    assert "higher means stronger anomaly evidence" in anomaly_response.json()["data"]["score_orientation"]
    assert client.get(f"/api/analysis/{analysis_id}/anomalies?only_flagged=false").json()["data"]["total"] == 4
    assert client.get(f"/api/analysis/{analysis_id}/priority-summary").status_code == 200
    assert client.get(f"/api/analysis/{analysis_id}/summary").json()["data"]["anomaly_status"] == "completed"
    records = client.get(
        f"/api/datasets/{dataset_id}/records",
        params={"analysis_id": analysis_id, "q": "database", "limit": 10},
    ).json()["data"]
    assert records["total"] == 2
    assert records["items"][0]["visualization_x"] is not None
    dashboard = client.get(
        "/api/dashboard/summary",
        params={"dataset_id": dataset_id, "analysis_id": analysis_id},
    ).json()["data"]
    assert dashboard["totals"]["processed_records"] == 4
    assert len(dashboard["cluster_distribution"]) == 2

    pdf_report = client.get(f"/api/reports/{analysis_id}/pdf")
    assert pdf_report.status_code == 200
    assert pdf_report.headers["content-type"] == "application/pdf"
    assert pdf_report.content.startswith(b"%PDF")
    excel_report = client.get(f"/api/reports/{analysis_id}/excel")
    assert excel_report.status_code == 200
    workbook = load_workbook(BytesIO(excel_report.content), read_only=True)
    assert workbook.sheetnames == [
        "Executive Summary",
        "All Processed Logs",
        "Clusters",
        "Anomalies",
        "Insights",
        "Priority Summary",
    ]
    assert client.get(f"/api/reports?analysis_id={analysis_id}").json()["data"]
    assert client.get("/api/reports/9999/pdf").status_code == 404

    second = client.post(
        f"/api/analysis/{dataset_id}/clustering",
        json={"algorithm": "dbscan", "eps": 0.01, "min_samples": 3},
    )
    assert second.status_code == 201
    comparison = client.post(
        f"/api/analysis/{dataset_id}/clustering/compare",
        json={
            "configurations": [
                {"algorithm": "kmeans", "n_clusters": 2},
                {"algorithm": "dbscan", "eps": 0.1, "min_samples": 2},
            ]
        },
    )
    assert comparison.status_code == 201
    assert len(comparison.json()["data"]["analyses"]) == 2
    assert "no single metric" in comparison.json()["data"]["comparison_note"]
    history = client.get(f"/api/analysis/datasets/{dataset_id}/runs").json()["data"]
    assert len(history) == 5
    assert len({run["analysis_id"] for run in history}) == 5
