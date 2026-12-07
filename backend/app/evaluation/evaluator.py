import hashlib
import re
from collections import defaultdict
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.classifiers import classify_code_changes
from app.models.db_models import DatasetPair, EvaluationResult

LABELS = ["PURE_FORMATTING", "COMMENT_ONLY", "LOGIC_CHANGE"]


def _ws_norm_hash(language: str, orig: str, mod: str) -> str:
    """Whitespace-stripped signature to detect near-duplicate leakage across splits."""
    o = re.sub(r"\s+", "", orig)
    m = re.sub(r"\s+", "", mod)
    return hashlib.sha256(f"{language}|{o}|{m}".encode("utf-8")).hexdigest()


def check_split_leakage(db: Session) -> Dict[str, Any]:
    """Check if identical or whitespace-near-identical pairs appear in both development and test splits."""
    dev_pairs = db.query(DatasetPair).filter(DatasetPair.split == "development").all()
    test_pairs = db.query(DatasetPair).filter(DatasetPair.split == "test").all()

    dev_sigs = {_ws_norm_hash(p.language, p.original_code, p.modified_code): p.dataset_code for p in dev_pairs}
    overlaps: List[Dict[str, str]] = []
    for tp in test_pairs:
        sig = _ws_norm_hash(tp.language, tp.original_code, tp.modified_code)
        if sig in dev_sigs:
            overlaps.append({"test_code": tp.dataset_code, "dev_code": dev_sigs[sig], "language": tp.language})

    return {
        "development_count": len(dev_pairs),
        "test_count": len(test_pairs),
        "overlap_count": len(overlaps),
        "has_leakage": len(overlaps) > 0,
        "overlapping_pairs": overlaps[:20],
    }


def _compute_metrics(y_true: List[str], y_pred: List[str]) -> Dict[str, Any]:
    total = len(y_true)
    if total == 0:
        return {
            "accuracy": 0.0,
            "macro_precision": 0.0,
            "macro_recall": 0.0,
            "macro_f1": 0.0,
            "per_class": {},
            "confusion_matrix": {"labels": LABELS, "matrix": [[0, 0, 0], [0, 0, 0], [0, 0, 0]], "parse_errors": 0},
        }

    correct = sum(1 for t, p in zip(y_true, y_pred) if t == p)
    accuracy = round((correct / total) * 100.0, 2)

    all_pred_cols = LABELS + (["PARSE_ERROR"] if any(p == "PARSE_ERROR" for p in y_pred) else [])
    cm = [[0 for _ in all_pred_cols] for _ in LABELS]
    label_to_idx = {lbl: idx for idx, lbl in enumerate(LABELS)}
    col_to_idx = {lbl: idx for idx, lbl in enumerate(all_pred_cols)}

    for t, p in zip(y_true, y_pred):
        if t in label_to_idx and p in col_to_idx:
            cm[label_to_idx[t]][col_to_idx[p]] += 1

    per_class: Dict[str, Any] = {}
    precisions: List[float] = []
    recalls: List[float] = []
    f1s: List[float] = []

    for lbl in LABELS:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == lbl and p == lbl)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != lbl and p == lbl)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == lbl and p != lbl)
        support = sum(1 for t in y_true if t == lbl)

        prec = (tp / (tp + fp)) if (tp + fp) > 0 else 0.0
        rec = (tp / (tp + fn)) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0

        per_class[lbl] = {
            "precision": round(prec * 100.0, 2),
            "recall": round(rec * 100.0, 2),
            "f1_score": round(f1 * 100.0, 2),
            "support": support,
        }
        if support > 0:
            precisions.append(prec)
            recalls.append(rec)
            f1s.append(f1)

    macro_p = round((sum(precisions) / len(precisions) * 100.0) if precisions else 0.0, 2)
    macro_r = round((sum(recalls) / len(recalls) * 100.0) if recalls else 0.0, 2)
    macro_f1 = round((sum(f1s) / len(f1s) * 100.0) if f1s else 0.0, 2)

    return {
        "accuracy": accuracy,
        "macro_precision": macro_p,
        "macro_recall": macro_r,
        "macro_f1": macro_f1,
        "per_class": per_class,
        "confusion_matrix": {
            "row_labels": LABELS,
            "col_labels": all_pred_cols,
            "matrix": cm,
        },
    }


def _text_diff_baseline_predict(text_diff_lines: int) -> str:
    """
    Traditional Text Diff baseline:
    - 0 changed lines -> PURE_FORMATTING
    - >= 1 changed lines -> flags as LOGIC_CHANGE (cannot separate formatting/comments from logic).
    """
    return "PURE_FORMATTING" if text_diff_lines == 0 else "LOGIC_CHANGE"


def run_evaluation(
    db: Session,
    *,
    run_name: str = "AST vs TextDiff Benchmark",
    dataset_split: str = "test",
    notes: str | None = None,
) -> EvaluationResult:
    """Run real AST classification and Text Diff baseline on dataset pairs."""
    query = db.query(DatasetPair).filter(DatasetPair.is_valid.is_(True))
    if dataset_split != "all":
        query = query.filter(DatasetPair.split == dataset_split)

    pairs = query.order_by(DatasetPair.id.asc()).all()
    if not pairs:
        raise ValueError(f"No valid dataset pairs found for split '{dataset_split}'.")

    y_true: List[str] = []
    y_pred_ast: List[str] = []
    y_pred_text: List[str] = []
    times_ms: List[float] = []

    lang_buckets: Dict[str, Dict[str, List[Any]]] = defaultdict(
        lambda: {"y_true": [], "y_pred": [], "times": []}
    )

    for pair in pairs:
        res = classify_code_changes(pair.original_code, pair.modified_code, pair.language)
        pred_ast = res["classification"]
        pred_text = _text_diff_baseline_predict(res["text_diff_lines"])
        elapsed = res["processing_time_ms"]

        pair.predicted_label = pred_ast
        pair.processing_time_ms = elapsed
        pair.analysis_summary_json = {
            "text_diff_lines": res["text_diff_lines"],
            "ast_changed_nodes": res["ast_changed_nodes"],
            "ast_similarity": res["ast_similarity"],
        }

        y_true.append(pair.ground_truth_label)
        y_pred_ast.append(pred_ast)
        y_pred_text.append(pred_text)
        times_ms.append(elapsed)

        lang_buckets[pair.language]["y_true"].append(pair.ground_truth_label)
        lang_buckets[pair.language]["y_pred"].append(pred_ast)
        lang_buckets[pair.language]["times"].append(elapsed)

    ast_metrics = _compute_metrics(y_true, y_pred_ast)
    text_metrics = _compute_metrics(y_true, y_pred_text)

    per_language_metrics: Dict[str, Any] = {}
    for lang, bucket in sorted(lang_buckets.items()):
        lm = _compute_metrics(bucket["y_true"], bucket["y_pred"])
        avg_t = round(sum(bucket["times"]) / len(bucket["times"]), 3) if bucket["times"] else 0.0
        per_language_metrics[lang] = {
            "total": len(bucket["y_true"]),
            "accuracy": lm["accuracy"],
            "macro_f1": lm["macro_f1"],
            "avg_processing_time_ms": avg_t,
        }

    avg_time = round(sum(times_ms) / len(times_ms), 3) if times_ms else 0.0

    eval_row = EvaluationResult(
        run_name=run_name,
        dataset_split=dataset_split,
        total_samples=len(pairs),
        accuracy=ast_metrics["accuracy"],
        macro_precision=ast_metrics["macro_precision"],
        macro_recall=ast_metrics["macro_recall"],
        macro_f1=ast_metrics["macro_f1"],
        per_class_metrics_json=ast_metrics["per_class"],
        confusion_matrix_json=ast_metrics["confusion_matrix"],
        text_diff_baseline_json={
            "accuracy": text_metrics["accuracy"],
            "macro_precision": text_metrics["macro_precision"],
            "macro_recall": text_metrics["macro_recall"],
            "macro_f1": text_metrics["macro_f1"],
            "per_class": text_metrics["per_class"],
        },
        avg_processing_time_ms=avg_time,
        per_language_metrics_json=per_language_metrics,
        notes=notes,
    )
    db.add(eval_row)
    db.commit()
    db.refresh(eval_row)
    return eval_row

