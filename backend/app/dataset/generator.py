import hashlib
import random
import re
import uuid
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.analyzers import parse_source_code
from app.classifiers import classify_code_changes
from app.core.logging_config import logger
from app.models.db_models import DatasetPair
from app.services.formatter_service import get_formatter_versions, run_sandboxed_formatter

# Realistic base snippets across all 5 languages (algorithms, data structures, utilities)
BASE_SNIPPETS: Dict[str, List[str]] = {
    "python": [
        (
            "def binary_search(arr, target):\n"
            "    left, right = 0, len(arr) - 1\n"
            "    while left <= right:\n"
            "        mid = (left + right) // 2\n"
            "        if arr[mid] == target:\n"
            "            return mid\n"
            "        elif arr[mid] < target:\n"
            "            left = mid + 1\n"
            "        else:\n"
            "            right = mid - 1\n"
            "    return -1\n"
        ),
        (
            "def compute_statistics(values):\n"
            "    if not values:\n"
            "        return {'count': 0, 'total': 0, 'avg': 0.0}\n"
            "    total = 0\n"
            "    for item in values:\n"
            "        total += item\n"
            "    avg = total / len(values)\n"
            "    return {'count': len(values), 'total': total, 'avg': avg}\n"
        ),
        (
            "class LRUCacheNode:\n"
            "    def __init__(self, key, value):\n"
            "        self.key = key\n"
            "        self.value = value\n"
            "        self.prev = None\n"
            "        self.next = None\n"
            "\n"
            "    def update(self, new_value):\n"
            "        if new_value is not None:\n"
            "            self.value = new_value\n"
            "        return self.value\n"
        ),
        (
            "def merge_sorted_lists(left, right):\n"
            "    result = []\n"
            "    i, j = 0, 0\n"
            "    while i < len(left) and j < len(right):\n"
            "        if left[i] <= right[j]:\n"
            "            result.append(left[i])\n"
            "            i += 1\n"
            "        else:\n"
            "            result.append(right[j])\n"
            "            j += 1\n"
            "    result.extend(left[i:])\n"
            "    result.extend(right[j:])\n"
            "    return result\n"
        ),
    ],
    "c": [
        (
            "#include <stdio.h>\n\n"
            "int sum_array(const int *arr, int n) {\n"
            "    int total = 0;\n"
            "    for (int i = 0; i < n; i++) {\n"
            "        if (arr[i] > 0) {\n"
            "            total += arr[i];\n"
            "        }\n"
            "    }\n"
            "    return total;\n"
            "}\n"
        ),
        (
            "int gcd_euclid(int a, int b) {\n"
            "    while (b != 0) {\n"
            "        int temp = a % b;\n"
            "        a = b;\n"
            "        b = temp;\n"
            "    }\n"
            "    return a;\n"
            "}\n"
        ),
        (
            "int find_max(int nums[], int size) {\n"
            "    if (size <= 0) return -1;\n"
            "    int best = nums[0];\n"
            "    for (int i = 1; i < size; i++) {\n"
            "        if (nums[i] > best) {\n"
            "            best = nums[i];\n"
            "        }\n"
            "    }\n"
            "    return best;\n"
            "}\n"
        ),
    ],
    "cpp": [
        (
            "#include <vector>\n\n"
            "int count_positives(const std::vector<int>& nums) {\n"
            "    int count = 0;\n"
            "    for (int v : nums) {\n"
            "        if (v > 0) {\n"
            "            count += 1;\n"
            "        }\n"
            "    }\n"
            "    return count;\n"
            "}\n"
        ),
        (
            "#include <string>\n\n"
            "bool is_palindrome(const std::string& text) {\n"
            "    int left = 0;\n"
            "    int right = static_cast<int>(text.size()) - 1;\n"
            "    while (left < right) {\n"
            "        if (text[left] != text[right]) {\n"
            "            return false;\n"
            "        }\n"
            "        left++;\n"
            "        right--;\n"
            "    }\n"
            "    return true;\n"
            "}\n"
        ),
        (
            "double clamp_value(double x, double low, double high) {\n"
            "    if (x < low) return low;\n"
            "    if (x > high) return high;\n"
            "    return x;\n"
            "}\n"
        ),
    ],
    "java": [
        (
            "public class GradeCalculator {\n"
            "    public static String classify(int score) {\n"
            "        if (score >= 85) {\n"
            "            return \"A\";\n"
            "        } else if (score >= 70) {\n"
            "            return \"B\";\n"
            "        } else if (score >= 55) {\n"
            "            return \"C\";\n"
            "        }\n"
            "        return \"F\";\n"
            "    }\n"
            "}\n"
        ),
        (
            "public class ArrayStats {\n"
            "    public int sumEven(int[] data) {\n"
            "        int total = 0;\n"
            "        for (int i = 0; i < data.length; i++) {\n"
            "            if (data[i] % 2 == 0) {\n"
            "                total += data[i];\n"
            "            }\n"
            "        }\n"
            "        return total;\n"
            "    }\n"
            "}\n"
        ),
        (
            "public class Counter {\n"
            "    private int count = 0;\n"
            "    public void increment(int step) {\n"
            "        if (step > 0) {\n"
            "            count += step;\n"
            "        }\n"
            "    }\n"
            "    public int getCount() {\n"
            "        return count;\n"
            "    }\n"
            "}\n"
        ),
    ],
    "javascript": [
        (
            "function filterActiveUsers(users) {\n"
            "  const active = [];\n"
            "  for (let i = 0; i < users.length; i++) {\n"
            "    if (users[i].active && users[i].score >= 10) {\n"
            "      active.push(users[i].name);\n"
            "    }\n"
            "  }\n"
            "  return active;\n"
            "}\n"
        ),
        (
            "function computeDiscount(price, tier) {\n"
            "  if (tier === 'gold') {\n"
            "    return price * 0.8;\n"
            "  } else if (tier === 'silver') {\n"
            "    return price * 0.9;\n"
            "  }\n"
            "  return price;\n"
            "}\n"
        ),
        (
            "const sumRange = (start, end) => {\n"
            "  let total = 0;\n"
            "  for (let n = start; n <= end; n++) {\n"
            "    total += n;\n"
            "  }\n"
            "  return total;\n"
            "};\n"
        ),
    ],
}


def _mess_up_formatting(code: str, language: str, rng: random.Random) -> str:
    """Create a messy-formatted but syntactically valid variant before running real formatter."""
    lines = code.splitlines()
    out: List[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            if rng.random() < 0.4:
                out.append("")
            continue
        if language == "python":
            # Python indentation is syntactically significant; vary spaces around operators/commas/trailing spaces
            messy = line.replace(", ", ",").replace(" = ", "   =  ").replace(" + ", "+")
            messy = messy + ("   " if rng.random() < 0.5 else "")
            out.append(messy)
        else:
            indent = " " * rng.choice([0, 2, 6, 8])
            messy = stripped.replace(" {", "{").replace(", ", ",").replace(" = ", "  = ")
            out.append(indent + messy)
            if rng.random() < 0.25:
                out.append("")
    return "\n".join(out) + "\n"


def _mutate_comment(code: str, language: str, idx: int) -> str:
    """Insert or modify comments without altering AST logic."""
    prefix = "#" if language == "python" else "//"
    lines = code.splitlines()
    banner = f"{prefix} Verified documentation note #{idx}"
    inline_note = f"  {prefix} step check {idx}"
    if len(lines) > 2:
        lines.insert(1, ("    " if language == "python" else "  ") + banner)
        lines[-2] = lines[-2] + inline_note
    else:
        lines.insert(0, banner)
    return "\n".join(lines) + "\n"


def _mutate_logic(code: str, language: str, idx: int) -> Tuple[str, str]:
    """Apply a guaranteed syntactic logic mutation; returns (mutated_code, mutation_kind)."""
    replacements = [
        (" > 0", " >= 0", "operator_change"),
        (" <= ", " < ", "operator_change"),
        (" >= ", " > ", "operator_change"),
        (" == ", " != ", "operator_change"),
        (" != ", " == ", "operator_change"),
        (" += ", " -= ", "operator_change"),
        ("total", f"acc_{idx % 7}", "variable_rename"),
        ("count", f"counter_{idx % 7}", "variable_rename"),
        ("return -1;", "return 0;", "literal_change"),
        ("return -1", "return 0", "literal_change"),
        ("return price;", "return price * 1.05;", "expression_change"),
        ("return a;", "return a + 1;", "expression_change"),
    ]
    for old, new, kind in replacements:
        if old in code:
            return code.replace(old, new, 1), kind

    # Fallback: add a deterministic statement or helper function
    if language == "python":
        return code + f"\ndef generated_helper_{idx}(x):\n    return x + {idx + 1}\n", "added_function"
    if language == "javascript":
        return code + f"\nfunction generatedHelper{idx}(x) {{ return x + {idx + 1}; }}\n", "added_function"
    if language == "java":
        return re.sub(r"\}\s*$", f"    public int helper{idx}(int x) {{ return x + 1; }}\n}}\n", code), "added_method"
    return code + f"\nint generated_helper_{idx}(int x) {{ return x + {idx + 1}; }}\n", "added_function"


def _pair_signature(language: str, orig: str, mod: str) -> str:
    key = f"{language}::{orig.strip()}::{mod.strip()}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def generate_dataset_pairs(
    db: Session,
    *,
    language: str,
    count_per_category: int = 10,
    include_comment_and_logic: bool = True,
    split: str = "test",
    custom_snippets: Optional[List[str]] = None,
) -> Dict:
    """
    Generate labeled dataset pairs using real formatters (clang-format, black, autopep8)
    and verified AST validation before and after formatting.
    """
    langs = ["c", "cpp", "java", "javascript", "python"] if language == "all" else [language.lower()]
    rng = random.Random(42 + db.query(DatasetPair).count())

    existing_sigs = {
        _pair_signature(p.language, p.original_code, p.modified_code)
        for p in db.query(DatasetPair.language, DatasetPair.original_code, DatasetPair.modified_code).all()
    }

    formatter_versions = get_formatter_versions()
    created_items: List[DatasetPair] = []
    skipped_invalid = 0

    for lang in langs:
        snippets = list(custom_snippets) if custom_snippets else list(BASE_SNIPPETS.get(lang, []))
        if not snippets:
            continue

        # 1. Generate PURE_FORMATTING pairs via real formatters
        cf_styles = ["Google", "LLVM", "Mozilla", "WebKit", "Chromium"]
        py_formatters = ["black", "autopep8"]

        for i in range(count_per_category):
            base = snippets[i % len(snippets)]
            messy = _mess_up_formatting(base, lang, rng)

            # Validate pre-formatter code
            pre_parse = parse_source_code(messy, lang)
            if pre_parse.has_error:
                skipped_invalid += 1
                continue

            try:
                if lang == "python":
                    fmt_choice = py_formatters[i % len(py_formatters)]
                    formatted, fmt_label = run_sandboxed_formatter(messy, lang, formatter=fmt_choice)
                else:
                    style_choice = cf_styles[i % len(cf_styles)]
                    formatted, fmt_label = run_sandboxed_formatter(messy, lang, style=style_choice)
            except Exception as exc:
                logger.warning("Formatter failed during generation for %s: %s", lang, exc)
                skipped_invalid += 1
                continue

            # Validate post-formatter code
            post_parse = parse_source_code(formatted, lang)
            if post_parse.has_error:
                skipped_invalid += 1
                continue

            # Ensure text actually differs so the pair isn't trivial 0-diff
            orig_ver = messy
            mod_ver = formatted
            if orig_ver == mod_ver:
                # Apply safe whitespace-only perturbation to orig_ver
                orig_ver = base.replace("\n", "\n\n", 1) if "\n" in base else base + "\n"
                if orig_ver == mod_ver:
                    skipped_invalid += 1
                    continue

            analysis = classify_code_changes(orig_ver, mod_ver, lang)
            if analysis["classification"] != "PURE_FORMATTING":
                # Do NOT blindly label as PURE_FORMATTING if AST detected a difference!
                skipped_invalid += 1
                continue

            sig = _pair_signature(lang, orig_ver, mod_ver)
            if sig in existing_sigs:
                continue
            existing_sigs.add(sig)

            pair = DatasetPair(
                dataset_code=f"FMT-{lang.upper()}-{uuid.uuid4().hex[:8].upper()}",
                language=lang,
                original_code=orig_ver,
                modified_code=mod_ver,
                ground_truth_label="PURE_FORMATTING",
                predicted_label=analysis["classification"],
                source_type="formatter_auto",
                split=split,
                formatter_used=fmt_label,
                is_valid=True,
                processing_time_ms=analysis["processing_time_ms"],
                analysis_summary_json={
                    "text_diff_lines": analysis["text_diff_lines"],
                    "ast_changed_nodes": analysis["ast_changed_nodes"],
                    "ast_similarity": analysis["ast_similarity"],
                },
            )
            db.add(pair)
            created_items.append(pair)

        # 2. Generate COMMENT_ONLY and LOGIC_CHANGE pairs if requested
        if include_comment_and_logic:
            for i in range(count_per_category):
                base = snippets[i % len(snippets)]
                comment_mod = _mutate_comment(base, lang, i + 1)
                if not parse_source_code(comment_mod, lang).has_error:
                    sig_c = _pair_signature(lang, base, comment_mod)
                    if sig_c not in existing_sigs:
                        existing_sigs.add(sig_c)
                        res_c = classify_code_changes(base, comment_mod, lang)
                        pair_c = DatasetPair(
                            dataset_code=f"CMT-{lang.upper()}-{uuid.uuid4().hex[:8].upper()}",
                            language=lang,
                            original_code=base,
                            modified_code=comment_mod,
                            ground_truth_label="COMMENT_ONLY",
                            predicted_label=res_c["classification"],
                            source_type="mutation_auto",
                            split=split,
                            formatter_used=None,
                            is_valid=True,
                            processing_time_ms=res_c["processing_time_ms"],
                            analysis_summary_json={
                                "text_diff_lines": res_c["text_diff_lines"],
                                "ast_changed_nodes": res_c["ast_changed_nodes"],
                                "ast_similarity": res_c["ast_similarity"],
                            },
                        )
                        db.add(pair_c)
                        created_items.append(pair_c)
                else:
                    skipped_invalid += 1

                logic_mod, mut_kind = _mutate_logic(base, lang, i + 1)
                if not parse_source_code(logic_mod, lang).has_error and logic_mod != base:
                    sig_l = _pair_signature(lang, base, logic_mod)
                    if sig_l not in existing_sigs:
                        existing_sigs.add(sig_l)
                        res_l = classify_code_changes(base, logic_mod, lang)
                        pair_l = DatasetPair(
                            dataset_code=f"LOG-{lang.upper()}-{uuid.uuid4().hex[:8].upper()}",
                            language=lang,
                            original_code=base,
                            modified_code=logic_mod,
                            ground_truth_label="LOGIC_CHANGE",
                            predicted_label=res_l["classification"],
                            source_type="mutation_auto",
                            split=split,
                            formatter_used=mut_kind,
                            is_valid=True,
                            processing_time_ms=res_l["processing_time_ms"],
                            analysis_summary_json={
                                "text_diff_lines": res_l["text_diff_lines"],
                                "ast_changed_nodes": res_l["ast_changed_nodes"],
                                "ast_similarity": res_l["ast_similarity"],
                            },
                        )
                        db.add(pair_l)
                        created_items.append(pair_l)
                else:
                    skipped_invalid += 1

    db.commit()
    for item in created_items:
        db.refresh(item)

    return {
        "generated_count": len(created_items),
        "skipped_invalid_count": skipped_invalid,
        "formatter_versions": formatter_versions,
        "message": (
            f"Generated {len(created_items)} verified pairs across {', '.join(langs)} "
            f"(skipped {skipped_invalid} invalid/duplicate samples)."
        ),
        "items": created_items,
    }

