import difflib
import time
from typing import Any, Dict, List

from app.analyzers import NormalizedASTNode, parse_source_code
from app.classifiers.ast_comparator import compare_ast_trees, compare_comments


def compute_text_diff(original_code: str, modified_code: str) -> tuple[str, int]:
    """Compute unified text diff and count changed lines (excluding diff headers)."""
    orig_lines = original_code.splitlines(keepends=True)
    mod_lines = modified_code.splitlines(keepends=True)
    diff_lines = list(
        difflib.unified_diff(
            orig_lines,
            mod_lines,
            fromfile="original",
            tofile="modified",
            lineterm="",
        )
    )
    changed_count = 0
    for line in diff_lines:
        if line.startswith(("+++", "---", "@@")):
            continue
        if line.startswith(("+", "-")):
            changed_count += 1
    return "\n".join(diff_lines), changed_count


def classify_code_changes(
    original_code: str,
    modified_code: str,
    language: str,
) -> Dict[str, Any]:
    """
    Execute the 9-step AST comparison and classification pipeline.
    Classifies into: PURE_FORMATTING, COMMENT_ONLY, LOGIC_CHANGE, or PARSE_ERROR.
    """
    t0 = time.perf_counter()

    text_diff_unified, text_diff_lines = compute_text_diff(original_code, modified_code)

    orig_parsed = parse_source_code(original_code, language)
    mod_parsed = parse_source_code(modified_code, language)

    # Step: Check parse errors first — never misclassify syntax errors as PURE_FORMATTING
    if orig_parsed.has_error or mod_parsed.has_error:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        parse_errors: List[Dict[str, Any]] = []
        if orig_parsed.has_error:
            parse_errors.append(
                {
                    "kind": "parse_error",
                    "node_type": "ERROR",
                    "description": f"[Original] {orig_parsed.error_message}",
                    "orig_start_line": orig_parsed.error_line,
                    "orig_end_line": orig_parsed.error_line,
                    "mod_start_line": None,
                    "mod_end_line": None,
                    "old_value": None,
                    "new_value": None,
                }
            )
        if mod_parsed.has_error:
            parse_errors.append(
                {
                    "kind": "parse_error",
                    "node_type": "ERROR",
                    "description": f"[Modified] {mod_parsed.error_message}",
                    "orig_start_line": None,
                    "orig_end_line": None,
                    "mod_start_line": mod_parsed.error_line,
                    "mod_end_line": mod_parsed.error_line,
                    "old_value": None,
                    "new_value": None,
                }
            )

        empty_orig = (
            orig_parsed.root.to_dict()
            if orig_parsed.root
            else NormalizedASTNode(node_id="orig_err", node_type="PARSE_ERROR", status="modified").to_dict()
        )
        empty_mod = (
            mod_parsed.root.to_dict()
            if mod_parsed.root
            else NormalizedASTNode(node_id="mod_err", node_type="PARSE_ERROR", status="modified").to_dict()
        )

        reasons = " | ".join(err["description"] for err in parse_errors)
        return {
            "language": language,
            "classification": "PARSE_ERROR",
            "change_level": "ERROR",
            "text_diff_lines": text_diff_lines,
            "ast_changed_nodes": 0,
            "ast_similarity": 0.0,
            "processing_time_ms": elapsed_ms,
            "explanation": f"Phát hiện lỗi cú pháp nên không thể kết luận thay đổi thuần định dạng: {reasons}",
            "original_root_hash": orig_parsed.root.subtree_hash if orig_parsed.root else "PARSE_ERROR",
            "modified_root_hash": mod_parsed.root.subtree_hash if mod_parsed.root else "PARSE_ERROR",
            "original_ast": empty_orig,
            "modified_ast": empty_mod,
            "logic_hunks": parse_errors,
            "comment_hunks": [],
            "diff_details": {
                "parse_error": True,
                "original_error": orig_parsed.error_message,
                "modified_error": mod_parsed.error_message,
                "tokens_original_count": len(orig_parsed.tokens),
                "tokens_modified_count": len(mod_parsed.tokens),
            },
            "text_diff_unified": text_diff_unified,
        }

    assert orig_parsed.root is not None and mod_parsed.root is not None

    # Structural + hash comparison on logic AST
    has_logic_diff, logic_hunks, stats, ast_similarity = compare_ast_trees(
        orig_parsed.root, mod_parsed.root
    )

    # Extra safeguard: verify normalized token sequence if tree comparison says identical
    tokens_differ = orig_parsed.tokens != mod_parsed.tokens
    if tokens_differ and not has_logic_diff:
        has_logic_diff = True
        logic_hunks.append(
            {
                "kind": "modified",
                "node_type": "token_sequence",
                "description": "Normalized token sequence differs despite matching tree shell.",
                "orig_start_line": 1,
                "orig_end_line": 1,
                "mod_start_line": 1,
                "mod_end_line": 1,
                "old_value": None,
                "new_value": None,
            }
        )

    # Compare extracted comments
    comment_hunks = compare_comments(orig_parsed.comments, mod_parsed.comments)
    ast_changed_nodes = stats["added_nodes"] + stats["removed_nodes"] + stats["modified_nodes"]

    if has_logic_diff:
        classification = "LOGIC_CHANGE"
        if ast_similarity >= 90.0:
            change_level = "LOW"
        elif ast_similarity >= 65.0:
            change_level = "MEDIUM"
        else:
            change_level = "HIGH"

        comment_note = (
            f" Đồng thời phát hiện {len(comment_hunks)} thay đổi chú thích đi kèm."
            if comment_hunks
            else ""
        )
        explanation = (
            f"Phát hiện thay đổi logic thực sự (LOGIC_CHANGE): "
            f"{ast_changed_nodes} node AST thay đổi "
            f"(thêm {stats['added_nodes']}, xóa {stats['removed_nodes']}, sửa {stats['modified_nodes']}), "
            f"độ tương đồng cấu trúc AST {ast_similarity}%. "
            f"Text diff ghi nhận {text_diff_lines} dòng thay đổi.{comment_note}"
        )
    elif comment_hunks:
        classification = "COMMENT_ONLY"
        change_level = "LOW" if len(comment_hunks) <= 2 else "MEDIUM"
        explanation = (
            f"Cấu trúc cây cú pháp logic giữ nguyên hoàn toàn (SHA-256 gốc khớp nhau, độ tương đồng AST 100%), "
            f"chỉ có {len(comment_hunks)} thay đổi liên quan đến chú thích (COMMENT_ONLY) "
            f"trên tổng số {text_diff_lines} dòng text diff."
        )
    else:
        classification = "PURE_FORMATTING"
        if original_code == modified_code:
            change_level = "NONE"
            explanation = (
                "Hai phiên bản mã nguồn giống hệt nhau hoàn toàn (0 dòng thay đổi, cây cú pháp và chú thích đồng nhất)."
            )
        else:
            change_level = "LOW"
            explanation = (
                f"Thay đổi thuần định dạng (PURE_FORMATTING): mặc dù Text Diff ghi nhận {text_diff_lines} dòng khác biệt, "
                f"cây cú pháp chuẩn hóa (SHA-256: {orig_parsed.root.subtree_hash[:12]}...) và toàn bộ chú thích đều giống hệt nhau (tương đồng AST 100%)."
            )

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)

    return {
        "language": language,
        "classification": classification,
        "change_level": change_level,
        "text_diff_lines": text_diff_lines,
        "ast_changed_nodes": ast_changed_nodes,
        "ast_similarity": ast_similarity,
        "processing_time_ms": elapsed_ms,
        "explanation": explanation,
        "original_root_hash": orig_parsed.root.subtree_hash,
        "modified_root_hash": mod_parsed.root.subtree_hash,
        "original_ast": orig_parsed.root.to_dict(),
        "modified_ast": mod_parsed.root.to_dict(),
        "logic_hunks": logic_hunks,
        "comment_hunks": comment_hunks,
        "diff_details": {
            "parse_error": False,
            "hash_match": orig_parsed.root.subtree_hash == mod_parsed.root.subtree_hash,
            "tokens_match": not tokens_differ,
            "comments_changed": len(comment_hunks),
            "node_stats": stats,
            "original_total_nodes": orig_parsed.root.total_nodes,
            "modified_total_nodes": mod_parsed.root.total_nodes,
            "tokens_original_count": len(orig_parsed.tokens),
            "tokens_modified_count": len(mod_parsed.tokens),
        },
        "text_diff_unified": text_diff_unified,
    }

