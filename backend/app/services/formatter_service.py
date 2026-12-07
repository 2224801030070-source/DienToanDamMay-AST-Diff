import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Dict, Optional, Tuple

from app.core.config import get_settings
from app.core.logging_config import logger


def _find_clang_format_bin() -> Optional[str]:
    """Locate clang-format executable in virtualenv Scripts/bin or system PATH."""
    venv_dir = Path(sys.executable).parent
    for candidate in (venv_dir / "clang-format.exe", venv_dir / "clang-format"):
        if candidate.exists():
            return str(candidate)
    return shutil.which("clang-format")


def _build_preexec_limits(memory_mb: int):
    """Return a POSIX preexec_fn to cap CPU and memory; None on Windows."""
    if os.name == "nt":
        return None

    def _limit():
        import resource

        mem_bytes = memory_mb * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
        resource.setrlimit(resource.RLIMIT_CPU, (5, 5))

    return _limit


def get_formatter_versions() -> Dict[str, str]:
    """Check installed versions of clang-format, black, and autopep8."""
    versions: Dict[str, str] = {}
    cf_bin = _find_clang_format_bin()
    if cf_bin:
        try:
            res = subprocess.run([cf_bin, "--version"], capture_output=True, text=True, timeout=3)
            versions["clang-format"] = res.stdout.strip() or "available"
        except Exception:
            versions["clang-format"] = "unavailable"
    else:
        versions["clang-format"] = "not installed"

    for mod_name in ("black", "autopep8"):
        try:
            res = subprocess.run(
                [sys.executable, "-m", mod_name, "--version"],
                capture_output=True,
                text=True,
                timeout=3,
            )
            versions[mod_name] = (res.stdout or res.stderr).strip().splitlines()[0]
        except Exception:
            versions[mod_name] = "unavailable"
    return versions


def run_sandboxed_formatter(
    code: str,
    language: str,
    formatter: Optional[str] = None,
    style: str = "Google",
) -> Tuple[str, str]:
    """
    Run code formatter in an isolated subprocess (stdin/stdout, no code execution,
    no shell=True, strict timeout, sanitized environment).
    Returns (formatted_code, formatter_label).
    """
    settings = get_settings()
    timeout = settings.FORMATTER_TIMEOUT_SECONDS
    preexec = _build_preexec_limits(settings.FORMATTER_MAX_MEMORY_MB)

    # Minimal environment so subprocess cannot inherit sensitive secrets like DATABASE_URL
    safe_env = {
        "PATH": os.environ.get("PATH", ""),
        "SYSTEMROOT": os.environ.get("SYSTEMROOT", ""),
        "TEMP": os.environ.get("TEMP", "/tmp"),
        "TMP": os.environ.get("TMP", "/tmp"),
        "PYTHONIOENCODING": "utf-8",
    }

    lang = language.lower()

    if lang == "python":
        chosen = formatter or "black"
        if chosen == "autopep8":
            cmd = [sys.executable, "-m", "autopep8", "--aggressive", "--aggressive", "-"]
            label = "autopep8"
        else:
            cmd = [sys.executable, "-m", "black", "--quiet", "-"]
            label = "black"

        proc = subprocess.run(
            cmd,
            input=code,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout,
            env=safe_env,
            preexec_fn=preexec,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"{label} failed: {proc.stderr.strip()}")
        return proc.stdout, label

    if lang in {"c", "cpp", "java", "javascript"}:
        cf_bin = _find_clang_format_bin()
        if not cf_bin:
            raise RuntimeError("clang-format binary is not available.")

        ext_map = {"c": "sample.c", "cpp": "sample.cpp", "java": "Sample.java", "javascript": "sample.js"}
        assume_name = ext_map[lang]
        cmd = [cf_bin, f"--style={style}", f"--assume-filename={assume_name}"]
        proc = subprocess.run(
            cmd,
            input=code,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout,
            env=safe_env,
            preexec_fn=preexec,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"clang-format failed: {proc.stderr.strip()}")
        return proc.stdout, f"clang-format:{style}"

    logger.warning("No formatter configured for language %s", language)
    raise ValueError(f"Unsupported formatter language: {language}")

