from pydantic import BaseModel, Field


class MappingItem(BaseModel):
    original_column_name: str
    standard_field: str = Field(pattern="^(timestamp|message|severity|source|user)$")


class SheetMapping(BaseModel):
    sheet_name: str
    mappings: list[MappingItem]


class MappingRequest(BaseModel):
    sheets: list[SheetMapping]
