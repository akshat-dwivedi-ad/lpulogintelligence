from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


PRIORITY_RULE_FIELDS = {
    "high_threshold",
    "medium_threshold",
    "repeated_event_threshold",
    "affected_source_threshold",
    "persistence_seconds",
}


def validate_priority_rules(rules: dict) -> dict:
    unknown = set(rules) - PRIORITY_RULE_FIELDS
    if unknown:
        raise ValueError(f"Unsupported priority rule(s): {', '.join(sorted(unknown))}")
    defaults = {
        "high_threshold": 5,
        "medium_threshold": 2,
        "repeated_event_threshold": 3,
        "affected_source_threshold": 3,
        "persistence_seconds": 3600,
    }
    values = {**defaults, **rules}
    for key in ("high_threshold", "medium_threshold", "repeated_event_threshold", "affected_source_threshold"):
        if isinstance(values[key], bool) or not isinstance(values[key], int) or values[key] < 1:
            raise ValueError(f"priority_rules.{key} must be a positive integer.")
    if values["high_threshold"] <= values["medium_threshold"]:
        raise ValueError("priority_rules.high_threshold must exceed medium_threshold.")
    if (
        isinstance(values["persistence_seconds"], bool)
        or not isinstance(values["persistence_seconds"], (int, float))
        or values["persistence_seconds"] < 0
    ):
        raise ValueError("priority_rules.persistence_seconds must be non-negative.")
    return rules


class ClusteringRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    algorithm: Literal["kmeans", "dbscan"] = "kmeans"
    n_clusters: int = Field(default=3, ge=1, le=500)
    eps: float = Field(default=0.8, gt=0, le=100)
    min_samples: int = Field(default=3, ge=1, le=10000)
    random_state: int = Field(default=42, ge=0, le=2147483647)
    n_init: int = Field(default=10, ge=1, le=100)
    svd_components: int = Field(default=32, ge=1, le=256)
    vectorizer: dict = Field(default_factory=dict)
    priority_rules: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_vectorizer(self):
        unknown = set(self.vectorizer) - {
            "min_df",
            "max_df",
            "max_features",
            "ngram_range",
        }
        if unknown:
            raise ValueError(f"Unsupported vectorizer option(s): {', '.join(sorted(unknown))}")
        min_df = self.vectorizer.get("min_df", 1)
        max_df = self.vectorizer.get("max_df", 1.0)
        for key, value in (("min_df", min_df), ("max_df", max_df)):
            if isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0:
                raise ValueError(f"vectorizer.{key} must be a positive number.")
        if isinstance(min_df, float) and min_df > 1:
            raise ValueError("A fractional vectorizer.min_df cannot exceed 1.")
        if isinstance(max_df, float) and max_df > 1:
            raise ValueError("A fractional vectorizer.max_df cannot exceed 1.")
        if self.vectorizer.get("max_features", 1) is not None:
            max_features = self.vectorizer.get("max_features", 1)
            if not isinstance(max_features, int) or max_features < 1:
                raise ValueError("vectorizer.max_features must be a positive integer.")
        ngram_range = self.vectorizer.get("ngram_range", [1, 2])
        if (
            not isinstance(ngram_range, (list, tuple))
            or len(ngram_range) != 2
            or not all(isinstance(value, int) and value >= 1 for value in ngram_range)
            or ngram_range[0] > ngram_range[1]
        ):
            raise ValueError("vectorizer.ngram_range must contain two increasing positive integers.")
        validate_priority_rules(self.priority_rules)
        return self


class AnomalyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contamination: Literal["auto"] | float = "auto"
    random_state: int = Field(default=42, ge=0, le=2147483647)
    n_estimators: int = Field(default=100, ge=10, le=1000)
    threshold: float | None = None
    priority_rules: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_anomaly_options(self):
        if self.contamination != "auto" and not 0 < float(self.contamination) <= 0.5:
            raise ValueError("contamination must be 'auto' or a number in (0, 0.5].")
        if self.threshold is not None and not float("-inf") < self.threshold < float("inf"):
            raise ValueError("threshold must be a finite number.")
        validate_priority_rules(self.priority_rules)
        return self


class ComparisonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    configurations: list[ClusteringRequest] = Field(min_length=2, max_length=10)
