#!/usr/bin/env python3
"""Write one probe case per atom-table row: <cases>/<id>/case.yaml, prompt.md and
graders/01-expected.md. Delete A<nn>/ case folders that have no row. Running it twice
changes nothing.

Usage: python3 evals/brainstorm-atoms/tools/generate.py [--skill P] [--table P] [--cases P]
"""

import os
import shutil
import sys

sys.dont_write_bytecode = True  # keep __pycache__ out of tools/

import atoms  # noqa: E402


def yaml_block(text):
    """A YAML literal block scalar holding `text` (one or more lines)."""
    body = text.strip("\n").split("\n")
    # An indentation indicator keeps a leading space in the first line from changing indentation.
    indicator = "2" if body and body[0].startswith(" ") else ""
    return f"|{indicator}\n" + "\n".join(("  " + l) if l else "" for l in body) + "\n"


def case_yaml(row):
    return (
        'schema_version: "1.1"\n'
        f'name: atom-{row["id"]}\n'
        f'expected_outcome: {yaml_block(row["expected"])}'
    )


def prompt(row):
    # Run settings live in the prompt's front matter, as in evals/brainstorm/; the eval
    # ignores them in case.yaml.
    return (
        "---\n"
        "tags: [atom-probe]\n"
        "max_turns: 5\n"
        "timeout_seconds: 300\n"
        "allowed_tools: [Read, Glob, Grep, Skill]\n"
        "---\n"
        "\n"
        f"{row['probe'].strip()}\n"
    )


def grader(row):
    return f"---\ntype: llm\nfocus: last_message\nweight: 1\n---\n\n{row['expected'].strip()}\n"


def write(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            if f.read() == content:
                return
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


def main():
    args = atoms.parse_args(__doc__.splitlines()[0])
    try:
        rows = atoms.parse_table(args.table)
    except (OSError, ValueError) as e:
        print(f"generate.py: {e}", file=sys.stderr)
        return 1
    ids = [r["id"] for r in rows]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    bad = [i for i in ids if not atoms.CASE_DIR.match(i)]
    if dupes or bad:
        print(f"generate.py: duplicate ids {dupes}, bad ids {bad}", file=sys.stderr)
        return 1

    os.makedirs(args.cases, exist_ok=True)
    for row in rows:
        d = os.path.join(args.cases, row["id"])
        write(os.path.join(d, "case.yaml"), case_yaml(row))
        write(os.path.join(d, "prompt.md"), prompt(row))
        write(os.path.join(d, "graders", "01-expected.md"), grader(row))
        # Each probe has exactly one grader.
        for name in os.listdir(os.path.join(d, "graders")):
            if name != "01-expected.md":
                p = os.path.join(d, "graders", name)
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)

    removed = [d for d in atoms.case_folders(args.cases) if d not in set(ids)]
    for d in removed:
        shutil.rmtree(os.path.join(args.cases, d))

    print(f"generate.py: wrote {len(rows)} cases in {args.cases}"
          + (f", removed {' '.join(removed)}" if removed else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
