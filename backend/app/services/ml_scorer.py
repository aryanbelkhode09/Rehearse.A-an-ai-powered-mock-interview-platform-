from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.services.rag_engine import rag_bank

ARTIFACT_DIR = Path(__file__).resolve().parent.parent / "ml_artifacts"
MODEL_PATH = ARTIFACT_DIR / "answer_scorer.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"

FILLER_LIST = [
    "um", "uh", "er", "like", "basically", "actually", "literally",
    "you know", "sort of", "kind of", "i mean", "honestly",
]
STAR_SIGNALS = [
    "situation", "task", "action", "result", "outcome", "impact", "learned",
    "because", "resolved", "improved", "reduced", "increased", "built", "led",
    "decided", "trade-off", "example", "specifically", "collaborated", "measured",
]

FEATURE_NAMES = [
    "rubric_coverage",
    "tfidf_similarity",
    "word_count",
    "sentence_count",
    "avg_sentence_len",
    "filler_count",
    "filler_ratio",
    "star_signals",
    "quant_metrics",
    "skill_hits",
    "is_technical",
    "is_hr",
    "is_behavioral",
]


def extract_answer_features(
    answer_text: str,
    interview_type: str,
    rubric_coverage: float,
    tfidf_similarity: float,
) -> np.ndarray:
    text = (answer_text or "").strip()
    lower = text.lower()
    words = re.findall(r"\b\w+\b", text)
    word_count = len(words)
    sentences = [s for s in re.split(r"[.!?]+", text) if s.strip()]
    sentence_count = max(1, len(sentences)) if text else 0
    avg_sentence_len = (word_count / sentence_count) if sentence_count else 0.0

    filler_count = sum(
        len(re.findall(rf"(?<![a-z0-9]){re.escape(f)}(?![a-z0-9])", lower))
        for f in FILLER_LIST
    )
    filler_ratio = (filler_count / max(1, word_count)) if word_count else 0.0

    star_signals = sum(1 for sig in STAR_SIGNALS if sig in lower)
    quant_metrics = len(re.findall(r"\b\d+(?:\.\d+)?%?\b|o\(1\)|o\(n\)|o\(n\s*log\s*n\)", lower))
    skill_hits = len(rag_bank.extract_canonical_skills(text))

    itype = (interview_type or "hr").lower()
    return np.array(
        [
            float(rubric_coverage),
            float(tfidf_similarity),
            float(min(300, word_count)),
            float(min(20, sentence_count)),
            float(min(60.0, avg_sentence_len)),
            float(min(25, filler_count)),
            float(min(0.5, filler_ratio)),
            float(min(12, star_signals)),
            float(min(10, quant_metrics)),
            float(min(12, skill_hits)),
            1.0 if itype == "technical" else 0.0,
            1.0 if itype == "hr" else 0.0,
            1.0 if itype == "behavioral" else 0.0,
        ],
        dtype=float,
    )


class MLAnswerScorer:
    """Serves the trained scikit-learn answer quality model (0-100 scale per axis)."""

    def __init__(self) -> None:
        self._bundle: dict[str, Any] | None = None
        self._metrics: dict[str, Any] | None = None
        self.reload()

    def reload(self) -> None:
        self._bundle = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None
        self._metrics = (
            json.loads(METRICS_PATH.read_text(encoding="utf-8"))
            if METRICS_PATH.exists()
            else None
        )

    @property
    def is_ready(self) -> bool:
        return self._bundle is not None

    def get_metadata(self) -> dict[str, Any]:
        if not self._metrics:
            return {"trained": False, "message": "Run backend/scripts/train_ml_model.py to train."}
        return {"trained": True, **self._metrics}

    def predict(
        self,
        question: dict[str, Any] | str,
        answer_text: str,
        interview_type: str | None = None,
    ) -> dict[str, Any]:
        rubric_res = rag_bank.match_rubric_coverage(question, answer_text)
        q_obj = question if isinstance(question, dict) else rag_bank.get_question(question)
        itype = interview_type or (q_obj.get("interview_type") if q_obj else "hr")

        feats = extract_answer_features(
            answer_text=answer_text,
            interview_type=itype,
            rubric_coverage=rubric_res["rubric_coverage"],
            tfidf_similarity=rubric_res["tfidf_similarity"],
        ).reshape(1, -1)

        if self._bundle is None:
            # Safe deterministic fallback if artifact not yet trained
            base = 42.0 + rubric_res["rubric_coverage"] * 48.0
            scores = {
                "accuracy": round(min(98.0, max(10.0, base)), 1),
                "clarity": round(min(98.0, max(10.0, base - 2.0)), 1),
                "relevance": round(min(98.0, max(10.0, base + 2.0)), 1),
                "communication": round(min(98.0, max(10.0, base)), 1),
                "overall": round(min(98.0, max(10.0, base)), 1),
            }
            engine = "rubric-fallback"
        else:
            models = self._bundle["models"]
            scores = {}
            for target, model in models.items():
                pred = float(model.predict(feats)[0])
                scores[target] = round(min(100.0, max(0.0, pred)), 1)
            engine = f"sklearn:{self._bundle.get('selected_model_name', 'gbr')}"

        return {
            "engine": engine,
            "scores": scores,
            "rubric_coverage_pct": round(rubric_res["rubric_coverage"] * 100.0, 1),
            "tfidf_similarity": rubric_res["tfidf_similarity"],
            "covered_points": rubric_res["covered_points"],
            "missed_points": rubric_res["missed_points"],
            "question_code": rubric_res["question_code"],
            "question_text": rubric_res.get("question_text"),
        }


ml_scorer = MLAnswerScorer()
