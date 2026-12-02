from pathlib import Path

import pandas as pd

from app.core.errors import AppError


SUPPORTED_EXTENSIONS = {".xlsx", ".xls"}


def read_workbook(path: str | Path) -> dict[str, pd.DataFrame]:
    try:
        return pd.read_excel(path, sheet_name=None, engine=None)
    except Exception as exc:
        raise AppError(422, "invalid_excel", f"Could not read the Excel workbook: {exc}") from exc
