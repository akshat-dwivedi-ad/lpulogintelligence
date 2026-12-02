import hashlib
import json
import math
from datetime import datetime
from typing import Any

import pandas as pd


SEVERITY_MAP = {
    "trace": "TRACE",
    "debug": "DEBUG",
    "info": "INFO",
    "information": "INFO",
    "notice": "INFO",
    "warn": "WARNING",
    "warning": "WARNING",
    "err": "ERROR",
    "error": "ERROR",
    "fatal": "CRITICAL",
    "critical": "CRITICAL",
}


def _json_value(value: Any) -> Any:
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.isoformat()
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def _parse_timestamp(value: Any) -> datetime | None:
    if value is None or pd.isna(value):
        return None
    parsed = pd.to_datetime(value, errors="coerce", format="mixed")
    if pd.isna(parsed):
        return None
    return parsed.to_pydatetime().replace(tzinfo=None)


def _fingerprint(original: dict, message: str, timestamp: datetime | None) -> str:
    payload = json.dumps(
        {"data": original, "message": message, "timestamp": timestamp.isoformat() if timestamp else None},
        sort_keys=True,
        default=str,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def standardize_sheet(
    frame: pd.DataFrame,
    mappings: dict[str, str],
    source_file: str,
    sheet_name: str,
    seen_fingerprints: set[str] | None = None,
) -> dict:
    records = []
    seen = seen_fingerprints if seen_fingerprints is not None else set()
    counters = {
        "total_rows": len(frame),
        "valid_rows": 0,
        "empty_rows": 0,
        "duplicate_rows": 0,
        "missing_messages": 0,
        "invalid_timestamps": 0,
    }
    warnings = []
    if "message" not in mappings.values():
        empty_rows = sum(
            all(
                pd.isna(value) or (isinstance(value, str) and not value.strip())
                for value in row
            )
            for row in frame.itertuples(index=False, name=None)
        )
        return {
            "records": records,
            "summary": {
                **counters,
                "valid_rows": 0,
                "empty_rows": empty_rows,
                "missing_messages": len(frame) - empty_rows,
                "missing_optional_fields": {"timestamp": len(frame), "severity": len(frame), "source": len(frame), "user": len(frame)},
                "mapping_warnings": ["Required field 'message' is not mapped."],
                "status": "blocked",
            },
        }

    missing_optional = {field: 0 for field in ("timestamp", "severity", "source", "user")}
    for row_index, row in frame.iterrows():
        original = {str(column): _json_value(value) for column, value in row.items()}
        if all(value is None or (isinstance(value, str) and not value.strip()) for value in original.values()):
            counters["empty_rows"] += 1
            continue

        canonical = {}
        for column, field in mappings.items():
            canonical[field] = row.get(column)
        message_value = canonical.get("message")
        message = None if pd.isna(message_value) else str(message_value).strip()
        if not message:
            counters["missing_messages"] += 1
            continue

        timestamp_value = canonical.get("timestamp")
        timestamp = _parse_timestamp(timestamp_value) if "timestamp" in mappings.values() else None
        if "timestamp" in mappings.values() and timestamp_value is not None and not pd.isna(timestamp_value) and timestamp is None:
            counters["invalid_timestamps"] += 1
        severity_value = canonical.get("severity")
        severity = str(severity_value).strip() if severity_value is not None and not pd.isna(severity_value) else None
        if severity:
            severity = SEVERITY_MAP.get(severity.lower(), severity.upper())
        source_value = canonical.get("source")
        user_value = canonical.get("user")
        source = str(source_value).strip() if source_value is not None and not pd.isna(source_value) else None
        user = str(user_value).strip() if user_value is not None and not pd.isna(user_value) else None

        for field, value in (("timestamp", timestamp), ("severity", severity), ("source", source), ("user", user)):
            if value is None:
                missing_optional[field] += 1
        fingerprint = _fingerprint(original, message, timestamp)
        if fingerprint in seen:
            counters["duplicate_rows"] += 1
            continue
        seen.add(fingerprint)
        records.append(
            {
                "timestamp": timestamp,
                "message": message,
                "severity": severity,
                "source": source,
                "user": user,
                "original_row": int(row_index) + 2,
                "source_file": source_file,
                "sheet_name": sheet_name,
                "original_data": original,
            }
        )

    counters["valid_rows"] = len(records)
    if counters["invalid_timestamps"]:
        warnings.append(f"{counters['invalid_timestamps']} timestamp values could not be parsed.")
    if counters["missing_messages"]:
        warnings.append(f"{counters['missing_messages']} rows have no usable message and were excluded.")
    return {
        "records": records,
        "summary": {
            **counters,
            "missing_optional_fields": missing_optional,
            "mapping_warnings": warnings,
            "status": "valid" if records else "blocked",
        },
    }
