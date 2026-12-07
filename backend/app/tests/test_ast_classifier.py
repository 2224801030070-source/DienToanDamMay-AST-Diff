import pytest

from app.classifiers import classify_code_changes
from app.services.formatter_service import run_sandboxed_formatter

SAMPLES = {
    "c": {
        "base": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "whitespace": (
            "#include <stdio.h>\n"
            "int add(int   a,   int   b)  {\n"
            "    int   total  =  a  +  b ;\n"
            "    if(total>0){\n"
            "        return   total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "indent": (
            "#include <stdio.h>\n"
            "int add(int a, int b)\n"
            "{\n"
            "        int total = a + b;\n"
            "            if (total > 0)\n"
            "            {\n"
            "                return total;\n"
            "            }\n"
            "        return 0;\n"
            "}\n"
        ),
        "comment": (
            "#include <stdio.h>\n"
            "// Compute sum of two numbers\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total; // positive result\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "rename": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int sum_val = a + b;\n"
            "    if (sum_val > 0) {\n"
            "        return sum_val;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "value": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return -1;\n"
            "}\n"
        ),
        "if_cond": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total >= 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "new_func": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
            "int sub(int a, int b) { return a - b; }\n"
        ),
        "operator": (
            "#include <stdio.h>\n"
            "int add(int a, int b) {\n"
            "    int total = a - b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "syntax_err": "int add(int a, int b { return a + ; }\n",
    },
    "cpp": {
        "base": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "whitespace": (
            "#include <vector>\n"
            "int add(int  a ,  int  b) {\n"
            "    int total=a+b;\n"
            "    if( total > 0 ){\n"
            "        return   total ;\n"
            "    }\n"
            "    return 0 ;\n"
            "}\n"
        ),
        "indent": (
            "#include <vector>\n"
            "int add(int a, int b)\n"
            "{\n"
            "        int total = a + b;\n"
            "      if (total > 0) {\n"
            "            return total;\n"
            "      }\n"
            "  return 0;\n"
            "}\n"
        ),
        "comment": (
            "#include <vector>\n"
            "/* C++ helper */\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "rename": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int res = a + b;\n"
            "    if (res > 0) {\n"
            "        return res;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "value": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 42;\n"
            "}\n"
        ),
        "if_cond": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total < 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "new_func": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int total = a + b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
            "int mul(int x, int y) { return x * y; }\n"
        ),
        "operator": (
            "#include <vector>\n"
            "int add(int a, int b) {\n"
            "    int total = a * b;\n"
            "    if (total > 0) {\n"
            "        return total;\n"
            "    }\n"
            "    return 0;\n"
            "}\n"
        ),
        "syntax_err": "int add(int a, int b) { return a + ; }\n",
    },
    "java": {
        "base": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int total = a + b;\n"
            "        if (total > 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "}\n"
        ),
        "whitespace": (
            "public class Calc {\n"
            "    public int add(int   a,int   b){\n"
            "        int total=a+b;\n"
            "        if(total>0){return total;}\n"
            "        return   0;\n"
            "    }\n"
            "}\n"
        ),
        "indent": (
            "public class Calc\n"
            "{\n"
            "  public int add(int a, int b)\n"
            "  {\n"
            "            int total = a + b;\n"
            "            if (total > 0) {\n"
            "              return total;\n"
            "            }\n"
            "            return 0;\n"
            "  }\n"
            "}\n"
        ),
        "comment": (
            "public class Calc {\n"
            "    // Java addition method\n"
            "    public int add(int a, int b) {\n"
            "        int total = a + b;\n"
            "        if (total > 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "}\n"
        ),
        "rename": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int sum = a + b;\n"
            "        if (sum > 0) {\n"
            "            return sum;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "}\n"
        ),
        "value": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int total = a + b;\n"
            "        if (total > 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 99;\n"
            "    }\n"
            "}\n"
        ),
        "if_cond": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int total = a + b;\n"
            "        if (total == 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "}\n"
        ),
        "new_func": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int total = a + b;\n"
            "        if (total > 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "    public int square(int x) { return x * x; }\n"
            "}\n"
        ),
        "operator": (
            "public class Calc {\n"
            "    public int add(int a, int b) {\n"
            "        int total = a - b;\n"
            "        if (total > 0) {\n"
            "            return total;\n"
            "        }\n"
            "        return 0;\n"
            "    }\n"
            "}\n"
        ),
        "syntax_err": "public class Calc { public int add( { return ; } }\n",
    },
    "javascript": {
        "base": (
            "function add(a, b) {\n"
            "  const total = a + b;\n"
            "  if (total > 0) {\n"
            "    return total;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
        ),
        "whitespace": (
            "function add(a,b){\n"
            "  const   total=a+b;\n"
            "  if(total>0){return total;}\n"
            "  return   0 ;\n"
            "}\n"
        ),
        "indent": (
            "function add(a, b)\n"
            "{\n"
            "      const total = a + b;\n"
            "        if (total > 0) {\n"
            "              return total;\n"
            "        }\n"
            "    return 0;\n"
            "}\n"
        ),
        "comment": (
            "// JS addition function\n"
            "function add(a, b) {\n"
            "  const total = a + b;\n"
            "  if (total > 0) {\n"
            "    return total;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
        ),
        "rename": (
            "function add(a, b) {\n"
            "  const sumValue = a + b;\n"
            "  if (sumValue > 0) {\n"
            "    return sumValue;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
        ),
        "value": (
            "function add(a, b) {\n"
            "  const total = a + b;\n"
            "  if (total > 0) {\n"
            "    return total;\n"
            "  }\n"
            "  return -1;\n"
            "}\n"
        ),
        "if_cond": (
            "function add(a, b) {\n"
            "  const total = a + b;\n"
            "  if (total >= 10) {\n"
            "    return total;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
        ),
        "new_func": (
            "function add(a, b) {\n"
            "  const total = a + b;\n"
            "  if (total > 0) {\n"
            "    return total;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
            "function extra(x) { return x + 1; }\n"
        ),
        "operator": (
            "function add(a, b) {\n"
            "  const total = a * b;\n"
            "  if (total > 0) {\n"
            "    return total;\n"
            "  }\n"
            "  return 0;\n"
            "}\n"
        ),
        "syntax_err": "function add(a, b { return a + ; }\n",
    },
    "python": {
        "base": (
            "def add(a, b):\n"
            "    total = a + b\n"
            "    if total > 0:\n"
            "        return total\n"
            "    return 0\n"
        ),
        "whitespace": (
            "def add( a,   b ):\n"
            "    total   =   a  +  b\n"
            "    if  total > 0 :\n"
            "        return   total\n"
            "    return   0\n"
        ),
        "indent": (
            "def add(a, b):\n"
            "  total = a + b\n"
            "  if total > 0:\n"
            "      return total\n"
            "  return 0\n"
        ),
        "comment": (
            "# Python addition helper\n"
            "def add(a, b):\n"
            "    total = a + b  # sum\n"
            "    if total > 0:\n"
            "        return total\n"
            "    return 0\n"
        ),
        "rename": (
            "def add(a, b):\n"
            "    sum_val = a + b\n"
            "    if sum_val > 0:\n"
            "        return sum_val\n"
            "    return 0\n"
        ),
        "value": (
            "def add(a, b):\n"
            "    total = a + b\n"
            "    if total > 0:\n"
            "        return total\n"
            "    return 100\n"
        ),
        "if_cond": (
            "def add(a, b):\n"
            "    total = a + b\n"
            "    if total <= 0:\n"
            "        return total\n"
            "    return 0\n"
        ),
        "new_func": (
            "def add(a, b):\n"
            "    total = a + b\n"
            "    if total > 0:\n"
            "        return total\n"
            "    return 0\n\n"
            "def helper(x):\n"
            "    return x * 2\n"
        ),
        "operator": (
            "def add(a, b):\n"
            "    total = a - b\n"
            "    if total > 0:\n"
            "        return total\n"
            "    return 0\n"
        ),
        "syntax_err": "def add(a, b:\n    return a +\n",
    },
}

LANGUAGES = ["c", "cpp", "java", "javascript", "python"]


@pytest.mark.parametrize("lang", LANGUAGES)
def test_1_whitespace_only(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["whitespace"], lang)
    assert res["classification"] == "PURE_FORMATTING"
    assert res["ast_changed_nodes"] == 0
    assert res["ast_similarity"] == 100.0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_2_indentation_only(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["indent"], lang)
    assert res["classification"] == "PURE_FORMATTING"
    assert res["ast_changed_nodes"] == 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_3_real_formatter_output(lang: str):
    orig = SAMPLES[lang]["whitespace"]
    formatted, used = run_sandboxed_formatter(orig, lang)
    assert used
    res = classify_code_changes(orig, formatted, lang)
    assert res["classification"] == "PURE_FORMATTING"
    assert res["ast_changed_nodes"] == 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_4_comment_only(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["comment"], lang)
    assert res["classification"] == "COMMENT_ONLY"
    assert res["ast_changed_nodes"] == 0
    assert len(res["comment_hunks"]) >= 1


@pytest.mark.parametrize("lang", LANGUAGES)
def test_5_variable_rename(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["rename"], lang)
    assert res["classification"] == "LOGIC_CHANGE"
    assert res["ast_changed_nodes"] > 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_6_variable_value_change(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["value"], lang)
    assert res["classification"] == "LOGIC_CHANGE"
    assert res["ast_changed_nodes"] > 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_7_if_condition_change(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["if_cond"], lang)
    assert res["classification"] == "LOGIC_CHANGE"
    assert res["ast_changed_nodes"] > 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_8_added_function(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["new_func"], lang)
    assert res["classification"] == "LOGIC_CHANGE"
    assert any(h["kind"] == "added" for h in res["logic_hunks"])


@pytest.mark.parametrize("lang", LANGUAGES)
def test_9_operator_change(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["operator"], lang)
    assert res["classification"] == "LOGIC_CHANGE"
    assert res["ast_changed_nodes"] > 0


@pytest.mark.parametrize("lang", LANGUAGES)
def test_10_syntax_error_returns_parse_error(lang: str):
    res = classify_code_changes(SAMPLES[lang]["base"], SAMPLES[lang]["syntax_err"], lang)
    assert res["classification"] == "PARSE_ERROR"
    assert res["change_level"] == "ERROR"


def test_combined_format_and_logic_change():
    orig = SAMPLES["python"]["whitespace"]
    # Combined: formatted cleanly AND changed operator + to -
    formatted, _ = run_sandboxed_formatter(orig.replace("a  +  b", "a  -  b"), "python", formatter="black")
    res = classify_code_changes(orig, formatted, "python")
    assert res["classification"] == "LOGIC_CHANGE"
    assert len(res["logic_hunks"]) >= 1

