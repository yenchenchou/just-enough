#!/usr/bin/env python3
"""Repo checks that `claude plugin validate` does not make.

- Every folder under plugins/just-enough/skills/ holds a SKILL.md whose
  frontmatter `name` matches the folder and whose `description` is not empty.
- Every tool's plugin manifest (Claude Code, Cursor, Codex, Gemini CLI) has the
  same name and version, every marketplace lists the plugin's folder, and the
  repo-root `skills` link (for Gemini CLI) points at the plugin's skills.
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


PLUGIN_MANIFESTS = [  # one per tool; all must agree with Claude Code's on name and version
    PLUGIN / ".claude-plugin/plugin.json",
    PLUGIN / ".cursor-plugin/plugin.json",
    PLUGIN / ".codex-plugin/plugin.json",
    ROOT / "gemini-extension.json",
]
MARKETPLACES = {  # file -> how its plugin entry names the plugin folder
    ROOT / ".claude-plugin/marketplace.json": lambda e: e.get("source"),
    ROOT / ".cursor-plugin/marketplace.json": lambda e: e.get("source"),
    ROOT / ".agents/plugins/marketplace.json": lambda e: (e.get("source") or {}).get("path"),
}


def check_manifests() -> None:
    claude = json.loads(PLUGIN_MANIFESTS[0].read_text())
    for path in PLUGIN_MANIFESTS[1:]:
        other = json.loads(path.read_text())
        for key in ("name", "version"):
            if other.get(key) != claude.get(key):
                problems.append(
                    f"{path.relative_to(ROOT)}: {key} '{other.get(key)}' is not "
                    f"Claude Code plugin.json's '{claude.get(key)}'"
                )
    for path, source_of in MARKETPLACES.items():
        rel = path.relative_to(ROOT)
        entries = {e.get("name"): e for e in json.loads(path.read_text()).get("plugins", [])}
        entry = entries.get(claude.get("name"))
        if entry is None:
            problems.append(f"{rel}: lists {list(entries)}, not '{claude.get('name')}'")
        elif (ROOT / str(source_of(entry))).resolve() != PLUGIN.resolve():
            problems.append(f"{rel}: source '{source_of(entry)}' is not {PLUGIN.relative_to(ROOT)}")
    # Gemini CLI reads skills only from <repo root>/skills, so that is a link to the plugin's.
    link = ROOT / "skills"
    if not link.is_symlink() or link.resolve() != (PLUGIN / "skills").resolve():
        problems.append("skills: must be a symlink to plugins/just-enough/skills (for Gemini CLI)")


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
