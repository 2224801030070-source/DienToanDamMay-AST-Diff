from typing import Dict, List, Optional, Tuple

import tree_sitter_c
import tree_sitter_cpp
import tree_sitter_java
import tree_sitter_javascript
from tree_sitter import Language, Node, Parser

from app.analyzers.base import (
    CommentToken,
    NormalizedASTNode,
    ParseResult,
    normalize_comment_text,
)

_LANGUAGES: Dict[str, Language] = {
    "c": Language(tree_sitter_c.language()),
    "cpp": Language(tree_sitter_cpp.language()),
    "java": Language(tree_sitter_java.language()),
    "javascript": Language(tree_sitter_javascript.language()),
}


class _TSCounter:
    def __init__(self, prefix: str):
        self.prefix = prefix
        self.idx = 0

    def next(self) -> str:
        val = f"{self.prefix}_{self.idx}"
        self.idx += 1
        return val


def _find_first_error(node: Node) -> Optional[Node]:
    if node.is_error or node.is_missing:
        return node
    for child in node.children:
        if child.has_error or child.is_error or child.is_missing:
            found = _find_first_error(child)
            if found is not None:
                return found
    return None


def _is_comment_node(node: Node) -> bool:
    return node.type in {"comment", "line_comment", "block_comment"} or node.type.endswith("_comment")


def _convert_ts_node(
    node: Node,
    code_bytes: bytes,
    language: str,
    counter: _TSCounter,
    comments_out: List[CommentToken],
    tokens_out: List[str],
    inside_string: bool = False,
) -> Optional[NormalizedASTNode]:
    start_line = node.start_point[0] + 1
    end_line = node.end_point[0] + 1
    start_col = node.start_point[1]
    end_col = node.end_point[1]

    if _is_comment_node(node):
        raw = code_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")
        comments_out.append(
            CommentToken(
                text=normalize_comment_text(raw),
                raw_text=raw,
                start_line=start_line,
                end_line=end_line,
                start_col=start_col,
                end_col=end_col,
            )
        )
        return None

    is_string_container = inside_string or node.type in {
        "string",
        "string_literal",
        "char_literal",
        "template_string",
        "raw_string_literal",
    }

    if len(node.children) == 0:
        raw = code_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")
        # Skip pure whitespace/newline tokens outside strings
        if not is_string_container and raw.strip() == "":
            return None

        if language == "javascript" and inside_string and node.type in {"'", '"'}:
            # Normalize single vs double JS string quote delimiters
            norm_val = '"'
            norm_type = '"'
        elif node.type == "preproc_arg":
            norm_val = " ".join(raw.strip().split())
            norm_type = node.type
        elif is_string_container:
            norm_val = raw
            norm_type = node.type
        else:
            norm_val = raw.strip()
            norm_type = node.type

        tokens_out.append(norm_val)
        return NormalizedASTNode(
            node_id=counter.next(),
            node_type=norm_type,
            value=norm_val,
            children=[],
            start_line=start_line,
            end_line=end_line,
            start_col=start_col,
            end_col=end_col,
        )

    children: List[NormalizedASTNode] = []
    for child in node.children:
        converted = _convert_ts_node(
            child,
            code_bytes,
            language,
            counter,
            comments_out,
            tokens_out,
            inside_string=is_string_container,
        )
        if converted is not None:
            children.append(converted)

    tokens_out.append(node.type)
    return NormalizedASTNode(
        node_id=counter.next(),
        node_type=node.type,
        value=None,
        children=children,
        start_line=start_line,
        end_line=end_line,
        start_col=start_col,
        end_col=end_col,
    )


def parse_treesitter(code: str, language: str) -> ParseResult:
    """Parse C, C++, Java, or JavaScript source code using Tree-sitter."""
    if language not in _LANGUAGES:
        return ParseResult(
            language=language,
            has_error=True,
            error_message=f"Unsupported Tree-sitter language: {language}",
        )

    normalized_code = code.replace("\r\n", "\n").replace("\r", "\n")
    code_bytes = normalized_code.encode("utf-8", errors="replace")

    parser = Parser(_LANGUAGES[language])
    tree = parser.parse(code_bytes)
    root_ts = tree.root_node

    if root_ts.has_error:
        err_node = _find_first_error(root_ts)
        if err_node is not None:
            err_line = err_node.start_point[0] + 1
            err_col = err_node.start_point[1] + 1
            snippet = code_bytes[err_node.start_byte : min(err_node.end_byte, err_node.start_byte + 40)].decode(
                "utf-8", errors="replace"
            ).strip()
            kind = "Missing token" if err_node.is_missing else "Syntax error"
            msg = f"{language.upper()} {kind} at line {err_line}, col {err_col}" + (
                f" near '{snippet}'" if snippet else ""
            )
            return ParseResult(
                language=language,
                has_error=True,
                error_message=msg,
                error_line=err_line,
                error_col=err_col,
            )
        return ParseResult(
            language=language,
            has_error=True,
            error_message=f"{language.upper()} syntax error detected in source code.",
            error_line=1,
            error_col=1,
        )

    counter = _TSCounter(language)
    comments: List[CommentToken] = []
    tokens: List[str] = []
    root = _convert_ts_node(root_ts, code_bytes, language, counter, comments, tokens)
    if root is None:
        root = NormalizedASTNode(node_id=counter.next(), node_type="program")
    root.compute_hash()

    return ParseResult(
        language=language,
        has_error=False,
        root=root,
        comments=comments,
        tokens=tokens,
    )

