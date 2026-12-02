import difflib
import re
from typing import Any

import pandas as pd


ALIASES = {
    "timestamp": {"date", "time", "event_time", "created_at", "timestamp", "datetime", "event date"},
    "message": {"message", "description", "error_details", "event", "log_message", "details"},
    "severity": {"level", "severity", "priority", "log_level", "type"},
    "source": {"device", "server", "host", "system", "source", "computer", "hostname"},
    "user": {"user_id", "username", "account", "user", "actor", "login"},
}
FIELDS = tuple(ALIASES)
FIELD_TOKENS = {
    "timestamp": ("date", "time", "timestamp"),
    "message": ("message", "description", "error", "event", "activity", "detail"),
    "severity": ("level", "severity", "priority"),
    "source": ("device", "server", "host", "system", "source"),
    "user": ("user", "account", "login", "actor"),
}
SEVERITIES = {"trace", "debug", "info", "information", "notice", "warn", "warning", "error", "err", "fatal", "critical"}


def _normalized_name(name: Any) -> str:
    return re.sub(r"[\s\-./]+", "_", str(name).strip().lower()).strip("_")


def _sample_values(series: pd.Series) -> list[Any]:
    return series.dropna().head(30).tolist()


def _timestamp_ratio(values: list[Any]) -> float:
    if not values:
        return 0
    parsed = pd.to_datetime(pd.Series(values), errors="coerce", format="mixed")
    return float(parsed.notna().mean())


def detect_type(series: pd.Series) -> str:
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime"
    if pd.api.types.is_bool_dtype(series):
        return "boolean"
    if pd.api.types.is_numeric_dtype(series):
        return "number"
    return "text"


def inspect_columns(frame: pd.DataFrame) -> list[dict]:
    columns = []
    for name in frame.columns:
        series = frame[name]
        values = _sample_values(series)
        name_norm = _normalized_name(name)
        candidates: list[tuple[str, float, str]] = []
        for field in FIELDS:
            alias_score = 1.0 if name_norm in {_normalized_name(alias) for alias in ALIASES[field]} else 0
            similarity = max(
                (difflib.SequenceMatcher(None, name_norm, _normalized_name(alias)).ratio() for alias in ALIASES[field]),
                default=0,
            )
            sample_score = 0.0
            reason = "column name similarity"
            timestamp_ratio = _timestamp_ratio(values)
            if field == "timestamp":
                sample_score = timestamp_ratio
                reason = "column name and timestamp-like sample values"
            elif field == "severity":
                text_values = [str(value).strip().lower() for value in values]
                sample_score = (
                    sum(value in SEVERITIES for value in text_values) / len(text_values)
                    if text_values
                    else 0
                )
                reason = "column name and recognized severity labels"
            elif field == "user":
                user_ratio = (
                    sum(bool(re.search(r"(@|\\|/|\\buser\\b)", str(value), re.I)) for value in values)
                    / len(values)
                    if values
                    else 0
                )
                sample_score = user_ratio * 0.5
                reason = "column name and account-like sample values"
            elif field == "source":
                token_ratio = (
                    sum(bool(re.search(r"[_\\-]|\\b(server|host|node|device)\\b", str(value), re.I)) for value in values)
                    / len(values)
                    if values
                    else 0
                )
                sample_score = token_ratio * 0.45
                reason = "column name and host/device-like sample values"
            elif field == "message":
                text_ratio = (
                    sum(isinstance(value, str) and len(value.strip()) >= 8 for value in values) / len(values)
                    if values
                    else 0
                )
                sample_score = text_ratio * 0.45
                reason = "column name and descriptive text sample values"

            type_adjustment = 0
            if field == "timestamp" and detect_type(series) in {"datetime", "text"}:
                type_adjustment = 0.08
            elif field == "message" and detect_type(series) == "text":
                type_adjustment = 0.05
            elif field == "severity" and detect_type(series) in {"text", "number"}:
                type_adjustment = 0.02
            confidence = max(alias_score, similarity * 0.7, similarity * 0.45 + sample_score + type_adjustment)
            confidence = min(confidence, 1.0)
            candidates.append((field, confidence, reason))

        candidates.sort(key=lambda candidate: candidate[1], reverse=True)
        best_field, best_score, reason = candidates[0]
        runner_up = candidates[1][1] if len(candidates) > 1 else 0
        missing_pct = float(series.isna().mean() * 100) if len(series) else 100.0
        suggested = best_field if best_score >= 0.72 and best_score - runner_up >= 0.08 else None
        columns.append(
            {
                "original_column_name": str(name),
                "detected_type": detect_type(series),
                "missing_percentage": round(missing_pct, 2),
                "suggested_standard_field": suggested,
                "mapping_confidence": round(best_score, 3),
                "reason": reason if suggested else "Ambiguous or low-confidence match; please map manually.",
            }
        )
    return columns
