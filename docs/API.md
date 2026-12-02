# API reference

All successful responses use `{"data": ...}`. Errors use `{"error": {"code": "...", "message": "...", "details": [...]}}`; request validation details are included when applicable. Interactive OpenAPI documentation is available at `/docs`.

| Method | Route | Description |
|---|---|---|
| GET | `/api/health` | Application and in-memory runtime status |
| POST | `/api/datasets/upload` | Multipart field `files`, repeated for multiple `.xlsx`/`.xls` workbooks; returns dataset and per-sheet column details |
| GET | `/api/datasets` | List datasets |
| GET | `/api/datasets/{dataset_id}` | Dataset metadata |
| GET | `/api/datasets/{dataset_id}/sheets` | Sheet names, row counts, and column names |
| GET | `/api/datasets/{dataset_id}/preview` | Sheet samples, inferred types, missing percentages, and candidate mappings |
| GET | `/api/datasets/{dataset_id}/mapping-suggestions` | Suggested fields, confidence, and reasoning |
| POST | `/api/datasets/{dataset_id}/mapping` | Confirm per-sheet mappings; standardizes records in memory |
| GET | `/api/datasets/{dataset_id}/validation` | Data-quality counts based on current mappings |
| GET | `/api/datasets/{dataset_id}/records` | Search, filter, sort, and paginate in-memory records; analysis filters require `analysis_id` |
| GET | `/api/dashboard/summary` | Actual aggregate dashboard values, charts, recent activity, and quality warnings |
| POST | `/api/analysis/{dataset_id}/clustering` | Create a unique in-memory run and cluster processed records |
| POST | `/api/analysis/{dataset_id}/clustering/compare` | Run 2-10 validated configurations as separate analysis runs; report side-by-side without declaring a winner |
| GET | `/api/analysis/datasets/{dataset_id}/runs` | Retrieve current-process analysis history for a dataset |
| GET | `/api/analysis/{analysis_id}/clusters` | Cluster sizes, keywords, categories, and representative source records |
| GET | `/api/analysis/{analysis_id}/metrics` | Clustering metrics and validity explanations |
| POST | `/api/analysis/{analysis_id}/anomalies` | Run Isolation Forest and update in-memory anomaly and priority results |
| GET | `/api/analysis/{analysis_id}/anomalies` | Paginated scores/source details; `only_flagged=false` includes all records |
| GET | `/api/analysis/{analysis_id}/priority-summary` | Rule-based LOW/MEDIUM/HIGH counts and contributing evidence |
| GET | `/api/analysis/{analysis_id}/insights` | Rule/template interpretation insights |
| GET | `/api/analysis/{analysis_id}/summary` | Run status, configurations, metrics, cluster/anomaly/priority/insight totals |
| GET | `/api/reports?analysis_id={analysis_id}` | List report metadata for this backend process |
| GET | `/api/reports/{analysis_id}/pdf` | Generate and stream a PDF analysis report without saving it |
| GET | `/api/reports/{analysis_id}/excel` | Generate and stream an Excel workbook without saving it |

Mapping request:

```json
{
  "sheets": [
    {
      "sheet_name": "Events",
      "mappings": [
        {"original_column_name": "Event_Time", "standard_field": "timestamp"},
        {"original_column_name": "Description", "standard_field": "message"}
      ]
    }
  ]
}
```

Allowed canonical fields are `timestamp`, `message`, `severity`, `source`, and `user`. The required `message` field must be mapped in at least one sheet. Each original column can map only once, and a canonical field can be assigned at most once in a sheet. Omit optional fields or leave them out of the mappings array.

Common errors include 400 for no files, 413 for a file above the configured limit, 415 for unsupported extensions, 422 for invalid workbooks or mapping/data issues, and 404 for an unknown dataset. All uploaded workbooks and results are held in memory and disappear when the backend process stops or restarts.

## Clustering request

```json
{
  "algorithm": "kmeans",
  "n_clusters": 3,
  "random_state": 42,
  "n_init": 10,
  "vectorizer": {
    "ngram_range": [1, 2],
    "min_df": 1,
    "max_df": 1.0,
    "max_features": 20000
  }
}
```

`algorithm` is `kmeans` (default) or `dbscan`. K-Means validates `n_clusters` against the record count; DBSCAN accepts `eps`, `min_samples`, and `svd_components`. For large corpora TF-IDF uses safer document-frequency defaults and falls back when they would remove the vocabulary. The vectorizer options used are retained in the in-memory run.

## Anomaly request

```json
{
  "contamination": 0.05,
  "random_state": 42,
  "n_estimators": 100,
  "threshold": null
}
```

`contamination` may be `"auto"` or a number in `(0, 0.5]`. An optional numeric `threshold` is compared against the Isolation Forest score (higher means stronger anomaly evidence); otherwise the estimator's contamination-based decision is used. Numerical features and their names are saved in the run configuration. Priority thresholds can be customized with `priority_rules` on either analysis request.

Analysis run states are `processing`, `completed`, and `failed`; failed runs retain an error message. Anomaly detection has a separate `pending`/`completed` status. Cluster evaluation returns null metric values and a reason when the metric is invalid (for example one cluster or all DBSCAN noise). DBSCAN noise labels remain `-1`. Insights and categories are heuristic; confidence is a qualification, not an accuracy estimate.

## Dashboard, record search, and reports

`GET /api/dashboard/summary` accepts optional `dataset_id` and `analysis_id` filters and returns live counts, chart series, current-process datasets/runs, insights, and quality warnings. `GET /api/datasets/{dataset_id}/records` supports `q`, `source`, `severity`, `timestamp_from`, `timestamp_to`, `cluster_label`, `is_anomaly`, `priority`, `sort_by`, `sort_order`, `limit` (maximum 500), and `offset`. Cluster, anomaly, and priority filters require `analysis_id`.

PDF and Excel report endpoints generate files from the current in-memory analysis results; they do not rerun clustering or infer conclusions. Files stream directly to the client and are not written to disk. The list endpoint returns report IDs, run/dataset IDs, type, and creation time for the lifetime of the process. The Excel workbook contains `Executive Summary`, `All Processed Logs`, `Clusters`, `Anomalies`, `Insights`, and `Priority Summary` sheets.
