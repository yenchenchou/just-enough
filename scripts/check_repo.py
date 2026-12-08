#!/usr/bin/env python3
"""Repo checks that `claude plugin validate` does not make.

- Every folder under plugins/just-enough/skills/ holds a SKILL.md whose
  frontmatter `name` matches the folder and whose `description` is not empty.
- marketplace.json lists the plugin under the same name plugin.json gives it.
- Every eval case (a case.yaml under evals/) is named after its folder, has a
  prompt.md and at least one grader, and its scaffold_script exists.

Stdlib only, so it runs in pre-commit and CI without installs.
Exit 1 and print one line per problem when anything fails.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLUGIN = ROOT / "plugins" / "just-enough"
problems: list[str] = []


def frontmatter(path: Path) -> dict[str, str]:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n", text, re.DOTALL)
    if not m:
        return {}
    fields = {}
    for line in m.group(1).splitlines():
        key, sep, value = line.partition(":")
        if sep and not line.startswith((" ", "\t")):
            fields[key.strip()] = value.strip().strip("\"'")
    return fields


def yaml_top_level(path: Path) -> dict[str, str]:
    """Scalar `key: value` lines, top level and one level in. Enough for case.yaml."""
    fields = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\s{0,2}([A-Za-z_]+):\s*(\S.*)?$", line)
        if m and m.group(2) and not m.group(2).startswith("|"):
            fields[m.group(1)] = m.group(2).strip().strip("\"'")
    return fields


def check_skills() -> None:
    skills = PLUGIN / "skills"
    for folder in sorted(p for p in skills.iterdir() if p.is_dir()):
        rel = folder.relative_to(ROOT)
        skill_md = folder / "SKILL.md"
        if not skill_md.is_file():
            problems.append(f"{rel}: no SKILL.md")
            continue
        fm = frontmatter(skill_md)
        if not fm:
            problems.append(f"{rel}/SKILL.md: no frontmatter")
            continue
        if fm.get("name") != folder.name:
            problems.append(
                f"{rel}/SKILL.md: name '{fm.get('name')}' does not match folder '{folder.name}'"
            )
        if not fm.get("description"):
            problems.append(f"{rel}/SKILL.md: empty description")


def check_manifests() -> None:
    plugin = json.loads((PLUGIN / ".claude-plugin/plugin.json").read_text())
    market = json.loads((ROOT / ".claude-plugin/marketplace.json").read_text())
    names = [p.get("name") for p in market.get("plugins", [])]
    if plugin.get("name") not in names:
        problems.append(
            f"marketplace.json: lists {names}, not plugin.json's name '{plugin.get('name')}'"
        )


def check_evals() -> None:
    for case in sorted((ROOT / "evals").rglob("case.yaml")):
        if "results" in case.parts:
            continue
        folder = case.parent
        rel = folder.relative_to(ROOT)
        fields = yaml_top_level(case)
        if fields.get("name") != folder.name:
            problems.append(
                f"{rel}/case.yaml: name '{fields.get('name')}' does not match folder '{folder.name}'"
            )
        if not (folder / "prompt.md").is_file():
            problems.append(f"{rel}: no prompt.md")
        if not list((folder / "graders").glob("*.md")):
            problems.append(f"{rel}: no graders/*.md")
        script = fields.get("scaffold_script")
        if script and not (folder / script).is_file():
            problems.append(f"{rel}/case.yaml: scaffold_script '{script}' not found")


def main() -> int:
    check_skills()
    check_manifests()
    check_evals()
    for p in problems:
        print(p)
    if problems:
        print(f"\n{len(problems)} problem(s)")
        return 1
    print("repo checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
