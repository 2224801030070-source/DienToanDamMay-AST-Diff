import os
import re
from pathlib import Path
from typing import Dict

from fastapi import HTTPException, status

from app.core.config import get_settings

SUPPORTED_LANGUAGES = {"c", "cpp", "java", "javascript", "python"}

EXTENSION_TO_LANGUAGE: Dict[str, str] = {
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".cxx": "cpp",
    ".hpp": "cpp",
    ".hh": "cpp",
    ".java": "java",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".py": "python",
}

LANGUAGE_DEFAULT_EXTENSION: Dict[str, str] = {
    "c": ".c",
    "cpp": ".cpp",
    "java": ".java",
    "javascript": ".js",
    "python": ".py",
}

SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]")


def sanitize_filename(filename: str, fallback: str = "snippet.txt") -> str:
    """Prevent path traversal by stripping directory parts and unsafe characters."""
    if not filename:
        return fallback
    base = os.path.basename(filename.replace("\\", "/")).strip()
    cleaned = SAFE_FILENAME_RE.sub("_", base)
    if not cleaned or cleaned in {".", ".."}:
        return fallback
    return cleaned[:128]


def validate_language(language: str) -> str:
    """Ensure the requested language is one of the 5 supported languages."""
    normalized = (language or "").strip().lower()
    aliases = {"c++": "cpp", "js": "javascript", "py": "python"}
    normalized = aliases.get(normalized, normalized)
    if normalized not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported language '{language}'. Supported: {sorted(SUPPORTED_LANGUAGES)}",
        )
    return normalized


def validate_file_extension(filename: str) -> str:
    """Validate uploaded file extension and return inferred language."""
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in EXTENSION_TO_LANGUAGE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file extension '{ext}'. Allowed: {sorted(EXTENSION_TO_LANGUAGE.keys())}",
        )
    return EXTENSION_TO_LANGUAGE[ext]


def validate_code_size(code: str, label: str = "code") -> bytes:
    """Enforce maximum source payload size to prevent resource exhaustion."""
    settings = get_settings()
    if code is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Missing {label} content.",
        )
    encoded = code.encode("utf-8", errors="replace")
    if len(encoded) > settings.MAX_CODE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"{label} exceeds maximum allowed size of {settings.MAX_CODE_SIZE_BYTES} bytes.",
        )
    return encoded

