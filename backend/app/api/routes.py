import csv
import io
import json
import uuid
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.analyzers import parse_source_code
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    SUPPORTED_LANGUAGES,
    sanitize_filename,
    validate_code_size,
    validate_file_extension,
    validate_language,
)
from app.dataset.generator import generate_dataset_pairs
from app.evaluation.evaluator import check_split_leakage, run_evaluation
from app.models.db_models import (
    AnalysisHistory,
    AnalysisResult,
    DatasetPair,
    EvaluationResult,
    SourceFile,
    User,
)
from app.schemas import (
    CompareRequest,
    CompareResponse,
    DashboardStatsResponse,
    DatasetGenerateRequest,
    DatasetGenerateResponse,
    DatasetListResponse,
    DatasetPairCreate,
    DatasetPairOut,
    DatasetPairUpdate,
    EvaluationResponse,
    EvaluationResultOut,
    EvaluationRunRequest,
    HistoryItem,
    HistoryListResponse,
)
from app.services.analysis_service import perform_and_record_analysis
from app.services.formatter_service import get_formatter_versions, run_sandboxed_formatter

router = APIRouter()


class FormatCodeRequest(BaseModel):
    language: str
    code: str
    formatter: Optional[str] = None
    style: str = "Google"


def _to_history_item(row: AnalysisHistory) -> HistoryItem:
    performer = row.user.username if row.user else "researcher"
    return HistoryItem(
        id=row.id,
        title=row.title,
        language=row.language,
        classification=row.classification,  # type: ignore[arg-type]
        change_level=row.change_level,  # type: ignore[arg-type]
        text_diff_lines=row.text_diff_lines,
        ast_changed_nodes=row.ast_changed_nodes,
        ast_similarity=row.ast_similarity,
        processing_time_ms=row.processing_time_ms,
        explanation=row.explanation,
        status=row.status,
        performer=performer,
        created_at=row.created_at,
    )


def _to_dataset_out(row: DatasetPair) -> DatasetPairOut:
    return DatasetPairOut(
        id=row.id,
        dataset_code=row.dataset_code,
        language=row.language,
        original_code=row.original_code,
        modified_code=row.modified_code,
        ground_truth_label=row.ground_truth_label,
        predicted_label=row.predicted_label,
        source_type=row.source_type,
        split=row.split,
        formatter_used=row.formatter_used,
        is_valid=row.is_valid,
        processing_time_ms=row.processing_time_ms,
        analysis_summary_json=row.analysis_summary_json,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _to_eval_out(row: EvaluationResult) -> EvaluationResultOut:
    return EvaluationResultOut(
        id=row.id,
        run_name=row.run_name,
        dataset_split=row.dataset_split,
        total_samples=row.total_samples,
        accuracy=row.accuracy,
        macro_precision=row.macro_precision,
        macro_recall=row.macro_recall,
        macro_f1=row.macro_f1,
        per_class_metrics=row.per_class_metrics_json,
        confusion_matrix=row.confusion_matrix_json,
        text_diff_baseline=row.text_diff_baseline_json,
        avg_processing_time_ms=row.avg_processing_time_ms,
        per_language_metrics=row.per_language_metrics_json,
        notes=row.notes,
        created_at=row.created_at,
    )


@router.get("/health", tags=["System"])
def health_check(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Verify database connection, AST parsers for 5 languages, and formatters."""
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    parser_status: Dict[str, bool] = {}
    samples = {
        "c": "int main() { return 0; }",
        "cpp": "int main() { return 0; }",
        "java": "class A { int x = 1; }",
        "javascript": "const x = 1;",
        "python": "x = 1",
    }
    for lang, snippet in samples.items():
        res = parse_source_code(snippet, lang)
        parser_status[lang] = not res.has_error

    return {
        "status": "healthy" if db_ok and all(parser_status.values()) else "degraded",
        "database": "connected" if db_ok else "error",
        "parsers": parser_status,
        "formatters": get_formatter_versions(),
    }


@router.get("/settings/info", tags=["System"])
def get_system_settings_info() -> Dict[str, Any]:
    """Return non-sensitive runtime configuration for the Settings page."""
    settings = get_settings()
    return {
        "app_name": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "supported_languages": sorted(SUPPORTED_LANGUAGES),
        "max_code_size_bytes": settings.MAX_CODE_SIZE_BYTES,
        "formatter_timeout_seconds": settings.FORMATTER_TIMEOUT_SECONDS,
        "analysis_timeout_seconds": settings.ANALYSIS_TIMEOUT_SECONDS,
        "database_dialect": "postgresql" if settings.is_postgres else "sqlite",
        "async_tasks_enabled": settings.ENABLE_ASYNC_TASKS,
        "target_dataset_size": settings.TARGET_DATASET_SIZE,
        "formatters": get_formatter_versions(),
    }


@router.post("/compare", response_model=CompareResponse, tags=["Compare"])
def compare_code(payload: CompareRequest, db: Session = Depends(get_db)) -> CompareResponse:
    """Compare two source code versions using normalized AST and SHA-256 subtree hashing."""
    data = perform_and_record_analysis(
        db,
        language=payload.language,
        original_code=payload.original_code,
        modified_code=payload.modified_code,
        title=payload.title,
        original_filename=payload.original_filename,
        modified_filename=payload.modified_filename,
        save_history=payload.save_history,
        username=payload.username or "researcher",
    )
    return CompareResponse(**data)


@router.post("/compare/upload", response_model=CompareResponse, tags=["Compare"])
async def compare_uploaded_files(
    original_file: UploadFile = File(...),
    modified_file: UploadFile = File(...),
    language: Optional[str] = Form(default=None),
    title: Optional[str] = Form(default=None),
    save_history: bool = Form(default=True),
    db: Session = Depends(get_db),
) -> CompareResponse:
    """Upload two source files and compare them via AST."""
    orig_name = sanitize_filename(original_file.filename or "original.txt")
    mod_name = sanitize_filename(modified_file.filename or "modified.txt")

    inferred_orig = validate_file_extension(orig_name)
    inferred_mod = validate_file_extension(mod_name)
    resolved_lang = validate_language(language) if language else inferred_orig
    if not language and inferred_orig != inferred_mod:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded files have mismatched languages ({inferred_orig} vs {inferred_mod}). Specify language explicitly.",
        )

    settings = get_settings()
    orig_bytes = await original_file.read()
    mod_bytes = await modified_file.read()
    if len(orig_bytes) > settings.MAX_CODE_SIZE_BYTES or len(mod_bytes) > settings.MAX_CODE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds max limit of {settings.MAX_CODE_SIZE_BYTES} bytes.",
        )

    orig_text = orig_bytes.decode("utf-8", errors="replace")
    mod_text = mod_bytes.decode("utf-8", errors="replace")

    data = perform_and_record_analysis(
        db,
        language=resolved_lang,
        original_code=orig_text,
        modified_code=mod_text,
        title=title or f"{orig_name} vs {mod_name}",
        original_filename=orig_name,
        modified_filename=mod_name,
        save_history=save_history,
    )
    return CompareResponse(**data)


@router.post("/compare/format", tags=["Compare"])
def format_code_endpoint(payload: FormatCodeRequest) -> Dict[str, str]:
    """Run sandboxed formatter (clang-format, black, or autopep8) on source code."""
    lang = validate_language(payload.language)
    validate_code_size(payload.code, "code")
    try:
        formatted, used = run_sandboxed_formatter(
            payload.code, lang, formatter=payload.formatter, style=payload.style
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    return {"formatted_code": formatted, "formatter_used": used}


@router.get("/history", response_model=HistoryListResponse, tags=["History"])
def list_history(
    language: Optional[str] = Query(default=None),
    classification: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> HistoryListResponse:
    """List saved analyses with filtering and pagination."""
    query = db.query(AnalysisHistory)
    if language and language != "all":
        query = query.filter(AnalysisHistory.language == language.lower())
    if classification and classification != "all":
        query = query.filter(AnalysisHistory.classification == classification)
    if status_filter and status_filter != "all":
        query = query.filter(AnalysisHistory.status == status_filter)
    if search:
        query = query.filter(AnalysisHistory.title.ilike(f"%{search.strip()}%"))
    if date_from:
        query = query.filter(AnalysisHistory.created_at >= date_from)
    if date_to:
        query = query.filter(AnalysisHistory.created_at <= date_to)

    total = query.count()
    rows = (
        query.order_by(AnalysisHistory.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return HistoryListResponse(
        items=[_to_history_item(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/history/{analysis_id}", response_model=CompareResponse, tags=["History"])
def get_history_detail(analysis_id: int, db: Session = Depends(get_db)) -> CompareResponse:
    """Retrieve complete saved analysis including AST trees and source code."""
    history = db.query(AnalysisHistory).filter(AnalysisHistory.id == analysis_id).first()
    if not history or not history.result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis record not found.")

    orig_file = next((f for f in history.source_files if f.version == "original"), None)
    mod_file = next((f for f in history.source_files if f.version == "modified"), None)
    res = history.result

    return CompareResponse(
        analysis_id=history.id,
        title=history.title,
        language=history.language,
        classification=history.classification,  # type: ignore[arg-type]
        change_level=history.change_level,  # type: ignore[arg-type]
        text_diff_lines=history.text_diff_lines,
        ast_changed_nodes=history.ast_changed_nodes,
        ast_similarity=history.ast_similarity,
        processing_time_ms=history.processing_time_ms,
        explanation=history.explanation,
        original_root_hash=res.original_root_hash,
        modified_root_hash=res.modified_root_hash,
        original_ast=res.original_ast_json,
        modified_ast=res.modified_ast_json,
        logic_hunks=res.logic_hunks_json,
        comment_hunks=res.comment_hunks_json,
        diff_details=res.diff_details_json,
        text_diff_unified=res.text_diff_unified,
        original_code=orig_file.content if orig_file else "",
        modified_code=mod_file.content if mod_file else "",
        created_at=history.created_at,
    )


@router.delete("/history/{analysis_id}", tags=["History"])
def delete_history_item(analysis_id: int, db: Session = Depends(get_db)) -> Dict[str, str]:
    row = db.query(AnalysisHistory).filter(AnalysisHistory.id == analysis_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis record not found.")
    db.delete(row)
    db.commit()
    return {"message": f"Deleted analysis #{analysis_id}"}


@router.post("/dataset", response_model=DatasetPairOut, status_code=status.HTTP_201_CREATED, tags=["Dataset"])
def create_dataset_pair(payload: DatasetPairCreate, db: Session = Depends(get_db)) -> DatasetPairOut:
    """Add a labeled dataset pair and run AST verification."""
    lang = validate_language(payload.language)
    validate_code_size(payload.original_code, "original_code")
    validate_code_size(payload.modified_code, "modified_code")

    analysis = perform_and_record_analysis(
        db,
        language=lang,
        original_code=payload.original_code,
        modified_code=payload.modified_code,
        save_history=False,
    )

    code = payload.dataset_code or f"MAN-{lang.upper()}-{uuid.uuid4().hex[:8].upper()}"
    pair = DatasetPair(
        dataset_code=code,
        language=lang,
        original_code=payload.original_code,
        modified_code=payload.modified_code,
        ground_truth_label=payload.ground_truth_label,
        predicted_label=analysis["classification"],
        source_type=payload.source_type,
        split=payload.split,
        formatter_used=payload.formatter_used,
        is_valid=analysis["classification"] != "PARSE_ERROR",
        processing_time_ms=analysis["processing_time_ms"],
        analysis_summary_json={
            "text_diff_lines": analysis["text_diff_lines"],
            "ast_changed_nodes": analysis["ast_changed_nodes"],
            "ast_similarity": analysis["ast_similarity"],
        },
    )
    db.add(pair)
    db.commit()
    db.refresh(pair)
    return _to_dataset_out(pair)


@router.get("/dataset", response_model=DatasetListResponse, tags=["Dataset"])
def list_dataset_pairs(
    language: Optional[str] = Query(default=None),
    label: Optional[str] = Query(default=None),
    source_type: Optional[str] = Query(default=None),
    split: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> DatasetListResponse:
    """List dataset pairs along with real collection progress toward 1,000 target pairs."""
    settings = get_settings()
    all_rows = db.query(
        DatasetPair.language,
        DatasetPair.ground_truth_label,
        DatasetPair.source_type,
        DatasetPair.split,
    ).all()

    lang_stats: Dict[str, int] = defaultdict(int)
    label_stats: Dict[str, int] = defaultdict(int)
    source_stats: Dict[str, int] = defaultdict(int)
    split_stats: Dict[str, int] = defaultdict(int)
    for l_val, lbl_val, src_val, spl_val in all_rows:
        lang_stats[l_val] += 1
        label_stats[lbl_val] += 1
        source_stats[src_val] += 1
        split_stats[spl_val] += 1

    query = db.query(DatasetPair)
    if language and language != "all":
        query = query.filter(DatasetPair.language == language.lower())
    if label and label != "all":
        query = query.filter(DatasetPair.ground_truth_label == label)
    if source_type and source_type != "all":
        query = query.filter(DatasetPair.source_type == source_type)
    if split and split != "all":
        query = query.filter(DatasetPair.split == split)

    items = query.order_by(DatasetPair.id.desc()).offset(offset).limit(limit).all()

    total_all = len(all_rows)
    target = settings.TARGET_DATASET_SIZE
    progress = round(min(100.0, (total_all / target) * 100.0), 2) if target > 0 else 0.0
    status_msg = (
        f"Đã thu thập {total_all}/{target} cặp dữ liệu thực tế ({progress}%)."
        if total_all < target
        else f"Đạt mục tiêu {total_all}/{target} cặp dữ liệu."
    )

    return DatasetListResponse(
        items=[_to_dataset_out(i) for i in items],
        total=query.count(),
        target_total=target,
        progress_percent=progress,
        status_message=status_msg,
        language_stats=dict(lang_stats),
        label_stats=dict(label_stats),
        source_stats=dict(source_stats),
        split_stats=dict(split_stats),
    )


@router.patch("/dataset/{pair_id}", response_model=DatasetPairOut, tags=["Dataset"])
def update_dataset_pair(pair_id: int, payload: DatasetPairUpdate, db: Session = Depends(get_db)) -> DatasetPairOut:
    pair = db.query(DatasetPair).filter(DatasetPair.id == pair_id).first()
    if not pair:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset pair not found.")
    if payload.ground_truth_label is not None:
        pair.ground_truth_label = payload.ground_truth_label
    if payload.split is not None:
        pair.split = payload.split
    if payload.is_valid is not None:
        pair.is_valid = payload.is_valid
    if payload.source_type is not None:
        pair.source_type = payload.source_type
    db.commit()
    db.refresh(pair)
    return _to_dataset_out(pair)


@router.delete("/dataset/{pair_id}", tags=["Dataset"])
def delete_dataset_pair(pair_id: int, db: Session = Depends(get_db)) -> Dict[str, str]:
    pair = db.query(DatasetPair).filter(DatasetPair.id == pair_id).first()
    if not pair:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset pair not found.")
    db.delete(pair)
    db.commit()
    return {"message": f"Deleted dataset pair #{pair_id}"}


@router.post("/dataset/generate", response_model=DatasetGenerateResponse, tags=["Dataset"])
def generate_dataset_endpoint(
    payload: DatasetGenerateRequest, db: Session = Depends(get_db)
) -> DatasetGenerateResponse:
    """Auto-generate verified pairs using clang-format, black, and autopep8."""
    if payload.language != "all":
        validate_language(payload.language)

    res = generate_dataset_pairs(
        db,
        language=payload.language,
        count_per_category=payload.count_per_category,
        include_comment_and_logic=payload.include_comment_and_logic,
        split=payload.split,
        custom_snippets=payload.custom_snippets,
    )
    return DatasetGenerateResponse(
        generated_count=res["generated_count"],
        skipped_invalid_count=res["skipped_invalid_count"],
        formatter_versions=res["formatter_versions"],
        message=res["message"],
        items=[_to_dataset_out(item) for item in res["items"]],
    )


@router.post("/dataset/import", tags=["Dataset"])
async def import_dataset_file(
    file: UploadFile = File(...),
    default_split: str = Form(default="test"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Import labeled dataset pairs from JSON or CSV."""
    raw = (await file.read()).decode("utf-8", errors="replace")
    fname = (file.filename or "").lower()

    records: List[Dict[str, Any]] = []
    if fname.endswith(".json"):
        parsed = json.loads(raw)
        if not isinstance(parsed, list):
            raise HTTPException(status_code=400, detail="JSON import must be an array of objects.")
        records = parsed
    elif fname.endswith(".csv"):
        reader = csv.DictReader(io.StringIO(raw))
        records = list(reader)
    else:
        raise HTTPException(status_code=400, detail="Only .json or .csv files are supported.")

    imported = 0
    skipped = 0
    for rec in records:
        try:
            lang = validate_language(rec["language"])
            gt = rec["ground_truth_label"]
            if gt not in {"PURE_FORMATTING", "COMMENT_ONLY", "LOGIC_CHANGE"}:
                skipped += 1
                continue
            orig = rec["original_code"]
            mod = rec["modified_code"]
            analysis = perform_and_record_analysis(
                db, language=lang, original_code=orig, modified_code=mod, save_history=False
            )
            pair = DatasetPair(
                dataset_code=rec.get("dataset_code") or f"IMP-{lang.upper()}-{uuid.uuid4().hex[:8].upper()}",
                language=lang,
                original_code=orig,
                modified_code=mod,
                ground_truth_label=gt,
                predicted_label=analysis["classification"],
                source_type=rec.get("source_type") or "imported",
                split=rec.get("split") or default_split,
                formatter_used=rec.get("formatter_used"),
                is_valid=analysis["classification"] != "PARSE_ERROR",
                processing_time_ms=analysis["processing_time_ms"],
                analysis_summary_json={
                    "text_diff_lines": analysis["text_diff_lines"],
                    "ast_changed_nodes": analysis["ast_changed_nodes"],
                    "ast_similarity": analysis["ast_similarity"],
                },
            )
            db.add(pair)
            imported += 1
        except Exception:
            skipped += 1
    db.commit()
    return {"imported": imported, "skipped": skipped}


@router.get("/dataset/export", tags=["Dataset"])
def export_dataset_file(
    format: str = Query(default="json", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
):
    """Export dataset pairs in JSON or CSV format."""
    rows = db.query(DatasetPair).order_by(DatasetPair.id.asc()).all()
    if format == "json":
        payload = [
            {
                "dataset_code": r.dataset_code,
                "language": r.language,
                "original_code": r.original_code,
                "modified_code": r.modified_code,
                "ground_truth_label": r.ground_truth_label,
                "predicted_label": r.predicted_label,
                "source_type": r.source_type,
                "split": r.split,
                "formatter_used": r.formatter_used,
                "processing_time_ms": r.processing_time_ms,
            }
            for r in rows
        ]
        return Response(
            content=json.dumps(payload, indent=2, ensure_ascii=False),
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=ast_dataset.json"},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "dataset_code",
            "language",
            "ground_truth_label",
            "predicted_label",
            "source_type",
            "split",
            "formatter_used",
            "processing_time_ms",
            "original_code",
            "modified_code",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.dataset_code,
                r.language,
                r.ground_truth_label,
                r.predicted_label or "",
                r.source_type,
                r.split,
                r.formatter_used or "",
                r.processing_time_ms or "",
                r.original_code,
                r.modified_code,
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=ast_dataset.csv"},
    )


@router.get("/evaluation", response_model=EvaluationResponse, tags=["Evaluation"])
def get_evaluation_results(db: Session = Depends(get_db)) -> EvaluationResponse:
    """Return latest and historical evaluation metrics along with split leakage checks."""
    rows = db.query(EvaluationResult).order_by(EvaluationResult.created_at.desc()).limit(20).all()
    out_list = [_to_eval_out(r) for r in rows]
    return EvaluationResponse(
        latest=out_list[0] if out_list else None,
        history=out_list,
        leakage_check=check_split_leakage(db),
    )


@router.post("/evaluation/run", response_model=EvaluationResultOut, tags=["Evaluation"])
def trigger_evaluation_run(
    payload: EvaluationRunRequest, db: Session = Depends(get_db)
) -> EvaluationResultOut:
    """Execute real AST vs Text Diff evaluation against stored dataset pairs."""
    try:
        row = run_evaluation(
            db,
            run_name=payload.run_name,
            dataset_split=payload.dataset_split,
            notes=payload.notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    return _to_eval_out(row)


@router.get("/dashboard/stats", response_model=DashboardStatsResponse, tags=["Dashboard"])
def get_dashboard_stats(db: Session = Depends(get_db)) -> DashboardStatsResponse:
    """Compute real-time Dashboard KPIs and chart data from PostgreSQL/SQLite."""
    total_analyses = db.query(func.count(AnalysisHistory.id)).scalar() or 0
    total_dataset_pairs = db.query(func.count(DatasetPair.id)).scalar() or 0

    counts_by_cls = dict(
        db.query(AnalysisHistory.classification, func.count(AnalysisHistory.id))
        .group_by(AnalysisHistory.classification)
        .all()
    )
    pure_cnt = int(counts_by_cls.get("PURE_FORMATTING", 0))
    comment_cnt = int(counts_by_cls.get("COMMENT_ONLY", 0))
    logic_cnt = int(counts_by_cls.get("LOGIC_CHANGE", 0))
    err_cnt = int(counts_by_cls.get("PARSE_ERROR", 0))

    avg_time = db.query(func.avg(AnalysisHistory.processing_time_ms)).scalar()
    avg_processing_time_ms = round(float(avg_time), 2) if avg_time is not None else 0.0

    latest_eval = db.query(EvaluationResult).order_by(EvaluationResult.created_at.desc()).first()
    system_accuracy = float(latest_eval.accuracy) if latest_eval else None

    distribution = [
        {"name": "PURE_FORMATTING", "value": pure_cnt, "color": "#22c55e"},
        {"name": "COMMENT_ONLY", "value": comment_cnt, "color": "#eab308"},
        {"name": "LOGIC_CHANGE", "value": logic_cnt, "color": "#ef4444"},
        {"name": "PARSE_ERROR", "value": err_cnt, "color": "#64748b"},
    ]

    # Group analyses by date (YYYY-MM-DD)
    all_hist = db.query(AnalysisHistory).order_by(AnalysisHistory.created_at.asc()).all()
    daily: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"date": "", "total": 0, "PURE_FORMATTING": 0, "COMMENT_ONLY": 0, "LOGIC_CHANGE": 0}
    )
    for item in all_hist:
        day = item.created_at.strftime("%Y-%m-%d")
        daily[day]["date"] = day
        daily[day]["total"] += 1
        if item.classification in daily[day]:
            daily[day][item.classification] += 1

    recent_rows = db.query(AnalysisHistory).order_by(AnalysisHistory.created_at.desc()).limit(8).all()

    return DashboardStatsResponse(
        total_analyses=total_analyses,
        total_dataset_pairs=total_dataset_pairs,
        pure_formatting_count=pure_cnt,
        comment_only_count=comment_cnt,
        logic_change_count=logic_cnt,
        parse_error_count=err_cnt,
        system_accuracy=system_accuracy,
        avg_processing_time_ms=avg_processing_time_ms,
        classification_distribution=distribution,
        analyses_over_time=list(daily.values()),
        recent_analyses=[_to_history_item(r) for r in recent_rows],
    )

