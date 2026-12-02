from collections import Counter, defaultdict


SEVERITY_WEIGHTS = {
    "CRITICAL": 3,
    "FATAL": 3,
    "ERROR": 2,
    "ERR": 2,
    "WARNING": 1,
    "WARN": 1,
}


def estimate_priorities(
    records: list,
    anomaly_flags: list[bool] | None = None,
    anomaly_scores: list[float] | None = None,
    configuration: dict | None = None,
) -> list[dict]:
    config = {
        "high_threshold": 5,
        "medium_threshold": 2,
        "repeated_event_threshold": 3,
        "affected_source_threshold": 3,
        "persistence_seconds": 3600,
        **(configuration or {}),
    }
    anomaly_flags = anomaly_flags or [False] * len(records)
    anomaly_scores = anomaly_scores or [0.0] * len(records)
    message_counts = Counter(str(record.message or "").strip().lower() for record in records)
    message_sources = defaultdict(set)
    message_times = defaultdict(list)
    for record in records:
        key = str(record.message or "").strip().lower()
        if record.source:
            message_sources[key].add(record.source)
        if record.timestamp:
            message_times[key].append(record.timestamp)

    output = []
    for index, record in enumerate(records):
        key = str(record.message or "").strip().lower()
        score = 0
        evidence = []
        severity = str(record.severity or "").upper()
        severity_weight = SEVERITY_WEIGHTS.get(severity, 0)
        if severity_weight:
            score += severity_weight
            evidence.append({"type": "severity", "value": severity, "weight": severity_weight})
        if anomaly_flags[index]:
            score += 1
            evidence.append(
                {
                    "type": "anomaly",
                    "value": True,
                    "score": round(float(anomaly_scores[index]), 6),
                    "weight": 1,
                }
            )
        repeat_count = message_counts[key]
        if repeat_count >= int(config["repeated_event_threshold"]):
            score += 1
            evidence.append({"type": "repeated_message", "count": repeat_count, "weight": 1})
        source_count = len(message_sources[key])
        if source_count >= int(config["affected_source_threshold"]):
            score += 1
            evidence.append({"type": "affected_sources", "count": source_count, "weight": 1})
        times = message_times[key]
        if len(times) > 1:
            span = (max(times) - min(times)).total_seconds()
            if span >= float(config["persistence_seconds"]):
                score += 1
                evidence.append({"type": "persistence_seconds", "value": span, "weight": 1})
        if score >= int(config["high_threshold"]):
            priority = "HIGH"
        elif score >= int(config["medium_threshold"]):
            priority = "MEDIUM"
        else:
            priority = "LOW"
        output.append(
            {
                "priority": priority,
                "score": score,
                "evidence": evidence,
                "reason": (
                    f"{priority} priority from {len(evidence)} contributing rule(s); "
                    "anomaly status is not a severity or incident verdict."
                ),
            }
        )
    return output
