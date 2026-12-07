import ast
import io
import tokenize
from typing import List, Tuple

from app.analyzers.base import (
    CommentToken,
    NormalizedASTNode,
    ParseResult,
    normalize_comment_text,
)


class _NodeIdCounter:
    def __init__(self, prefix: str = "py"):
        self.prefix = prefix
        self.count = 0

    def next(self) -> str:
        val = f"{self.prefix}_{self.count}"
        self.count += 1
        return val


def _extract_python_comments(code: str) -> Tuple[List[CommentToken], str | None, int | None, int | None]:
    """Extract # comments via Python's tokenize module without executing code."""
    comments: List[CommentToken] = []
    try:
        reader = io.StringIO(code).readline
        for tok in tokenize.generate_tokens(reader):
            if tok.type == tokenize.COMMENT:
                comments.append(
                    CommentToken(
                        text=normalize_comment_text(tok.string),
                        raw_text=tok.string,
                        start_line=tok.start[0],
                        end_line=tok.end[0],
                        start_col=tok.start[1],
                        end_col=tok.end[1],
                    )
                )
    except (tokenize.TokenError, IndentationError) as exc:
        msg = str(exc)
        line = exc.args[1][0] if len(exc.args) > 1 and isinstance(exc.args[1], tuple) else None
        col = exc.args[1][1] if len(exc.args) > 1 and isinstance(exc.args[1], tuple) else None
        return comments, f"Tokenization error: {msg}", line, col
    return comments, None, None, None


def _convert_py_ast(
    node: ast.AST,
    counter: _NodeIdCounter,
    tokens_out: List[str],
    role: str | None = None,
    parent_loc: Tuple[int, int, int, int] = (1, 1, 0, 0),
) -> NormalizedASTNode:
    start_line = getattr(node, "lineno", parent_loc[0])
    end_line = getattr(node, "end_lineno", start_line) or start_line
    start_col = getattr(node, "col_offset", parent_loc[2])
    end_col = getattr(node, "end_col_offset", start_col) or start_col
    loc = (start_line, end_line, start_col, end_col)

    type_name = type(node).__name__
    node_type = f"{role}:{type_name}" if role else type_name

    children: List[NormalizedASTNode] = []
    scalar_value: str | None = None

    # Handle Constant cleanly so type distinctions (1 vs "1" vs True) are preserved
    if isinstance(node, ast.Constant):
        scalar_value = f"{type(node.value).__name__}:{repr(node.value)}"
        tokens_out.append(scalar_value)
    else:
        for field_name, field_val in ast.iter_fields(node):
            # Skip Load/Store/Del ctx nodes? Actually keeping ctx distinguishes assignment target vs read,
            # though structural position already implies it. Keep all semantic fields.
            if isinstance(field_val, ast.AST):
                children.append(_convert_py_ast(field_val, counter, tokens_out, role=field_name, parent_loc=loc))
            elif isinstance(field_val, list):
                for item in field_val:
                    if isinstance(item, ast.AST):
                        children.append(_convert_py_ast(item, counter, tokens_out, role=field_name, parent_loc=loc))
                    else:
                        item_val = f"{type(item).__name__}:{repr(item)}"
                        tokens_out.append(item_val)
                        children.append(
                            NormalizedASTNode(
                                node_id=counter.next(),
                                node_type=f"{field_name}:scalar",
                                value=item_val,
                                start_line=start_line,
                                end_line=end_line,
                                start_col=start_col,
                                end_col=end_col,
                            )
                        )
            elif field_val is not None:
                val_str = f"{type(field_val).__name__}:{repr(field_val)}"
                tokens_out.append(val_str)
                children.append(
                    NormalizedASTNode(
                        node_id=counter.next(),
                        node_type=f"{field_name}:attr",
                        value=val_str,
                        start_line=start_line,
                        end_line=end_line,
                        start_col=start_col,
                        end_col=end_col,
                    )
                )

    tokens_out.append(node_type)
    return NormalizedASTNode(
        node_id=counter.next(),
        node_type=node_type,
        value=scalar_value,
        children=children,
        start_line=start_line,
        end_line=end_line,
        start_col=start_col,
        end_col=end_col,
    )


def parse_python(code: str) -> ParseResult:
    """Parse Python source using stdlib ast + tokenize."""
    normalized_code = code.replace("\r\n", "\n").replace("\r", "\n")
    comments, tok_err, tok_line, tok_col = _extract_python_comments(normalized_code)

    try:
        tree = ast.parse(normalized_code)
    except SyntaxError as exc:
        return ParseResult(
            language="python",
            has_error=True,
            error_message=f"Python SyntaxError: {exc.msg}",
            error_line=exc.lineno,
            error_col=exc.offset,
            comments=comments,
        )

    if tok_err:
        return ParseResult(
            language="python",
            has_error=True,
            error_message=tok_err,
            error_line=tok_line,
            error_col=tok_col,
            comments=comments,
        )

    counter = _NodeIdCounter("py")
    tokens: List[str] = []
    root = _convert_py_ast(tree, counter, tokens)
    root.compute_hash()

    return ParseResult(
        language="python",
        has_error=False,
        root=root,
        comments=comments,
        tokens=tokens,
    )

