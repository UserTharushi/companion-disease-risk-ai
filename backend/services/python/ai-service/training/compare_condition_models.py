"""Algorithm comparison for Model A (condition classifier).

MOTIVATION
    Model A was built with one algorithm (TF-IDF + LogisticRegression) and no
    recorded comparison. This script answers two questions with evidence:
        1. Is logistic regression a sound choice against other standard
           text classifiers?
        2. Does combining several models (a soft-voting ensemble) help enough
           to justify it?

WHAT THIS DOES (and does NOT do)
    READ-ONLY. It does NOT retrain or overwrite app/models/condition_model.joblib.
    It builds exactly the same training data as train_condition_model.py
    (real HF rows + template rows + synthetic chronic rows) and cross-validates
    every candidate on identical folds.

WHY TWO SCORES
    ~60% of the rows are generated (templates / chronic synth). Generated rows
    are easy for any model, so scores over ALL test rows are inflated. Each
    fold is therefore also scored on the REAL (HF dataset) test rows only —
    that is the number to judge the models by.

DECISION RULE (fixed before running, so the result can't be tuned to taste)
    Rank by mean macro-F1 on real rows. Logistic regression is kept unless the
    best candidate beats it by more than MARGIN (0.02) — the app's explanations
    come from LR coefficients (app/services/predictor.py), so a marginal gain
    does not justify losing them.

USAGE (ai-service dir; needs scikit-learn, pandas, pydantic — the ai-service image has them)
    python training/compare_condition_models.py
    # from the repo root, with Docker:
    docker compose run --rm --no-deps -v "$(pwd)":/repo \
        -w /repo/backend/services/python/ai-service ai-service \
        python training/compare_condition_models.py

OUTPUT
    docs/ml/condition_model_comparison.json   full per-fold results
    docs/ml/condition_model_comparison.md     table for the report
"""
from __future__ import annotations

import json
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import ttest_rel
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier, VotingClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import RepeatedStratifiedKFold
from sklearn.naive_bayes import ComplementNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

SERVICE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SERVICE_DIR))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from chronic_synth import generate_chronic_rows  # noqa: E402
from train_condition_model import (  # noqa: E402
    DOCS_ML_DIR,
    RANDOM_SEED,
    RAW_CSV,
    build_augmented_rows,
)

N_SPLITS = 5
N_REPEATS = 2  # 5-fold x 2 = 10 paired scores per model
MARGIN = 0.02
BASELINE = "logreg"


def load_data() -> pd.DataFrame:
    """Same rows as train_condition_model.main(), tagged with where each came from."""
    df = pd.read_csv(RAW_CSV)
    text_col = "text" if "text" in df.columns else df.columns[0]
    label_col = "condition" if "condition" in df.columns else df.columns[1]
    real = df[[text_col, label_col]].dropna().rename(columns={text_col: "text", label_col: "condition"})
    real["source"] = "real"
    aug = build_augmented_rows(500)
    aug["source"] = "template"
    chronic = pd.DataFrame(generate_chronic_rows(per_disease=450, seed=RANDOM_SEED))[["text", "condition"]]
    chronic["source"] = "chronic_synth"
    return pd.concat([real, aug, chronic], ignore_index=True)


def tfidf() -> TfidfVectorizer:
    # Identical to production so only the classifier differs.
    return TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_features=20000, lowercase=True)


def candidates() -> dict[str, tuple[str, Pipeline]]:
    lr = LogisticRegression(max_iter=1000, class_weight="balanced", random_state=RANDOM_SEED)
    svm = LinearSVC(class_weight="balanced", random_state=RANDOM_SEED)
    rf = RandomForestClassifier(n_estimators=300, class_weight="balanced", n_jobs=-1, random_state=RANDOM_SEED)
    # Soft voting needs probabilities; LinearSVC has none, so it is calibrated.
    ensemble = VotingClassifier(
        estimators=[
            ("lr", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=RANDOM_SEED)),
            ("svm", CalibratedClassifierCV(LinearSVC(class_weight="balanced", random_state=RANDOM_SEED), cv=3)),
            ("rf", RandomForestClassifier(n_estimators=300, class_weight="balanced", n_jobs=-1, random_state=RANDOM_SEED)),
        ],
        voting="soft",
    )
    return {
        "logreg": ("Logistic regression (current)", Pipeline([("tfidf", tfidf()), ("clf", lr)])),
        "linear_svm": ("Linear SVM", Pipeline([("tfidf", tfidf()), ("clf", svm)])),
        "complement_nb": ("Complement Naive Bayes", Pipeline([("tfidf", tfidf()), ("clf", ComplementNB())])),
        "random_forest": ("Random forest (300 trees)", Pipeline([("tfidf", tfidf()), ("clf", rf)])),
        "voting_ensemble": ("Soft-voting ensemble (LR + SVM + RF)", Pipeline([("tfidf", tfidf()), ("clf", ensemble)])),
    }


def score(y_true: pd.Series, y_pred: np.ndarray) -> dict[str, float]:
    # Macro-F1 over the classes actually present in this subset, so the real-only
    # score is not dragged down by chronic classes that have no real rows.
    labels = sorted(set(y_true))
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, labels=labels, average="macro", zero_division=0)),
    }


def main() -> int:
    if not RAW_CSV.exists():
        print(f"Dataset missing: {RAW_CSV}\nRun: python training/download_datasets.py")
        return 1
    warnings.filterwarnings("ignore", category=UserWarning)

    data = load_data()
    counts = data["source"].value_counts().to_dict()
    print(f"Rows: {len(data)} ({counts}); classes: {data['condition'].nunique()}")

    # Stratify on class AND source so every fold has real rows of each real class.
    strata = data["condition"] + "|" + data["source"]
    cv = RepeatedStratifiedKFold(n_splits=N_SPLITS, n_repeats=N_REPEATS, random_state=RANDOM_SEED)
    folds = list(cv.split(data["text"], strata))

    results: dict[str, dict] = {}
    for key, (label, pipe) in candidates().items():
        per_fold = []
        started = time.perf_counter()
        for train_idx, test_idx in folds:
            train, test = data.iloc[train_idx], data.iloc[test_idx]
            pipe.fit(train["text"], train["condition"])
            pred = pipe.predict(test["text"])
            real_mask = (test["source"] == "real").to_numpy()
            per_fold.append({
                "all": score(test["condition"], pred),
                "real": score(test["condition"][real_mask], pred[real_mask]),
            })
        elapsed = time.perf_counter() - started
        real_f1 = [f["real"]["macro_f1"] for f in per_fold]
        results[key] = {
            "label": label,
            "folds": per_fold,
            "real_macro_f1_mean": float(np.mean(real_f1)),
            "real_macro_f1_std": float(np.std(real_f1)),
            "real_accuracy_mean": float(np.mean([f["real"]["accuracy"] for f in per_fold])),
            "all_macro_f1_mean": float(np.mean([f["all"]["macro_f1"] for f in per_fold])),
            "all_accuracy_mean": float(np.mean([f["all"]["accuracy"] for f in per_fold])),
            "seconds_per_fold": elapsed / len(folds),
        }
        print(f"  {label:40s} real macro-F1 {np.mean(real_f1):.4f} ± {np.std(real_f1):.4f}  ({elapsed / len(folds):.1f}s/fold)")

    # Paired t-test against the baseline on the same folds.
    base = [f["real"]["macro_f1"] for f in results[BASELINE]["folds"]]
    for key, r in results.items():
        if key == BASELINE:
            r["delta_vs_logreg"], r["p_value_vs_logreg"] = 0.0, None
            continue
        other = [f["real"]["macro_f1"] for f in r["folds"]]
        r["delta_vs_logreg"] = float(np.mean(other) - np.mean(base))
        r["p_value_vs_logreg"] = float(ttest_rel(other, base).pvalue)

    ranked = sorted(results, key=lambda k: results[k]["real_macro_f1_mean"], reverse=True)
    best = ranked[0]
    gain = results[best]["delta_vs_logreg"]
    if best == BASELINE:
        verdict = "Keep logistic regression: it has the best real-data macro-F1 of all candidates."
    elif gain <= MARGIN:
        verdict = (f"Keep logistic regression: the best alternative ({results[best]['label']}) is only "
                   f"{gain:+.4f} macro-F1 better, within the {MARGIN} margin, and LR keeps the "
                   f"coefficient-based explanations.")
    else:
        verdict = (f"Consider switching to {results[best]['label']}: {gain:+.4f} macro-F1 over logistic "
                   f"regression (p={results[best]['p_value_vs_logreg']:.3g}). Explanations would need "
                   f"reworking, since they are built from LR coefficients.")

    summary = {
        "protocol": f"{N_SPLITS}-fold stratified CV x {N_REPEATS} repeats, identical folds for all models; "
                    "TF-IDF(1-2 grams, min_df=2, 20k features) fitted inside each fold",
        "rows": counts,
        "primary_metric": "macro-F1 on real (HF dataset) test rows",
        "margin": MARGIN,
        "ranking": ranked,
        "verdict": verdict,
        "results": results,
    }

    DOCS_ML_DIR.mkdir(parents=True, exist_ok=True)
    with open(DOCS_ML_DIR / "condition_model_comparison.json", "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2)

    lines = [
        "# Model A — algorithm comparison",
        "",
        f"Protocol: {summary['protocol']}. Rows: {counts}.",
        "Primary metric: macro-F1 on **real** test rows (generated rows inflate scores).",
        "",
        "| Rank | Model | Real macro-F1 (mean ± sd) | Real accuracy | All-rows macro-F1 | Δ vs LR | p (paired t) | s/fold |",
        "|---:|---|---:|---:|---:|---:|---:|---:|",
    ]
    for i, key in enumerate(ranked, 1):
        r = results[key]
        p = "—" if r["p_value_vs_logreg"] is None else f"{r['p_value_vs_logreg']:.3g}"
        lines.append(
            f"| {i} | {r['label']} | {r['real_macro_f1_mean']:.4f} ± {r['real_macro_f1_std']:.4f} | "
            f"{r['real_accuracy_mean']:.4f} | {r['all_macro_f1_mean']:.4f} | {r['delta_vs_logreg']:+.4f} | "
            f"{p} | {r['seconds_per_fold']:.1f} |"
        )
    lines += ["", f"**Verdict:** {verdict}", ""]
    (DOCS_ML_DIR / "condition_model_comparison.md").write_text("\n".join(lines), encoding="utf-8")

    print("\n" + "\n".join(lines))
    print(f"Saved -> {DOCS_ML_DIR / 'condition_model_comparison.json'} and .md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
