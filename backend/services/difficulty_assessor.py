class DifficultyAssessor:
    WEIGHTS = {
        "concept_length": 0.15,
        "abstraction_level": 0.25,
        "prerequisite_count": 0.30,
        "depth": 0.30,
    }

    ABSTRACT_KEYWORDS = ["abstract", "recursion", "induction", "mapping", "space", "infinite", "proof"]
    CONCRETE_KEYWORDS = ["example", "step", "operation", "formula", "calculate", "definition"]

    def assess(self, concept: str, depth: int, prerequisites: list[str]) -> int:
        scores: list[float] = []

        word_count = len(concept.split())
        if word_count <= 2:
            scores.append(1 * self.WEIGHTS["concept_length"])
        elif word_count <= 4:
            scores.append(2 * self.WEIGHTS["concept_length"])
        else:
            scores.append(3 * self.WEIGHTS["concept_length"])

        lowered = concept.lower()
        abstract_score = sum(1 for word in self.ABSTRACT_KEYWORDS if word in lowered)
        concrete_score = sum(1 for word in self.CONCRETE_KEYWORDS if word in lowered)
        scores.append((3 if abstract_score > concrete_score else 1 if concrete_score > abstract_score else 2) * self.WEIGHTS["abstraction_level"])

        prerequisite_count = len(prerequisites)
        if prerequisite_count == 0:
            scores.append(1 * self.WEIGHTS["prerequisite_count"])
        elif prerequisite_count <= 2:
            scores.append(2 * self.WEIGHTS["prerequisite_count"])
        else:
            scores.append(3 * self.WEIGHTS["prerequisite_count"])

        scores.append(max(1, min(3, 4 - depth // 2)) * self.WEIGHTS["depth"])
        final_score = sum(scores)

        if final_score < 1.5:
            return 1
        if final_score < 2.5:
            return 2
        return 3
