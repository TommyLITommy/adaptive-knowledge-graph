from models.schemas import ChatMessage


class ContextManager:
    def compress(self, mastered_nodes: list[str], history: list[ChatMessage]) -> str:
        parts: list[str] = []

        if mastered_nodes:
            mastered = ", ".join(mastered_nodes[:20])
            parts.append(f"Known mastered node ids: {mastered}. Avoid decomposing into these unless needed as optional review.")
        else:
            parts.append("No mastered prerequisite nodes have been recorded yet.")

        history_summary = self.summarize_history(history)
        if history_summary:
            parts.append(f"Recent dialogue: {history_summary}")

        return "\n".join(parts)

    def summarize_history(self, history: list[ChatMessage], max_length: int = 600) -> str:
        if not history:
            return ""

        recent = history[-8:]
        summary = "; ".join(f"{item.role}: {item.content[:80]}" for item in recent)
        return summary[:max_length]
