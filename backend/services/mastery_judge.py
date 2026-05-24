from datetime import datetime


class MasteryJudge:
    def __init__(self):
        self.interaction_logs: dict[str, list[dict]] = {}

    def record_interaction(self, node_id: str, action: str, metadata: dict | None = None) -> None:
        metadata = metadata or {}
        self.interaction_logs.setdefault(node_id, []).append({
            "action": action,
            "timestamp": metadata.get("time", datetime.now().timestamp()),
            "duration": metadata.get("duration", 0),
        })

    def is_mastered(self, node_id: str, difficulty: int = 2) -> bool:
        logs = self.interaction_logs.get(node_id, [])
        has_master_click = any(item["action"] == "master_click" for item in logs)
        total_time = sum(item["duration"] for item in logs if item["action"] == "time_spent")
        required_time = {1: 30, 2: 60, 3: 120}.get(difficulty, 60)
        question_count = sum(1 for item in logs if item["action"] == "chat_question")

        return has_master_click and total_time >= required_time and question_count == 0

    def should_prompt_recheck(self, node_id: str) -> bool:
        logs = self.interaction_logs.get(node_id, [])
        last_mastered = max(
            (item["timestamp"] for item in logs if item["action"] == "master_click"),
            default=0,
        )
        if last_mastered == 0:
            return False

        days_since = (datetime.now().timestamp() - last_mastered) / 86400
        return any(abs(days_since - day) < 0.5 for day in [1, 3, 7, 30])
