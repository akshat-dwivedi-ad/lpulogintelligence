from pathlib import Path
from io import BytesIO

import pandas as pd
from fastapi import APIRouter, File, UploadFile

from app.core.config import settings
from app.core.errors import AppError
from app.runtime import store
from app.schemas.dataset import MappingRequest
from app.services.excel.detection import inspect_columns
from app.services.excel.workbooks import SUPPORTED_EXTENSIONS
from app.services.preprocessing.standardize import standardize_sheet

router = APIRouter(prefix="/datasets", tags=["datasets"])


def _dataset_json(dataset: dict) -> dict:
    return {
        "id": dataset["id"],
        "dataset_name": dataset["dataset_name"],
        "original_filename": dataset["original_filename"],
        "file_size": dataset["file_size"],
        "total_sheets": dataset["total_sheets"],
        "total_records": dataset["total_records"],
        "status": dataset["status"],
        "created_at": dataset["created_at"],
    }


def _safe_cell(value):
    if pd.isna(value):
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if hasattr(value, "item"):
        value = value.item()
    return value if isinstance(value, (str, int, float, bool)) else str(value)


def _dataset_or_404(dataset_id: int) -> dict:
    dataset = store.datasets.get(dataset_id)
    if not dataset:
        raise AppError(404, "dataset_not_found", "Dataset was not found.")
    return dataset


@router.post("/upload", status_code=201)
async def upload_datasets(files: list[UploadFile] | None = File(default=None)) -> dict:
    if not files:
        raise AppError(400, "no_files", "At least one Excel file is required.")
    output = []
    try:
        for upload in files:
            original_name = Path((upload.filename or "").replace("\\", "/")).name
            extension = Path(original_name).suffix.lower()
            if extension not in SUPPORTED_EXTENSIONS:
                raise AppError(415, "unsupported_file_type", f"Unsupported file type for '{original_name}'. Upload .xlsx or .xls.")
            content = await upload.read()
            if not content:
                raise AppError(422, "empty_file", f"'{original_name}' is empty.")
            if len(content) > settings.max_upload_size_bytes:
                raise AppError(413, "file_too_large", f"'{original_name}' exceeds the upload size limit.")
            try:
                frames = pd.read_excel(BytesIO(content), sheet_name=None, engine=None)
            except Exception as exc:
                raise AppError(422, "invalid_excel", f"Could not read the Excel workbook: {exc}") from exc

            dataset_id = store.next_dataset_id
            store.next_dataset_id += 1
            dataset = {
                "id": dataset_id,
                "dataset_name": Path(original_name).stem[:255],
                "original_filename": original_name[:255],
                "file_size": len(content),
                "total_sheets": len(frames),
                "total_records": sum(len(frame) for frame in frames.values()),
                "status": "uploaded",
                "created_at": store.now(),
                "frames": frames,
                "columns": {},
                "records": [],
                "validation": None,
                "mappings": {},
            }
            for sheet_name, frame in frames.items():
                dataset["columns"][str(sheet_name)] = inspect_columns(frame)
            store.datasets[dataset_id] = dataset
            output.append({
                **_dataset_json(dataset),
                "sheets": [
                    {"sheet_name": name, "row_count": len(frame), "columns": inspect_columns(frame)}
                    for name, frame in frames.items()
                ],
            })
    finally:
        for upload in files or []:
            await upload.close()
    return {"data": output}


@router.get("")
def list_datasets() -> dict:
    datasets = sorted(store.datasets.values(), key=lambda item: item["created_at"], reverse=True)
    return {"data": [_dataset_json(item) for item in datasets]}


@router.get("/{dataset_id}")
def get_dataset(dataset_id: int) -> dict:
    return {"data": _dataset_json(_dataset_or_404(dataset_id))}


@router.get("/{dataset_id}/sheets")
def get_sheets(dataset_id: int) -> dict:
    dataset = _dataset_or_404(dataset_id)
    return {"data": [
        {"sheet_name": name, "row_count": len(frame), "columns": [str(column) for column in frame.columns]}
        for name, frame in dataset["frames"].items()
    ]}


@router.get("/{dataset_id}/preview")
def preview_dataset(dataset_id: int) -> dict:
    dataset = _dataset_or_404(dataset_id)
    output = []
    for sheet_name, frame in dataset["frames"].items():
        columns = inspect_columns(frame)
        output.append({
            "sheet_name": sheet_name,
            "row_count": len(frame),
            "columns": [
                {**column, "sample_values": [_safe_cell(value) for value in frame[column["original_column_name"]].dropna().head(5)]}
                for column in columns
            ],
            "sample_records": [
                {str(key): _safe_cell(value) for key, value in row.items()}
                for row in frame.head(5).to_dict(orient="records")
            ],
        })
    return {"data": output}


@router.get("/{dataset_id}/mapping-suggestions")
def mapping_suggestions(dataset_id: int) -> dict:
    dataset = _dataset_or_404(dataset_id)
    output = []
    for sheet_name, columns in dataset["columns"].items():
        for column in columns:
            output.append({
                "sheet_name": sheet_name,
                "original_column_name": column["original_column_name"],
                "detected_type": column["detected_type"],
                "suggested_standard_field": column["suggested_standard_field"],
                "confidence": column["mapping_confidence"],
                "reason": "Automatic match based on column name and sample values." if column["suggested_standard_field"] else "Ambiguous or low-confidence match; please map manually.",
            })
    return {"data": output}


def _aggregate_validation(sheets: list[dict], record_count: int | None = None) -> dict:
    keys = ("total_rows", "valid_rows", "empty_rows", "duplicate_rows", "missing_messages", "invalid_timestamps")
    totals = {key: sum(sheet[key] for sheet in sheets) for key in keys}
    optional = {field: sum(sheet["missing_optional_fields"][field] for sheet in sheets) for field in ("timestamp", "severity", "source", "user")}
    warnings = [warning for sheet in sheets for warning in sheet["mapping_warnings"]]
    return {
        **totals,
        "valid_rows": record_count if record_count is not None else totals["valid_rows"],
        "missing_optional_fields": optional,
        "mapping_warnings": warnings,
        "overall_status": "valid" if totals["valid_rows"] else "blocked",
        "sheets": sheets,
    }


@router.post("/{dataset_id}/mapping")
def confirm_mapping(dataset_id: int, payload: MappingRequest) -> dict:
    dataset = _dataset_or_404(dataset_id)
    frames = dataset["frames"]
    if len({sheet.sheet_name for sheet in payload.sheets}) != len(payload.sheets):
        raise AppError(422, "duplicate_sheet_mapping", "Each sheet may appear only once.")
    submitted = {sheet.sheet_name: sheet.mappings for sheet in payload.sheets}
    unknown = set(submitted) - set(frames)
    if unknown:
        raise AppError(422, "unknown_sheet", f"Unknown sheet(s): {', '.join(sorted(unknown))}.")

    standardized = []
    mappings = {}
    summaries = []
    seen = set()
    for sheet_name, frame in frames.items():
        mapping = {}
        for item in submitted.get(sheet_name, []):
            if item.original_column_name not in frame.columns:
                raise AppError(422, "unknown_column", f"Column '{item.original_column_name}' does not exist in sheet '{sheet_name}'.")
            if item.original_column_name in mapping:
                raise AppError(422, "duplicate_column_mapping", f"Column '{item.original_column_name}' is mapped more than once.")
            if item.standard_field in mapping.values():
                raise AppError(422, "duplicate_standard_field", f"More than one column maps to '{item.standard_field}'.")
            mapping[item.original_column_name] = item.standard_field
        mappings[sheet_name] = mapping
        result = standardize_sheet(frame, mapping, dataset["original_filename"], sheet_name, seen)
        summaries.append({"sheet_name": sheet_name, **result["summary"]})
        standardized.extend(result["records"])
    if not any("message" in mapping.values() for mapping in mappings.values()):
        raise AppError(422, "message_mapping_required", "Map a column to the required 'message' field.")
    if not standardized:
        raise AppError(422, "no_valid_records", "No usable log records were found.")

    records = []
    for record in standardized:
        record = dict(record)
        record["id"] = store.next_record_id
        record["dataset_id"] = dataset_id
        store.next_record_id += 1
        records.append(record)
    dataset["records"] = records
    dataset["mappings"] = mappings
    dataset["status"] = "validated"
    dataset["total_records"] = len(records)
    dataset["validation"] = _aggregate_validation(summaries, len(records))
    return {"data": {"dataset": _dataset_json(dataset), "validation": dataset["validation"]}}


@router.get("/{dataset_id}/validation")
def validate_dataset(dataset_id: int) -> dict:
    dataset = _dataset_or_404(dataset_id)
    if dataset["mappings"]:
        summaries = []
        seen = set()
        for sheet_name, frame in dataset["frames"].items():
            result = standardize_sheet(frame, dataset["mappings"].get(sheet_name, {}), dataset["original_filename"], sheet_name, seen)
            summaries.append({"sheet_name": sheet_name, **result["summary"]})
        response = _aggregate_validation(summaries)
        if not any("message" in mapping.values() for mapping in dataset["mappings"].values()):
            response["overall_status"] = "blocked"
            response["mapping_warnings"].insert(0, "Required field 'message' is not mapped.")
        return {"data": response}
    return {"data": {
        "total_rows": dataset["total_records"], "valid_rows": 0, "empty_rows": 0,
        "duplicate_rows": 0, "missing_messages": 0, "invalid_timestamps": 0,
        "missing_optional_fields": {"timestamp": 0, "severity": 0, "source": 0, "user": 0},
        "mapping_warnings": ["Required field 'message' is not mapped."],
        "overall_status": "blocked", "sheets": [],
    }}
