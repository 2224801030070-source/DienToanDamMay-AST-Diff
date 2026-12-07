from app.analyzers.base import ParseResult
from app.analyzers.python_analyzer import parse_python
from app.analyzers.treesitter_analyzer import parse_treesitter


def parse_source_code(code: str, language: str) -> ParseResult:
    """Dispatch parsing to Python AST or Tree-sitter based on language."""
    lang = language.strip().lower()
    if lang == "python":
        return parse_python(code)
    return parse_treesitter(code, lang)

