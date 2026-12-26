from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import numpy as np

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge_bank.json"

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of",
    "with", "by", "as", "is", "are", "was", "were", "be", "been", "this", "that",
    "it", "its", "from", "can", "will", "would", "should", "could", "have", "has",
    "had", "your", "you", "they", "their", "them", "when", "what", "how", "why",
    "which", "who", "more", "than", "into", "about", "while", "also", "such",
}


class RagKnowledgeBank:
    """Fast local RAG retriever & canonical skill extractor powered by knowledge_bank.json + TF-IDF."""

    def __init__(self, data_path: Path = DATA_PATH) -> None:
        self.data_path = data_path
        self.skills: list[dict[str, Any]] = []
        self.skill_by_id: dict[int, dict[str, Any]] = {}
        self.alias_to_canonical: dict[str, str] = {}
        self.questions: list[dict[str, Any]] = []
        self.question_by_code: dict[str, dict[str, Any]] = {}
        self.coding_problems: list[dict[str, Any]] = []
        self._vectorizer: Any = None
        self._q_matrix: Any = None
        self._load()

    def _load(self) -> None:
        if not self.data_path.exists():
            return
        raw = json.loads(self.data_path.read_text(encoding="utf-8"))
        self.skills = list(raw.get("skills", []))
        self.skill_by_id = {int(s["id"]): s for s in self.skills}
        for s in self.skills:
            self.alias_to_canonical[s["name"].lower()] = s["name"]
        for a in raw.get("skill_aliases", []):
            canonical = self.skill_by_id.get(int(a["skill_id"]), {}).get("name")
            if canonical:
                self.alias_to_canonical[str(a["alias"]).strip().lower()] = canonical

        self.questions = list(raw.get("questions", []))
        for q in self.questions:
            s_id = q.get("skill_id")
            q["skill_name"] = self.skill_by_id.get(int(s_id), {}).get("name") if s_id else None
            self.question_by_code[q["code"]] = q

        self.coding_problems = list(raw.get("coding_problems", []))
        self._build_tfidf_index()

    def _build_tfidf_index(self) -> None:
        if not self.questions:
            return
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer

            corpus = []
            for q in self.questions:
                rubric_text = " ".join(r.get("text", "") for r in q.get("rubrics", []))
                skill_text = q.get("skill_name") or ""
                corpus.append(
                    f"{q.get('question_text', '')} {q.get('category', '')} {skill_text} {rubric_text}"
                )
            self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", min_df=1)
            self._q_matrix = self._vectorizer.fit_transform(corpus)
        except Exception:
            self._vectorizer = None
            self._q_matrix = None

    def stats(self) -> dict[str, Any]:
        return {
            "skills": len(self.skills),
            "aliases": max(0, len(self.alias_to_canonical) - len(self.skills)),
            "questions": len(self.questions),
            "rubric_points": sum(len(q.get("rubrics", [])) for q in self.questions),
            "hints": sum(len(q.get("hints", [])) for q in self.questions),
            "coding_problems": len(self.coding_problems),
            "tfidf_indexed": self._q_matrix is not None,
        }

    def extract_canonical_skills(self, text: str) -> list[str]:
        """Extract canonical skills using all 49 skills + 110 aliases (e.g. 'js' -> 'JavaScript')."""
        lower = (text or "").lower()
        found: list[str] = []
        seen: set[str] = set()
        # Sort longest first so multi-word aliases match accurately
        for term in sorted(self.alias_to_canonical.keys(), key=len, reverse=True):
            if term in seen:
                continue
            pattern = r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"
            if re.search(pattern, lower):
                canonical = self.alias_to_canonical[term]
                if canonical.lower() not in seen:
                    seen.add(canonical.lower())
                    found.append(canonical)
        return found

    def _map_round_type(self, round_type: str | None) -> str | None:
        if not round_type:
            return None
        rt = round_type.strip().lower()
        if rt in {"technical", "hr", "behavioral"}:
            return rt
        if rt == "managerial":
            return "behavioral"
        return None

    def retrieve_questions(
        self,
        query: str,
        round_type: str | None = None,
        difficulty: str | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        if not self.questions:
            return []

        mapped_type = self._map_round_type(round_type)
        scores = np.zeros(len(self.questions), dtype=float)
        if query.strip() and self._vectorizer is not None and self._q_matrix is not None:
            q_vec = self._vectorizer.transform([query])
            scores = (self._q_matrix @ q_vec.T).toarray().ravel()
        else:
            q_tokens = set(re.findall(r"[a-z0-9+#]+", query.lower())) - STOPWORDS
            for i, q in enumerate(self.questions):
                doc_tokens = set(re.findall(r"[a-z0-9+#]+", q["question_text"].lower())) - STOPWORDS
                overlap = len(q_tokens & doc_tokens)
                scores[i] = overlap / max(1, len(q_tokens)) if q_tokens else 0.1

        # Skill boost if query contains canonical skill aliases
        query_skills = {s.lower() for s in self.extract_canonical_skills(query)}
        ranked: list[tuple[float, dict[str, Any]]] = []
        for idx, q in enumerate(self.questions):
            if mapped_type and q["interview_type"] != mapped_type:
                continue
            if difficulty and q["difficulty"] != difficulty:
                continue
            score = float(scores[idx])
            if q.get("skill_name") and q["skill_name"].lower() in query_skills:
                score += 0.35
            ranked.append((score, q))

        ranked.sort(key=lambda pair: pair[0], reverse=True)
        return [
            {**q, "similarity": round(min(1.0, max(0.0, s)), 4)}
            for s, q in ranked[:top_k]
        ]

    def get_question(self, code_or_text: str) -> dict[str, Any] | None:
        if not code_or_text:
            return None
        key = code_or_text.strip()
        if key in self.question_by_code:
            return self.question_by_code[key]
        matches = self.retrieve_questions(key, top_k=1)
        return matches[0] if matches else None

    def match_rubric_coverage(
        self,
        question: dict[str, Any] | str,
        answer_text: str,
    ) -> dict[str, Any]:
        """Score how well a candidate's answer covers the weighted rubric points."""
        q_obj = question if isinstance(question, dict) else self.get_question(question)
        if not q_obj:
            return {
                "question_code": None,
                "rubric_coverage": 0.0,
                "tfidf_similarity": 0.0,
                "covered_points": [],
                "missed_points": [],
            }

        rubrics = q_obj.get("rubrics", [])
        if not rubrics:
            return {
                "question_code": q_obj.get("code"),
                "rubric_coverage": 0.5,
                "tfidf_similarity": 0.3,
                "covered_points": [],
                "missed_points": [],
            }

        ans_lower = (answer_text or "").lower()
        ans_tokens = set(re.findall(r"[a-z0-9+#/-]+", ans_lower)) - STOPWORDS

        covered: list[str] = []
        missed: list[str] = []
        total_weight = 0.0
        matched_weight = 0.0

        for rub in rubrics:
            w = float(rub.get("weight", 1.0))
            total_weight += w
            text = str(rub.get("text", ""))
            kws = [str(k).lower() for k in (rub.get("keywords") or [])]

            hit = False
            if kws:
                if any(kw in ans_lower for kw in kws):
                    hit = True
            if not hit:
                rub_tokens = set(re.findall(r"[a-z0-9+#/-]+", text.lower())) - STOPWORDS
                if rub_tokens:
                    overlap = len(ans_tokens & rub_tokens) / len(rub_tokens)
                    if overlap >= 0.34:
                        hit = True

            if hit:
                covered.append(text)
                matched_weight += w
            else:
                missed.append(text)

        rubric_cov = (matched_weight / total_weight) if total_weight > 0 else 0.0

        # TF-IDF semantic similarity to the combined rubric text
        tfidf_sim = 0.0
        if self._vectorizer is not None and ans_lower.strip():
            combined_rubric = " ".join(r.get("text", "") for r in rubrics)
            vecs = self._vectorizer.transform([combined_rubric, ans_lower])
            tfidf_sim = float((vecs[0] @ vecs[1].T).toarray()[0][0])

        return {
            "question_code": q_obj.get("code"),
            "question_text": q_obj.get("question_text"),
            "rubric_coverage": round(min(1.0, max(0.0, rubric_cov)), 4),
            "tfidf_similarity": round(min(1.0, max(0.0, tfidf_sim)), 4),
            "covered_points": covered,
            "missed_points": missed,
        }

    def list_questions(
        self,
        interview_type: str | None = None,
        difficulty: str | None = None,
        search: str | None = None,
    ) -> list[dict[str, Any]]:
        if search and search.strip():
            return self.retrieve_questions(search, round_type=interview_type, difficulty=difficulty, top_k=25)
        items = self.questions
        if interview_type and interview_type in {"technical", "hr", "behavioral"}:
            items = [q for q in items if q["interview_type"] == interview_type]
        if difficulty and difficulty in {"beginner", "intermediate", "advanced"}:
            items = [q for q in items if q["difficulty"] == difficulty]
        return items

    def get_hints(self, code: str) -> list[dict[str, Any]]:
        q = self.question_by_code.get(code)
        if not q:
            return []
        return [
            {"level": idx, "hint_text": text}
            for idx, text in enumerate(q.get("hints", []), start=1)
        ]

    def retrieve_coach_context(self, query: str, top_k: int = 2) -> str:
        hits = self.retrieve_questions(query, top_k=top_k)
        if not hits:
            return ""
        lines: list[str] = []
        for q in hits:
            rub_pts = "; ".join(r["text"] for r in q.get("rubrics", [])[:3])
            lines.append(
                f"- [{q['code']} | {q['interview_type']}/{q['difficulty']}] {q['question_text']} (Key rubric points: {rub_pts})"
            )
        return "\n".join(lines)


rag_bank = RagKnowledgeBank()
