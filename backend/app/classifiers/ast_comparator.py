from difflib import SequenceMatcher
from typing import Any, Dict, List, Tuple

from app.analyzers.base import CommentToken, NormalizedASTNode


def _mark_subtree(node: NormalizedASTNode, status: str) -> int:
    """Recursively set status on a node and all descendants; return node count."""
    node.status = status
    count = 1
    for child in node.children:
        count += _mark_subtree(child, status)
    return count


def _verify_exact_equality(a: NormalizedASTNode, b: NormalizedASTNode) -> bool:
    """Explicit structural and token check (never rely on hash alone)."""
    if a.node_type != b.node_type or a.value != b.value or len(a.children) != len(b.children):
        return False
    return all(_verify_exact_equality(ca, cb) for ca, cb in zip(a.children, b.children))


def _describe_node(node: NormalizedASTNode) -> str:
    if node.value is not None:
        return f"{node.node_type} ({node.value})"
    return node.node_type


def _compare_subtrees(
    orig: NormalizedASTNode,
    mod: NormalizedASTNode,
    logic_hunks: List[Dict[str, Any]],
    stats: Dict[str, int],
) -> bool:
    """
    Compare two NormalizedASTNodes structurally, annotate node statuses,
    and collect fine-grained logic_hunks. Returns True if subtrees differ.
    """
    if orig.subtree_hash == mod.subtree_hash and _verify_exact_equality(orig, mod):
        matched = _mark_subtree(orig, "unchanged")
        _mark_subtree(mod, "unchanged")
        stats["matched_nodes"] += matched * 2
        return False

    # Node type itself changed (e.g. If vs While, or different statement kind)
    if orig.node_type != mod.node_type:
        orig_count = _mark_subtree(orig, "modified")
        mod_count = _mark_subtree(mod, "modified")
        stats["modified_nodes"] += max(orig_count, mod_count)
        logic_hunks.append(
            {
                "kind": "modified",
                "node_type": f"{orig.node_type} -> {mod.node_type}",
                "description": (
                    f"Changed AST node from '{_describe_node(orig)}' "
                    f"to '{_describe_node(mod)}' (orig L{orig.start_line}-L{orig.end_line}, "
                    f"mod L{mod.start_line}-L{mod.end_line})."
                ),
                "orig_start_line": orig.start_line,
                "orig_end_line": orig.end_line,
                "mod_start_line": mod.start_line,
                "mod_end_line": mod.end_line,
                "old_value": orig.value,
                "new_value": mod.value,
            }
        )
        return True

    # Leaf / value mismatch with same node_type (e.g. identifier rename, literal change, operator change)
    if orig.value != mod.value and (not orig.children and not mod.children):
        orig.status = "modified"
        mod.status = "modified"
        stats["modified_nodes"] += 1
        logic_hunks.append(
            {
                "kind": "modified",
                "node_type": orig.node_type,
                "description": (
                    f"Modified {orig.node_type}: '{orig.value}' -> '{mod.value}' "
                    f"(orig L{orig.start_line}, mod L{mod.start_line})."
                ),
                "orig_start_line": orig.start_line,
                "orig_end_line": orig.end_line,
                "mod_start_line": mod.start_line,
                "mod_end_line": mod.end_line,
                "old_value": orig.value,
                "new_value": mod.value,
            }
        )
        return True

    # Align children using SequenceMatcher on (subtree_hash, node_type, value)
    orig_keys = [(c.subtree_hash, c.node_type, c.value or "") for c in orig.children]
    mod_keys = [(c.subtree_hash, c.node_type, c.value or "") for c in mod.children]
    matcher = SequenceMatcher(None, orig_keys, mod_keys, autojunk=False)

    any_child_diff = False
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for oc, mc in zip(orig.children[i1:i2], mod.children[j1:j2]):
                # Still verify structural equality on equal hash blocks
                if _verify_exact_equality(oc, mc):
                    matched = _mark_subtree(oc, "unchanged")
                    _mark_subtree(mc, "unchanged")
                    stats["matched_nodes"] += matched * 2
                else:
                    any_child_diff = True
                    _compare_subtrees(oc, mc, logic_hunks, stats)
        elif tag == "delete":
            any_child_diff = True
            for oc in orig.children[i1:i2]:
                cnt = _mark_subtree(oc, "removed")
                stats["removed_nodes"] += cnt
                logic_hunks.append(
                    {
                        "kind": "removed",
                        "node_type": oc.node_type,
                        "description": f"Removed {_describe_node(oc)} at original lines {oc.start_line}-{oc.end_line}.",
                        "orig_start_line": oc.start_line,
                        "orig_end_line": oc.end_line,
                        "mod_start_line": None,
                        "mod_end_line": None,
                        "old_value": oc.value,
                        "new_value": None,
                    }
                )
        elif tag == "insert":
            any_child_diff = True
            for mc in mod.children[j1:j2]:
                cnt = _mark_subtree(mc, "added")
                stats["added_nodes"] += cnt
                logic_hunks.append(
                    {
                        "kind": "added",
                        "node_type": mc.node_type,
                        "description": f"Added {_describe_node(mc)} at modified lines {mc.start_line}-{mc.end_line}.",
                        "orig_start_line": None,
                        "orig_end_line": None,
                        "mod_start_line": mc.start_line,
                        "mod_end_line": mc.end_line,
                        "old_value": None,
                        "new_value": mc.value,
                    }
                )
        elif tag == "replace":
            any_child_diff = True
            orig_slice = orig.children[i1:i2]
            mod_slice = mod.children[j1:j2]
            common = min(len(orig_slice), len(mod_slice))
            for k in range(common):
                _compare_subtrees(orig_slice[k], mod_slice[k], logic_hunks, stats)
            for oc in orig_slice[common:]:
                cnt = _mark_subtree(oc, "removed")
                stats["removed_nodes"] += cnt
                logic_hunks.append(
                    {
                        "kind": "removed",
                        "node_type": oc.node_type,
                        "description": f"Removed {_describe_node(oc)} at original lines {oc.start_line}-{oc.end_line}.",
                        "orig_start_line": oc.start_line,
                        "orig_end_line": oc.end_line,
                        "mod_start_line": None,
                        "mod_end_line": None,
                        "old_value": oc.value,
                        "new_value": None,
                    }
                )
            for mc in mod_slice[common:]:
                cnt = _mark_subtree(mc, "added")
                stats["added_nodes"] += cnt
                logic_hunks.append(
                    {
                        "kind": "added",
                        "node_type": mc.node_type,
                        "description": f"Added {_describe_node(mc)} at modified lines {mc.start_line}-{mc.end_line}.",
                        "orig_start_line": None,
                        "orig_end_line": None,
                        "mod_start_line": mc.start_line,
                        "mod_end_line": mc.end_line,
                        "old_value": None,
                        "new_value": mc.value,
                    }
                )

    own_val_diff = orig.value != mod.value
    if own_val_diff:
        stats["modified_nodes"] += 1
        logic_hunks.append(
            {
                "kind": "modified",
                "node_type": orig.node_type,
                "description": f"Modified {orig.node_type} value '{orig.value}' -> '{mod.value}'.",
                "orig_start_line": orig.start_line,
                "orig_end_line": orig.end_line,
                "mod_start_line": mod.start_line,
                "mod_end_line": mod.end_line,
                "old_value": orig.value,
                "new_value": mod.value,
            }
        )

    is_diff = any_child_diff or own_val_diff
    orig.status = "modified" if is_diff else "unchanged"
    mod.status = "modified" if is_diff else "unchanged"
    if not is_diff:
        stats["matched_nodes"] += 2
    return is_diff


def compare_ast_trees(
    orig_root: NormalizedASTNode,
    mod_root: NormalizedASTNode,
) -> Tuple[bool, List[Dict[str, Any]], Dict[str, int], float]:
    """
    Compare two normalized AST roots using subtree hashes + structural verification.
    Returns (has_logic_diff, logic_hunks, stats, ast_similarity_pct).
    """
    logic_hunks: List[Dict[str, Any]] = []
    stats = {
        "matched_nodes": 0,
        "added_nodes": 0,
        "removed_nodes": 0,
        "modified_nodes": 0,
    }
    has_diff = _compare_subtrees(orig_root, mod_root, logic_hunks, stats)

    total_nodes = orig_root.total_nodes + mod_root.total_nodes
    if total_nodes <= 0:
        similarity = 100.0
    elif not has_diff:
        similarity = 100.0
    else:
        similarity = round(min(99.99, max(0.0, (stats["matched_nodes"] / total_nodes) * 100.0)), 2)

    return has_diff, logic_hunks, stats, similarity


def compare_comments(
    orig_comments: List[CommentToken],
    mod_comments: List[CommentToken],
) -> List[Dict[str, Any]]:
    """Compare normalized comments while ignoring pure indentation/line shifts."""
    orig_texts = [c.text for c in orig_comments]
    mod_texts = [c.text for c in mod_comments]
    if orig_texts == mod_texts:
        return []

    hunks: List[Dict[str, Any]] = []
    matcher = SequenceMatcher(None, orig_texts, mod_texts, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            continue
        elif tag == "delete":
            for c in orig_comments[i1:i2]:
                hunks.append(
                    {
                        "kind": "removed",
                        "old_text": c.raw_text,
                        "new_text": None,
                        "orig_line": c.start_line,
                        "mod_line": None,
                    }
                )
        elif tag == "insert":
            for c in mod_comments[j1:j2]:
                hunks.append(
                    {
                        "kind": "added",
                        "old_text": None,
                        "new_text": c.raw_text,
                        "orig_line": None,
                        "mod_line": c.start_line,
                    }
                )
        elif tag == "replace":
            orig_slice = orig_comments[i1:i2]
            mod_slice = mod_comments[j1:j2]
            common = min(len(orig_slice), len(mod_slice))
            for k in range(common):
                hunks.append(
                    {
                        "kind": "modified",
                        "old_text": orig_slice[k].raw_text,
                        "new_text": mod_slice[k].raw_text,
                        "orig_line": orig_slice[k].start_line,
                        "mod_line": mod_slice[k].start_line,
                    }
                )
            for c in orig_slice[common:]:
                hunks.append(
                    {
                        "kind": "removed",
                        "old_text": c.raw_text,
                        "new_text": None,
                        "orig_line": c.start_line,
                        "mod_line": None,
                    }
                )
            for c in mod_slice[common:]:
                hunks.append(
                    {
                        "kind": "added",
                        "old_text": None,
                        "new_text": c.raw_text,
                        "orig_line": None,
                        "mod_line": c.start_line,
                    }
                )
    return hunks

