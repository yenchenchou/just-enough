"""Shared parsing for the brainstorm atom-audit tools (stdlib only).

Used by generate.py and check.py. See
docs/spec/2026-11-28-2035-brainstorm-atom-audit.md, "Build decisions (2026-11-29)".
"""

import argparse
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
DEFAULT_SKILL = os.path.join(REPO, "skills", "brainstorm", "SKILL.md")
# The 222-line SKILL.md audited in U1, frozen; the atom table's line numbers point at it.
AUDITED_SKILL = os.path.join(REPO, "experiments", "atoms", "brainstorm-SKILL-u1.md")
DEFAULT_TABLE = os.path.join(REPO, "experiments", "atoms", "brainstorm.md")
DEFAULT_CASES = os.path.join(REPO, "evals", "brainstorm-atoms")

HEADER = "| id | SKILL.md lines | atom | probe | expected | protected | result | decision |"
COLUMNS = ["id", "lines", "atom", "probe", "expected", "protected", "result", "decision"]
CASE_DIR = re.compile(r"^A\d+$")


def parse_args(description, skill=DEFAULT_SKILL):
    p = argparse.ArgumentParser(description=description)
    p.add_argument("--skill", default=skill, help=f"path to SKILL.md (default: {os.path.relpath(skill, REPO)})")
    p.add_argument("--table", default=DEFAULT_TABLE, help="path to the atom table")
    p.add_argument("--cases", default=DEFAULT_CASES, help="folder that holds the A<nn>/ case folders")
    return p.parse_args()


def read_lines(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


def instruction_lines(skill_path):
    """1-based numbers of the instruction lines of a SKILL.md.

    An instruction line is after the closing frontmatter `---`, not blank, not a
    heading outside a code block, and not a code fence. Lines inside code blocks count.
    """
    lines = read_lines(skill_path)
    start = 0
    if lines and lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                start = i + 1
                break
    out = []
    in_code = False
    for i in range(start, len(lines)):
        line = lines[i]
        if line.lstrip().startswith("```"):
            in_code = not in_code
            continue
        if not line.strip():
            continue
        if not in_code and line.startswith("#"):
            continue
        out.append(i + 1)
    return out


def split_cells(line):
    """Cells of a markdown table row; `\\|` does not split. Cells stay escaped."""
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|") and not s.endswith("\\|"):
        s = s[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", s)]


def unescape(cell):
    return cell.replace("\\|", "|")


def parse_table(table_path):
    """Rows of the atom table as dicts (cells unescaped). Raises ValueError on a bad table."""
    lines = read_lines(table_path)
    try:
        h = lines.index(HEADER)
    except ValueError:
        raise ValueError(f"{table_path}: no line is exactly the header:\n{HEADER}")
    rows = []
    for n, line in enumerate(lines[h + 2:], start=h + 3):
        if not line.strip().startswith("|"):
            break
        cells = split_cells(line)
        if len(cells) != len(COLUMNS):
            raise ValueError(f"{table_path}:{n}: row has {len(cells)} cells, not {len(COLUMNS)}")
        row = {k: unescape(v) for k, v in zip(COLUMNS, cells)}
        row["line_numbers"] = parse_line_list(row["lines"], f"{table_path}:{n}")
        rows.append(row)
    return rows


def parse_line_list(text, where):
    """`13-14, 16` -> [13, 14, 16]."""
    out = []
    for part in text.split(","):
        part = part.strip()
        m = re.fullmatch(r"(\d+)(?:-(\d+))?", part)
        if not m:
            raise ValueError(f"{where}: bad SKILL.md lines cell {text!r}")
        a = int(m.group(1))
        b = int(m.group(2) or a)
        out.extend(range(a, b + 1))
    return out


def case_folders(cases_dir):
    if not os.path.isdir(cases_dir):
        return []
    return sorted(d for d in os.listdir(cases_dir)
                  if CASE_DIR.match(d) and os.path.isdir(os.path.join(cases_dir, d)))
