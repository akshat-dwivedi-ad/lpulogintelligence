from fastapi import APIRouter
router = APIRouter(tags=["health"])


@router.get("/health", summary="Check application and in-memory runtime health")
def health_check() -> dict:
    return {"data": {"status": "ok", "storage": "in_memory", "database": "not_used"}}
