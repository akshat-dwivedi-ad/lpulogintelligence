# LPU Log Intelligence

Locally upload institutional Excel logs, confirm field mappings, validate and standardize records, and run repeatable clustering and anomaly analyses. Processing is database-free: workbooks, records, analysis results, and report metadata are held in memory only for the lifetime of the backend process. Reports are streamed to the browser and are not saved to disk.

Sample workbooks and test fixtures contain synthetic data only. No external AI service is required.

## Requirements

- Python 3.10+
- Node.js 20.19+ (or 22.12+)

## Start the backend (PowerShell)

From the project root:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r backend\requirements.txt
Set-Location backend
uvicorn app.main:app --reload
```

API: <http://localhost:8000/api/health>
Interactive Swagger docs: <http://localhost:8000/docs>

The health endpoint reports `storage: in_memory`. Restarting or stopping the backend clears all uploaded workbooks, mappings, standardized records, analysis runs, and report metadata. Uploads and generated reports are not persisted to disk.

## Start the frontend

In a second terminal at the project root:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open the Vite URL (normally <http://localhost:5173>). The browser client defaults to `http://localhost:8000/api`; set `VITE_API_BASE_URL` in the frontend environment when the API uses another address. Backend CORS defaults permit local Vite URLs.

## Tests and synthetic examples

```powershell
Set-Location backend
py -m pytest -q
py generate_sample_data.py
```

The test suite uses synthetic in-memory workbooks and does not require a database. Three generated workbooks are supplied in `sample_data/` and can be recreated with the script.

## Implemented behavior and limits

- Multiple `.xlsx` and `.xls` file uploads, upload size limits, multi-sheet inspection, and duplicate original filenames are supported.
- Detection combines normalized aliases, string similarity, basic inferred type, sample-value checks, timestamp parsing, and missing-value rates. Low-confidence or closely competing guesses remain unmapped.
- Confirmed mappings are one-to-one per sheet. `message` must be mapped and yield at least one usable record. Other columns remain preserved in each record's `original_data`.
- Completely blank rows and duplicate records are omitted from processed records and counted. Invalid timestamps remain null and are counted. Severity aliases are normalized where recognized. Source file, sheet, and Excel row (header at row 1) are retained.
- Every clustering request creates a new in-memory analysis run. Use the anomaly endpoint to execute Isolation Forest after clustering. Clustering scores are unsupervised metrics, not measured model accuracy.
- The React dashboard uses live in-memory aggregates and includes dataset upload, sheet preview and mapping, validation, analysis configuration/results, cluster and anomaly exploration, paginated log search, and report downloads.
- PDF and Excel reports are generated from the current in-memory run and streamed directly to the browser. Excel reports include Executive Summary, All Processed Logs, Clusters, Anomalies, Insights, and Priority Summary worksheets.
- K-Means and DBSCAN cluster IDs are arbitrary. DBSCAN labels `-1` denote noise. Silhouette and Davies-Bouldin metrics are omitted with an explanatory status when mathematically invalid. The comparison route reports configurations side by side and does not designate a winner from a single metric.
- Anomaly scores are oriented so larger scores indicate stronger model evidence. A flag is not a diagnosis of attack or failure. Operational priority uses separate deterministic rules. Interpretation categories and confidence are heuristic; possible explanations are qualified and do not claim verified root causes.
- Authentication and a production deployment pipeline are not part of this local-first version.
- Configure `MAX_UPLOAD_SIZE_MB`, CORS origins, and log level in `.env` or the process environment. Never commit `.env`.

See [docs/API.md](docs/API.md) for routes and payload shapes.
