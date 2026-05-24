from collections import defaultdict


class CycleDetector:
    def __init__(self):
        self.node_titles: dict[str, str] = {}
        self.parent_by_node: dict[str, str] = {}
        self.children_by_node: dict[str, set[str]] = defaultdict(set)

    def register_node(self, node_id: str, concept: str, parent_id: str | None = None) -> None:
        self.node_titles[node_id] = self._normalize(concept)
        if parent_id:
            self.parent_by_node[node_id] = parent_id
            self.children_by_node[parent_id].add(node_id)

    def register_children(self, parent_id: str, children: list[tuple[str, str]]) -> None:
        for child_id, title in children:
            self.register_node(child_id, title, parent_id)

    def would_create_cycle(self, parent_id: str, new_concept: str) -> bool:
        normalized = self._normalize(new_concept)
        if not normalized:
            return True

        current: str | None = parent_id
        visited: set[str] = set()

        while current and current not in visited:
            visited.add(current)
            if self.node_titles.get(current) == normalized:
                return True
            current = self.parent_by_node.get(current)

        return False

    def get_ancestor_path(self, node_id: str) -> list[str]:
        path: list[str] = []
        current: str | None = node_id
        visited: set[str] = set()

        while current and current not in visited:
            visited.add(current)
            title = self.node_titles.get(current)
            if title:
                path.append(title)
            current = self.parent_by_node.get(current)

        return list(reversed(path))

    def _normalize(self, concept: str) -> str:
        return " ".join(concept.strip().lower().split())
