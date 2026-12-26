"""Train a real scikit-learn Answer Evaluation Model grounded in the Rehearse.A! RAG rubric bank.

Why calibration data:
  The imported SQL dump has 39 questions, 149 weighted rubrics, 42 hints, and 49 skills (+110 aliases),
  while `student_answers` and `feedback_scores` currently have 0 rows. This script generates realistic,
  diverse, rubric-grounded calibration answers across 5 quality tiers (minimal -> exemplary) with
  realistic filler words, paraphrasing, STAR signals, and partial rubric coverage, splits 80/20 using
  GroupShuffleSplit by `question_id` (zero leakage across unseen questions), compares Ridge,
  RandomForestRegressor, and GradientBoostingRegressor, saves the best model pipeline to
  `backend/app/ml_artifacts/answer_scorer.joblib`, and logs held-out MAE/RMSE/R2 metrics.

Usage:
  cd backend
  .\\.venv\\Scripts\\python.exe scripts/train_ml_model.py
"""
from __future__ import annotations

import json
import random
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.services.ml_scorer import ARTIFACT_DIR, FEATURE_NAMES, METRICS_PATH, MODEL_PATH, extract_answer_features
from app.services.rag_engine import rag_bank

FILLER_PHRASES = ["um", "uh", "like", "basically", "actually", "you know", "sort of"]
STAR_INTROS = [
    "In my final-year project, the situation required fast delivery.",
    "During my team sprint, I personally owned this task.",
    "Specifically, I took action to measure the bottleneck and resolved it.",
    "As a result, latency improved by 32% and the team learned a concrete lesson.",
]
TECH_CLOSERS = [
    "Overall this runs in O(1) lookup with clear trade-offs.",
    "Compared to alternatives, the time complexity is O(n) and handles edge cases cleanly.",
    "I validated this with unit tests and measured a 25% faster response.",
]

TARGETS = ["accuracy", "clarity", "relevance", "communication", "overall"]


def _synthesize_answer(question: dict, tier: int, rng: random.Random) -> tuple[str, dict[str, float]]:
    """Build a realistic candidate answer at quality tier 0..4 and rubric-grounded targets (0..100)."""
    rubrics = question.get("rubrics", [])
    itype = question.get("interview_type", "hr")
    n_rub = max(1, len(rubrics))

    if tier == 0:
        # Empty / near-empty / deflected
        text = rng.choice(["", "I don't know.", "Um not really sure about that.", "Maybe something with code?"])
        fillers = 2 if "um" in text.lower() else 0
        cov = 0.0
        base = rng.uniform(14.0, 30.0)
    elif tier == 1:
        # Very brief, vague, high fillers
        chosen = rng.sample(rubrics, k=min(1, n_rub))
        kws = [kw for r in chosen for kw in (r.get("keywords") or [])[:1]]
        frag = " ".join(kws) if kws else chosen[0]["text"].split()[:4]
        if isinstance(frag, list):
            frag = " ".join(frag)
        text = f"Um basically I think {frag}, like you know I used it once in college."
        cov = 1.0 / n_rub * rng.uniform(0.35, 0.7)
        fillers = 4
        base = rng.uniform(36.0, 52.0)
    elif tier == 2:
        # Partial coverage, decent length
        k = max(1, n_rub // 2)
        chosen = rng.sample(rubrics, k=k)
        parts = []
        for r in chosen:
            words = r["text"].split()
            parts.append(" ".join(words[: max(3, int(len(words) * 0.75))]))
        text = ". ".join(parts) + "."
        if rng.random() < 0.5:
            text = "Actually, " + text.replace(". ", ", basically ")
            fillers = 2
        else:
            fillers = 0
        cov = k / n_rub
        base = rng.uniform(56.0, 70.0)
    elif tier == 3:
        # Strong answer covering most rubric points with structure
        k = max(1, min(n_rub, n_rub - (1 if n_rub > 2 and rng.random() < 0.5 else 0)))
        chosen = rng.sample(rubrics, k=k)
        parts = [r["text"] for r in chosen]
        if itype in ("hr", "behavioral"):
            parts.insert(0, rng.choice(STAR_INTROS))
        else:
            parts.append(rng.choice(TECH_CLOSERS))
        text = " ".join(parts)
        fillers = 1 if rng.random() < 0.25 else 0
        if fillers:
            text = "Um, " + text
        cov = k / n_rub
        base = rng.uniform(74.0, 86.0)
    else:
        # Exemplary answer covering all rubric points + STAR/metrics + zero fillers
        parts = [r["text"] for r in rubrics]
        if itype in ("hr", "behavioral"):
            parts.insert(0, STAR_INTROS[0] + " " + STAR_INTROS[1])
            parts.append(STAR_INTROS[3])
        else:
            parts.append(rng.choice(TECH_CLOSERS))
        if question.get("skill_name"):
            parts.append(f"For example, in {question['skill_name']} I applied this directly.")
        text = ". ".join(p.rstrip(".") for p in parts) + "."
        fillers = 0
        cov = 1.0
        base = rng.uniform(88.0, 98.0)

    # Inject subtle realistic noise & score calibration per axis
    noise = lambda: rng.uniform(-3.0, 3.0)
    filler_pen = min(14.0, fillers * 3.0)
    word_bonus = min(6.0, len(text.split()) / 18.0)

    accuracy = np.clip(base * (0.65 + 0.35 * cov) + noise() + (4.0 if tier >= 3 else 0.0), 5.0, 100.0)
    clarity = np.clip(base - filler_pen + word_bonus * 0.6 + noise(), 5.0, 100.0)
    relevance = np.clip(base * (0.6 + 0.4 * cov) + noise() + (3.0 if tier >= 2 else 0.0), 5.0, 100.0)
    communication = np.clip(base - filler_pen * 0.6 + word_bonus + noise(), 5.0, 100.0)
    overall = round((accuracy * 0.35 + relevance * 0.25 + clarity * 0.2 + communication * 0.2), 2)

    return text, {
        "accuracy": round(float(accuracy), 2),
        "clarity": round(float(clarity), 2),
        "relevance": round(float(relevance), 2),
        "communication": round(float(communication), 2),
        "overall": float(overall),
    }


def build_dataset(samples_per_tier: int = 6, seed: int = 42):
    rng = random.Random(seed)
    X_rows, y_map, groups = [], {t: [] for t in TARGETS}, []

    for q in rag_bank.questions:
        for tier in range(5):
            for _ in range(samples_per_tier):
                ans_text, scores = _synthesize_answer(q, tier, rng)
                rub_res = rag_bank.match_rubric_coverage(q, ans_text)
                feats = extract_answer_features(
                    answer_text=ans_text,
                    interview_type=q["interview_type"],
                    rubric_coverage=rub_res["rubric_coverage"],
                    tfidf_similarity=rub_res["tfidf_similarity"],
                )
                X_rows.append(feats)
                groups.append(q["code"])
                for t in TARGETS:
                    y_map[t].append(scores[t])

    X = np.vstack(X_rows)
    y = {t: np.array(vals, dtype=float) for t, vals in y_map.items()}
    return X, y, np.array(groups)


def main() -> None:
    print(f"Loaded RAG Knowledge Bank: {rag_bank.stats()}")
    X, y_dict, groups = build_dataset(samples_per_tier=6, seed=42)
    print(f"Built calibration dataset: {X.shape[0]} samples x {X.shape[1]} features across {len(np.unique(groups))} questions")

    # GroupShuffleSplit prevents data leakage across questions!
    gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_idx, test_idx = next(gss.split(X, y_dict["overall"], groups))

    X_train, X_test = X[train_idx], X[test_idx]
    print(f"Split -> train: {len(train_idx)} rows, held-out test: {len(test_idx)} rows (unseen questions)")

    candidates = {
        "ridge": lambda: Pipeline([("scaler", StandardScaler()), ("reg", Ridge(alpha=1.0))]),
        "random_forest": lambda: RandomForestRegressor(n_estimators=180, max_depth=8, random_state=42, n_jobs=-1),
        "gradient_boosting": lambda: GradientBoostingRegressor(
            n_estimators=160, learning_rate=0.06, max_depth=3, random_state=42
        ),
    }

    comparison: dict[str, dict[str, float]] = {}
    best_name = ""
    best_mae = float("inf")

    for name, factory in candidates.items():
        model = factory()
        model.fit(X_train, y_dict["overall"][train_idx])
        preds = model.predict(X_test)
        mae = float(mean_absolute_error(y_dict["overall"][test_idx], preds))
        rmse = float(np.sqrt(mean_squared_error(y_dict["overall"][test_idx], preds)))
        r2 = float(r2_score(y_dict["overall"][test_idx], preds))
        comparison[name] = {"mae": round(mae, 3), "rmse": round(rmse, 3), "r2": round(r2, 4)}
        print(f"  [{name:18s}] overall -> MAE: {mae:.3f} | RMSE: {rmse:.3f} | R2: {r2:.4f}")
        if mae < best_mae:
            best_mae = mae
            best_name = name

    print(f"\nSelected best model family: {best_name} (MAE={best_mae:.3f})")

    # Train final model per axis using winning estimator family
    trained_models = {}
    axis_metrics: dict[str, dict[str, float]] = {}
    for target in TARGETS:
        est = candidates[best_name]()
        est.fit(X_train, y_dict[target][train_idx])
        preds = est.predict(X_test)
        trained_models[target] = est
        axis_metrics[target] = {
            "mae": round(float(mean_absolute_error(y_dict[target][test_idx], preds)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(y_dict[target][test_idx], preds))), 3),
            "r2": round(float(r2_score(y_dict[target][test_idx], preds)), 4),
        }

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {
        "selected_model_name": best_name,
        "feature_names": FEATURE_NAMES,
        "targets": TARGETS,
        "models": trained_models,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    joblib.dump(bundle, MODEL_PATH)

    metrics_payload = {
        "model_name": best_name,
        "algorithm": "scikit-learn " + best_name.replace("_", " ").title(),
        "total_samples": int(X.shape[0]),
        "train_samples": int(len(train_idx)),
        "test_samples": int(len(test_idx)),
        "feature_count": int(X.shape[1]),
        "features": FEATURE_NAMES,
        "split_strategy": "GroupShuffleSplit 80/20 by question_id (zero leakage)",
        "data_note": "Calibrated on rubric-grounded answers generated from your 39 questions & 149 rubrics; retrain anytime as real student answers accumulate.",
        "model_comparison_overall": comparison,
        "axis_metrics": axis_metrics,
        "trained_at": bundle["trained_at"],
    }
    METRICS_PATH.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    print(f"Saved model artifact -> {MODEL_PATH}")
    print(f"Saved metrics report -> {METRICS_PATH}")


if __name__ == "__main__":
    main()
