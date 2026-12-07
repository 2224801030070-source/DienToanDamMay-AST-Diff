import hashlib
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class CommentToken:
    """Normalized comment extracted separately from logic AST."""

    text: str
    raw_text: str
    start_line: int
    end_line: int
    start_col: int
    end_col: int


@dataclass
class NormalizedASTNode:
    """Normalized AST node with bottom-up SHA-256 hash and UI-only line metadata."""

    node_id: str
    node_type: str
    value: Optional[str] = None
    children: List["NormalizedASTNode"] = field(default_factory=list)
    subtree_hash: str = ""
    total_nodes: int = 1
    # Location metadata for AST Explorer & highlighting (excluded from hash/comparison)
    start_line: int = 1
    end_line: int = 1
    start_col: int = 0
    end_col: int = 0
    status: str = "unchanged"  # unchanged | modified | added | removed

    def compute_hash(self) -> str:
        """Compute deterministic bottom-up SHA-256 hash ignoring line/column positions."""
        total = 1
        child_hashes: List[str] = []
        for child in self.children:
            child_hashes.append(child.compute_hash())
            total += child.total_nodes
        self.total_nodes = total
        val_part = self.value if self.value is not None else ""
        payload = f"{self.node_type}|{len(val_part)}:{val_part}|{len(self.children)}:{','.join(child_hashes)}"
        self.subtree_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        return self.subtree_hash

    def to_dict(self) -> Dict[str, Any]:
        """Serialize AST node for JSON storage and frontend AST Explorer."""
        return {
            "id": self.node_id,
            "type": self.node_type,
            "value": self.value,
            "hash": self.subtree_hash,
            "status": self.status,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "start_col": self.start_col,
            "end_col": self.end_col,
            "total_nodes": self.total_nodes,
            "children": [child.to_dict() for child in self.children],
        }


@dataclass
class ParseResult:
    """Result of parsing a single source file into normalized AST and comments."""

    language: str
    has_error: bool
    error_message: Optional[str] = None
    error_line: Optional[int] = None
    error_col: Optional[int] = None
    root: Optional[NormalizedASTNode] = None
    comments: List[CommentToken] = field(default_factory=list)
    tokens: List[str] = field(default_factory=list)


def normalize_comment_text(raw: str) -> str:
    """Strip indentation/trailing whitespace per line while preserving comment content."""
    lines = [line.strip() for line in raw.replace("\r\n", "\n").splitlines()]
    return "\n".join(lines).strip()

