import re
from collections import Counter


CATEGORY_PATTERNS = {
    "Authentication": re.compile(
        r"\b(auth(?:entication|orization)?|login|logon|password|credential|token|permission|access denied|unauthorized|forbidden|account)\b",
        re.I,
    ),
    "Database": re.compile(
        r"\b(database|sql|mysql|postgres(?:ql)?|oracle|query|deadlock|connection pool|transaction|constraint violation|SQLSTATE|ER_[A-Z_]+)\b|ORA-\d{4,5}\b",
        re.I,
    ),
    "Network": re.compile(
        r"\b(network|tcp|udp|dns|http|https|socket|firewall|connection refused|timeout|packet|tls|ssl|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)\b",
        re.I,
    ),
    "Application": re.compile(
        r"\b(application|exception|stack trace|http 5\d\d|service|api|request|runtime|module|NullPointerException|Traceback)\b",
        re.I,
    ),
    "System Resource": re.compile(
        r"\b(cpu|memory|disk|storage|resource|out of memory|oom|process limit|file descriptor|swap|ENOMEM|ENOSPC)\b",
        re.I,
    ),
}


def identify_category(messages: list[str], keywords: list[str], severities: list[str | None]) -> tuple[str, float]:
    evidence_text = " ".join([*messages, *keywords])
    matches = {
        category: len(pattern.findall(evidence_text))
        for category, pattern in CATEGORY_PATTERNS.items()
    }
    nonzero = [(category, count) for category, count in matches.items() if count]
    if not nonzero:
        return "Unknown", 0.2 if any(severities) else 0.1
    nonzero.sort(key=lambda item: (-item[1], item[0]))
    category, count = nonzero[0]
    total = sum(matches.values())
    confidence = min(0.9, 0.45 + 0.1 * count + 0.15 * (count / total))
    return category, round(confidence, 2)


def build_cluster_insights(clusters: list[dict], records: list, anomaly_flags: list[bool] | None = None) -> list[dict]:
    anomaly_flags = anomaly_flags or [False] * len(records)
    insights = []
    for cluster in clusters:
        indexes = cluster["record_indexes"]
        members = [records[index] for index in indexes]
        messages = [str(record.message or "") for record in members]
        severities = [record.severity for record in members]
        anomaly_count = sum(bool(anomaly_flags[index]) for index in indexes)
        keywords = cluster["keywords"]
        category, confidence = identify_category(messages, keywords, severities)
        severity_counts = Counter(str(value).upper() for value in severities if value)
        evidence = [
            {"type": "record_count", "value": len(members)},
            {"type": "cluster_keywords", "value": keywords},
            {"type": "severity_distribution", "value": dict(severity_counts)},
            {"type": "flagged_anomalies", "value": anomaly_count},
        ]
        top_severity = next(
            (level for level in ("CRITICAL", "FATAL", "ERROR", "ERR", "WARNING", "WARN") if severity_counts[level]),
            None,
        )
        priority = "HIGH" if top_severity in {"CRITICAL", "FATAL"} and anomaly_count else (
            "MEDIUM" if top_severity in {"CRITICAL", "FATAL", "ERROR", "ERR"} or anomaly_count else "LOW"
        )
        description = (
            f"Observed {len(members)} records in this cluster"
            + (f", including {anomaly_count} records flagged by the anomaly model." if anomaly_count else ".")
        )
        if category == "Unknown":
            explanation = (
                "Available message terms do not support a reliable category assignment; "
                "no verified root cause can be inferred."
            )
            action = "Review representative messages and add domain-specific interpretation rules if appropriate."
        else:
            explanation = (
                f"Message terms suggest the {category.lower()} category; this is a heuristic interpretation, "
                "not a verified root cause."
            )
            action = f"Inspect the representative records and correlate them with relevant {category.lower()} system telemetry."
        insights.append(
            {
                "title": f"{category} log pattern" if category != "Unknown" else "Unclassified log pattern",
                "category": category,
                "description": description,
                "evidence": evidence,
                "possible_explanation": explanation,
                "suggested_action": action,
                "priority": priority,
                "confidence": confidence,
            }
        )
    return insights
