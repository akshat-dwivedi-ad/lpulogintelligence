from datetime import datetime, timezone


class RuntimeStore:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.datasets: dict[int, dict] = {}
        self.runs: dict[int, dict] = {}
        self.reports: list[dict] = []
        self.next_dataset_id = 1
        self.next_record_id = 1
        self.next_run_id = 1
        self.next_report_id = 1

    @staticmethod
    def now() -> str:
        return datetime.now(timezone.utc).replace(tzinfo=None).isoformat()


store = RuntimeStore()
