import pandas as pd

from app.services.excel.detection import inspect_columns
from app.services.preprocessing.standardize import standardize_sheet


def test_aliases_and_sample_values_suggest_fields():
    frame = pd.DataFrame(
        {
            "Created_At": ["2026-11-19 10:30:00", "2026-11-20 11:00:00"],
            "Error_Details": ["Database connection timeout", "Could not reach service"],
            "Priority": ["critical", "warning"],
            "Device": ["ERP_SERVER_01", "ERP_SERVER_02"],
        }
    )
    suggestions = {item["original_column_name"]: item["suggested_standard_field"] for item in inspect_columns(frame)}
    assert suggestions == {
        "Created_At": "timestamp",
        "Error_Details": "message",
        "Priority": "severity",
        "Device": "source",
    }


def test_sample_values_can_identify_timestamp_despite_ambiguous_header():
    frame = pd.DataFrame({"Activity": ["2026-01-02 10:11:00", "2026-01-03 10:12:00"]})
    suggestion = inspect_columns(frame)[0]
    assert suggestion["suggested_standard_field"] == "timestamp"


def test_standardization_counts_empty_duplicate_invalid_timestamp_and_missing_message():
    frame = pd.DataFrame(
        [
            {"Event_Time": "not-a-date", "Description": "Service is unavailable", "Level": "error"},
            {"Event_Time": "not-a-date", "Description": "Service is unavailable", "Level": "error"},
            {"Event_Time": None, "Description": "  ", "Level": "warning"},
            {"Event_Time": None, "Description": None, "Level": None},
        ]
    )
    result = standardize_sheet(frame, {"Event_Time": "timestamp", "Description": "message", "Level": "severity"}, "synthetic.xlsx", "Logs")
    summary = result["summary"]
    assert len(result["records"]) == 1
    assert summary["total_rows"] == 4
    assert summary["empty_rows"] == 1
    assert summary["duplicate_rows"] == 1
    assert summary["missing_messages"] == 1
    assert summary["invalid_timestamps"] == 2
    assert result["records"][0]["severity"] == "ERROR"
    assert result["records"][0]["timestamp"] is None
    assert result["records"][0]["original_data"]["Description"] == "Service is unavailable"


def test_ambiguous_mapping_does_not_autosuggest():
    frame = pd.DataFrame({"Activity": ["User logged in", "System restarted"]})
    suggestion = inspect_columns(frame)[0]
    assert suggestion["suggested_standard_field"] is None


def test_column_order_does_not_change_detection_and_optional_fields_remain_optional():
    frame = pd.DataFrame(
        {
            "Host": ["SYNTH_NODE_01"],
            "Priority": ["warning"],
            "Message": ["Synthetic event message"],
            "Event_Time": ["2026-03-04 12:00:00"],
        }
    )
    suggestions = {
        item["original_column_name"]: item["suggested_standard_field"]
        for item in inspect_columns(frame)
    }
    assert suggestions == {
        "Host": "source",
        "Priority": "severity",
        "Message": "message",
        "Event_Time": "timestamp",
    }
    quality = standardize_sheet(
        frame,
        {"Message": "message"},
        "synthetic.xlsx",
        "Logs",
    )["summary"]
    assert quality["valid_rows"] == 1
    assert quality["missing_optional_fields"]["timestamp"] == 1
    assert quality["missing_optional_fields"]["severity"] == 1
    assert quality["missing_optional_fields"]["source"] == 1


def test_unmapped_columns_are_preserved_in_original_data():
    frame = pd.DataFrame(
        {"Description": ["Synthetic event"], "Correlation_ID": ["ABC-123"]}
    )
    result = standardize_sheet(frame, {"Description": "message"}, "synthetic.xlsx", "Logs")
    assert result["records"][0]["original_data"]["Correlation_ID"] == "ABC-123"
