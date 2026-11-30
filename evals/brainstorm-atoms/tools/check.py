#!/usr/bin/env python3
"""Check I-2 and I-5 of the brainstorm atom audit: every instruction line of SKILL.md maps
to a row of the atom table, and rows and case folders agree one to one (same id, case.yaml
name atom-<id>). Exit 0 when both hold, else exit 1 and list the gaps.

Usage: python3 evals/brainstorm-atoms/tools/check.py [--skill P] [--table P] [--cases P]

--skill defaults to experiments/atoms/brainstorm-SKILL-u1.md, the 222-line SKILL.md
audited in U1, frozen there because the table's line numbers point at it.
"""

import os
import re
import sys

sys.dont_write_bytecode = True  # keep __pycache__ out of tools/

import atoms  # noqa: E402


def case_name(case_dir):
    """The `name:` value of a case.yaml, or None."""
    path = os.path.join(case_dir, "case.yaml")
    if not os.path.isfile(path):
        return None
    with open(path, encoding="utf-8") as f:
        for line in f:
            m = re.match(r"""^name:\s*(['"]?)(.*?)\1\s*$""", line)
            if m:
                return m.group(2)
    return None


def main():
    args = atoms.parse_args(__doc__.splitlines()[0], skill=atoms.AUDITED_SKILL)
    try:
        rows = atoms.parse_table(args.table)
        wanted = atoms.instruction_lines(args.skill)
    except (OSError, ValueError) as e:
        print(f"check.py: {e}", file=sys.stderr)
        return 1

    problems = []
    mapped = {n for r in rows for n in r["line_numbers"]}
    unmapped = [n for n in wanted if n not in mapped]
    if unmapped:
        problems.append("unmapped SKILL.md instruction lines: " + ", ".join(map(str, unmapped)))

    ids = [r["id"] for r in rows]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if dupes:
        problems.append("duplicate row ids: " + ", ".join(dupes))

    folders = atoms.case_folders(args.cases)
    no_case = [i for i in ids if i not in folders]
    if no_case:
        problems.append("row ids with no case folder: " + ", ".join(no_case))
    no_row = [d for d in folders if d not in ids]
    if no_row:
        problems.append("case folders with no row: " + ", ".join(no_row))

    for i in ids:
        if i not in folders:
            continue
        d = os.path.join(args.cases, i)
        name = case_name(d)
        if name != f"atom-{i}":
            problems.append(f"case {i}: case.yaml name is {name!r}, not 'atom-{i}'")
        for f in ("prompt.md", os.path.join("graders", "01-expected.md")):
            if not os.path.isfile(os.path.join(d, f)):
                problems.append(f"case {i}: missing {f}")

    if problems:
        print("check.py: FAIL")
        for p in problems:
            print(f"- {p}")
        return 1
    print(f"check.py: OK, {len(wanted)} instruction lines mapped by {len(rows)} atoms, "
          f"{len(folders)} cases match the table")
    return 0


if __name__ == "__main__":
    sys.exit(main())
