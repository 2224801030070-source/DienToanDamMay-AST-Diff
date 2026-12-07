import hashlib
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.classifiers import classify_code_changes
from app.core.security import LANGUAGE_DEFAULT_EXTENSION, sanitize_filename, validate_code_size, validate_language
from app.models.db_models import (
    AnalysisHistory,
    AnalysisResult,
    ProcessingMetric,
    SourceFile,
    User,
)


def get_or_create_user(db: Session, username: str = "researcher") -> User:
    clean_name = (username or "researcher").strip()[:64] or "researcher"
    user = db.query(User).filter(User.username == clean_name).first()
    if user is None:
        user = User(
            username=clean_name,
            email=f"{clean_name}@ast-detector.local",
            full_name=clean_name.replace("_", " ").title(),
            role="researcher",
        )
        db.add(user)
        db.flush()
    return user


def perform_and_record_analysis(
    db: Session,
    *,
    language: str,
    original_code: str,
    modified_code: str,
    title: Optional[str] = None,
    original_filename: Optional[str] = None,
    modified_filename: Optional[str] = None,
    save_history: bool = True,
    username: str = "researcher",
) -> Dict[str, Any]:
    """Validate inputs, run AST classification pipeline, and optionally persist to DB."""
    lang = validate_language(language)
    orig_bytes = validate_code_size(original_code, "original_code")
    mod_bytes = validate_code_size(modified_code, "modified_code")

    default_ext = LANGUAGE_DEFAULT_EXTENSION[lang]
    orig_name = sanitize_filename(original_filename or f"original{default_ext}")
    mod_name = sanitize_filename(modified_filename or f"modified{default_ext}")
    resolved_title = (title or f"{orig_name} vs {mod_name}")[:255]

    result = classify_code_changes(original_code, modified_code, lang)

    analysis_id: Optional[int] = None
    created_at = None

    if save_history:
        user = get_or_create_user(db, username=username)
        history = AnalysisHistory(
            user_id=user.id,
            title=resolved_title,
            language=lang,
            classification=result["classification"],
            change_level=result["change_level"],
            text_diff_lines=result["text_diff_lines"],
            ast_changed_nodes=result["ast_changed_nodes"],
            ast_similarity=result["ast_similarity"],
            processing_time_ms=result["processing_time_ms"],
            explanation=result["explanation"],
            status="error" if result["classification"] == "PARSE_ERROR" else "completed",
        )
        db.add(history)
        db.flush()

        db.add_all(
            [
                SourceFile(
                    analysis_id=history.id,
                    version="original",
                    filename=orig_name,
                    content=original_code,
                    sha256_hash=hashlib.sha256(orig_bytes).hexdigest(),
                    line_count=len(original_code.splitlines()),
                    byte_size=len(orig_bytes),
                ),
                SourceFile(
                    analysis_id=history.id,
                    version="modified",
                    filename=mod_name,
                    content=modified_code,
                    sha256_hash=hashlib.sha256(mod_bytes).hexdigest(),
                    line_count=len(modified_code.splitlines()),
                    byte_size=len(mod_bytes),
                ),
            ]
        )

        db.add(
            AnalysisResult(
                analysis_id=history.id,
                original_ast_json=result["original_ast"],
                modified_ast_json=result["modified_ast"],
                original_root_hash=result["original_root_hash"],
                modified_root_hash=result["modified_root_hash"],
                diff_details_json=result["diff_details"],
                logic_hunks_json=result["logic_hunks"],
                comment_hunks_json=result["comment_hunks"],
                text_diff_unified=result["text_diff_unified"],
            )
        )

        db.add(
            ProcessingMetric(
                analysis_id=history.id,
                language=lang,
                stage="full_ast_compare",
                duration_ms=result["processing_time_ms"],
                success=result["classification"] != "PARSE_ERROR",
                error_message=result["diff_details"].get("original_error")
                or result["diff_details"].get("modified_error"),
            )
        )

        db.commit()
        db.refresh(history)
        analysis_id = history.id
        created_at = history.created_at

    return {
        "analysis_id": analysis_id,
        "title": resolved_title,
        "language": lang,
        "classification": result["classification"],
        "change_level": result["change_level"],
        "text_diff_lines": result["text_diff_lines"],
        "ast_changed_nodes": result["ast_changed_nodes"],
        "ast_similarity": result["ast_similarity"],
        "processing_time_ms": result["processing_time_ms"],
        "explanation": result["explanation"],
        "original_root_hash": result["original_root_hash"],
        "modified_root_hash": result["modified_root_hash"],
        "original_ast": result["original_ast"],
        "modified_ast": result["modified_ast"],
        "logic_hunks": result["logic_hunks"],
        "comment_hunks": result["comment_hunks"],
        "diff_details": result["diff_details"],
        "text_diff_unified": result["text_diff_unified"],
        "original_code": original_code,
        "modified_code": modified_code,
        "created_at": created_at,
    }

