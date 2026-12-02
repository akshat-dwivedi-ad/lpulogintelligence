from collections import Counter

import numpy as np
from scipy import sparse
from sklearn.preprocessing import StandardScaler

from app.services.feature_engineering.text import reduce_sparse_text


SEVERITY_VALUES = {"TRACE": 0.0, "DEBUG": 0.2, "INFO": 0.4, "NOTICE": 0.4, "WARNING": 0.6, "WARN": 0.6, "ERROR": 0.8, "ERR": 0.8, "CRITICAL": 1.0, "FATAL": 1.0}


def build_anomaly_features(records: list, text_matrix: sparse.csr_matrix, cluster_distances: np.ndarray):
    messages = [str(record.message or "") for record in records]
    repeated = Counter(messages)
    timestamps = [record.timestamp for record in records]
    valid_timestamps = [value for value in timestamps if value is not None]
    sources = [record.source for record in records if record.source]
    source_counts = Counter(sources)

    features = []
    names = []
    reduced = reduce_sparse_text(text_matrix, max_components=16)
    for index in range(reduced.shape[1]):
        features.append(reduced[:, index])
        names.append(f"text_component_{index + 1}")
    cluster_distances = np.asarray(cluster_distances, dtype=float)
    if np.isfinite(cluster_distances).all():
        features.append(cluster_distances)
        names.append("cluster_distance")
    features.append(np.asarray([len(message) for message in messages], dtype=float))
    names.append("message_length")
    features.append(np.asarray([repeated[message] for message in messages], dtype=float))
    names.append("repeated_message_count")

    if any(record.severity for record in records):
        features.append(
            np.asarray([SEVERITY_VALUES.get(str(record.severity).upper(), 0.0) for record in records])
        )
        names.append("severity_level")
    if valid_timestamps:
        hours = np.asarray(
            [record.timestamp.hour if record.timestamp else 0 for record in records], dtype=float
        )
        days = np.asarray(
            [record.timestamp.weekday() if record.timestamp else 0 for record in records],
            dtype=float,
        )
        features.extend([hours, days])
        names.extend(["timestamp_hour", "timestamp_day_of_week"])
    if sources:
        features.append(
            np.asarray(
                [source_counts.get(record.source, 0) if record.source else 0 for record in records],
                dtype=float,
            )
        )
        names.append("source_event_count")

    matrix = np.column_stack(features)
    matrix = StandardScaler().fit_transform(matrix)
    matrix = np.nan_to_num(matrix, nan=0.0, posinf=0.0, neginf=0.0)
    return matrix, names
