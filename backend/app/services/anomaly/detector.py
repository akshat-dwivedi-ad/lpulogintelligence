import numpy as np
from sklearn.ensemble import IsolationForest


def detect_anomalies(features: np.ndarray, configuration: dict) -> dict:
    if features.ndim != 2 or features.shape[0] == 0:
        raise ValueError("Anomaly detection requires a non-empty 2D numerical feature matrix.")
    contamination = configuration.get("contamination", "auto")
    if contamination != "auto" and not 0 < float(contamination) <= 0.5:
        raise ValueError("contamination must be 'auto' or a number in (0, 0.5].")
    model = IsolationForest(
        contamination=contamination,
        random_state=int(configuration.get("random_state", 42)),
        n_estimators=int(configuration.get("n_estimators", 100)),
    )
    model.fit(features)
    scores = -model.score_samples(features)
    threshold = configuration.get("threshold")
    if threshold is None:
        labels = model.predict(features)
        is_anomaly = labels == -1
        threshold = float(-model.offset_)
    else:
        threshold = float(threshold)
        is_anomaly = scores >= threshold
    return {
        "scores": np.asarray(scores, dtype=float),
        "is_anomaly": np.asarray(is_anomaly, dtype=bool),
        "threshold": threshold,
        "configuration": {
            "contamination": contamination,
            "random_state": int(configuration.get("random_state", 42)),
            "n_estimators": int(configuration.get("n_estimators", 100)),
            "threshold": configuration.get("threshold"),
        },
    }
