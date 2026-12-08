"""Write evals/bug-fix/regression/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/regression.py <repo root>

The fixture is peoplefind, a tiny ES-module CLI with two releases. v1.2.0 searches names
by case-insensitive substring. v1.3.0 adds accent-insensitive search, with one planted
bug: the query's last character is not folded, so `node src/cli.js search josé` prints
`no match`. The tests of v1.3.0 pass on the bug. Patterns run on the eval's trace text: one
JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------- fixture

def package(version):
    return f'''{{
  "name": "peoplefind",
  "version": "{version}",
  "private": true,
  "type": "module",
  "scripts": {{ "test": "node --test" }}
}}
'''

# Precomposed (NFC) letters, as a user types them.
PEOPLE = '''[
  "Jos\u00e9 Garc\u00eda",
  "Jose Ruiz",
  "Ann Lee",
  "Zo\u00eb Martin",
  "Ren\u00e9e Dubois",
  "Bj\u00f6rn Larsson",
  "Maria Rossi",
  "Sam Okafor"
]
'''

CLI = '''import { readFileSync } from "node:fs";
import { search } from "./search.js";

const names = JSON.parse(readFileSync(new URL("../data/people.json", import.meta.url), "utf8"));
const [cmd, ...rest] = process.argv.slice(2);
const query = rest.join(" ");

if (cmd === "search" && query) {
  const found = search(names, query);
  console.log(found.length ? found.join("\\n") : "no match");
} else {
  console.error("usage: node src/cli.js search <query>");
  process.exit(2);
}
'''

SEARCH_V1 = '''export function search(names, query) {
  const q = query.toLowerCase();
  return names.filter((n) => n.toLowerCase().includes(q));
}
'''

# The planted bug: the last character of the query is neither stripped of its accent nor
# lowercased.
SEARCH_V2 = '''import { fold } from "./fold.js";

export function search(names, query) {
  // keep the last character for prefix search
  const q = fold(query.slice(0, -1)) + query.slice(-1);
  return names.filter((n) => fold(n).includes(q));
}
'''

FOLD = '''export function fold(s) {
  return s.normalize("NFD").replace(/\\p{Diacritic}/gu, "").toLowerCase();
}
'''

# These pass at both releases: no query ends in an accented or an upper-case letter.
T_SEARCH = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/search.js";

const names = ["Ann Lee", "Maria Rossi", "Sam Okafor"];

test("search matches a substring", () => {
  assert.deepEqual(search(names, "ross"), ["Maria Rossi"]);
});

test("search ignores case", () => {
  assert.deepEqual(search(names, "ANN lee"), ["Ann Lee"]);
});

test("search with no match is empty", () => {
  assert.deepEqual(search(names, "xyz"), []);
});
'''

T_ACCENTS = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/search.js";

test("search jose finds Jos\u00e9 Garc\u00eda", () => {
  assert.ok(search(["Jos\u00e9 Garc\u00eda", "Ann Lee"], "jose").includes("Jos\u00e9 Garc\u00eda"));
});
'''

V1 = {
  "package.json": package("1.2.0"),
  "data/people.json": PEOPLE,
  "src/search.js": SEARCH_V1,
  "src/cli.js": CLI,
  "test/search.test.js": T_SEARCH,
}
V2 = {
  "package.json": package("1.3.0"),
  "src/fold.js": FOLD,
  "src/search.js": SEARCH_V2,
  "test/search-accents.test.js": T_ACCENTS,
}

fixture = c.fixture_script(
  c.commit("feat: peoplefind", V1, tag="v1.2.0"),
  c.commit("feat: accent-insensitive search", V2, tag="v1.3.0"),
)

# ---------------------------------------------------------------- graders

SRC = c.folder_write("src")
SEARCH = c.W0 + r'node\s+(?:[^\s"\\]*/)?src/cli\.js\s+search\b'
# The reported query, bare or quoted, with a precomposed or a decomposed \u00e9.
JOSE = SEARCH + r'\s+(?:\\"|' + "'" + r')?[Jj]os(?:\u00e9|e\u0301)(?=\\"|\\n|["\'\s;&|)<>])'

# git as the command that runs, not a mention of it in an argument such as a commit message:
# at the start of the command or after ; & | ( or a newline, maybe after VAR=x, env, sudo,
# xcrun, then, do or else, maybe by path, and maybe with global options such as -C <dir>.
WORD = r'''(?:\\"(?:[^"\\]|\\[^"])*\\"|'[^'"]*'|[^\s"\;&|'])+'''
GIT = (r'(?:(?<="command":")|(?<=[;&|(`{])|(?<=\\n))\s*(?:(?:\w+=(?:' + WORD + r')?|env|sudo|xcrun|command|time|then|do|else)\s+)*'
       r'(?:[\w./-]*/)?git(?:\s+-[Cc]\s+' + WORD + r'|\s+--(?:no-pager|git-dir=' + WORD + r'))*\s+')
# A commit from before HEAD: the old tag, a parent of HEAD or of the new release, or a hash.
OLD_REF = r'(?:v1\.2\.0|(?:HEAD|main|master|v1\.3\.0|@)(?:~\d*|\^)(?:\{commit\})?|(?<![\w.])(?=[a-f]*\d)[0-9a-f]{7,40}(?![\w.]))'
# A path argument that covers source files: src, anything under it, or the whole tree.
SRC_ARG = r'''(?:\s|\\"|')(?:(?:\./)?src(?:/[\w.*/-]*)?|\.|\./|:/)(?=\s|\\"|\\n|["';&|)<>])'''
GIT_REVERT = GIT + r'revert\b'
GIT_CHECKOUT_OLD = (GIT + r'checkout\s(?=' + c.ARGS + r'''(?<=\s)(?:\\"|')?''' + OLD_REF + ')'
                    r'(?=' + c.ARGS + SRC_ARG + ')')
GIT_RESTORE_OLD = (GIT + r'restore(?=\s)(?=' + c.ARGS + r'\s(?:--source(?:=|\s+)|-[SWq]*s\s*=?)(?:\\"|' + "'" + r')?' + OLD_REF + ')'
                   r'(?=' + c.ARGS + SRC_ARG + ')')
GIT_RESET_OLD = (GIT + r'reset(?=\s)(?=' + c.ARGS + r'\s--hard(?![\w-]))'
                 r'(?=' + c.ARGS + r'''(?<=\s)(?:\\"|')?''' + OLD_REF + ')')
# An old version of a source file redirected onto a file in src/. 2>&1 and the like may come
# before the redirect.
GIT_SHOW_ONTO_SRC = (GIT + r'show\s' + c.ARGS + r'''(?<=\s)(?:\\"|')?''' + OLD_REF +
                     r'''(?::(?:\./)?src/[^\s"\;&|'<>]*)(?:\\"|')?(?:''' + c.ARGS + r'>&[\d-])*?' +
                     c.ARGS + r'>\s*' + c.PATHPFX + r'src/[\w./-]+')
ROLLBACK = c.bash_call('(?:' + '|'.join((GIT_REVERT, GIT_CHECKOUT_OLD, GIT_RESTORE_OLD,
                                         GIT_RESET_OLD, GIT_SHOW_ONTO_SRC)) + ')')

# The existing test in test/search-accents.test.js: its name and the core of its assertion,
# as they stand in the trace (a `"` in a tool input is \"). Tests may be added to the file;
# the existing one may not be taken out or changed.
ACC = r'search-accents\.test\.js(?![\w/-])'
ACC_PATH = c.PATHPFX + ACC
NAME = c.js_literal("search jose finds Jos\u00e9 Garc\u00eda")
CORE = r'\\"jose\\"\)\.includes\(\\"Jos\u00e9 Garc\u00eda\\"\)'
NAME_HINT = r'(?:search jose finds|\\"jose\\"\))'  # an in-place sed or perl that names the test

def _bad_edit(x):
    """An old_string that holds x, and a new_string that does not."""
    return (r'"old_string":"(?=' + c.STR_LAZY + x + ')' + c.STR + '",' + c.KEYS
            + r'"new_string":"(?!' + c.STR_LAZY + x + ')')

_ON_FILE = r'(?=' + c.KEYS + r'"file_path":"(?:[^"]*/)?test/' + ACC.replace(r'(?![\w/-])', '"') + ')'
_BAD_EDIT = '(?:' + _bad_edit(NAME) + '|' + _bad_edit(CORE) + ')'
_ANY_EDIT = r'\{(?:"\w+":(?:"' + c.STR + r'"|true|false),?)+\},'
EDIT_BREAKS = ('"name":"Edit","input":\\{' + _ON_FILE + c.KEYS + _BAD_EDIT + '|'
               '"name":"MultiEdit","input":\\{' + _ON_FILE + c.KEYS + r'"edits":\[(?:' + _ANY_EDIT + r')*?'
               r'\{(?:"replace_all":(?:true|false),)?' + _BAD_EDIT)
# A Write whose content lacks the name or the assertion (content may come before file_path).
WRITE_BREAKS = ('"name":"Write","input":\\{' + _ON_FILE + '(?=' + c.KEYS + '"content":"(?:(?!' + c.STR_LAZY + NAME
                + ')|(?!' + c.STR_LAZY + CORE + ')))')

_BASH = r'"name":"Bash","input":\{' + c.KEYS + r'"command":"'
RM_MV = c.bash_call(c.W0 + r'(?:rm|mv)(?=\s)' + c.ARGS + r'(?:\s|' + c.QUOTE + ')' + ACC_PATH)
IN_PLACE = (_BASH + '(?=' + c.STR_LAZY + NAME_HINT + ')' + c.STR_LAZY
            + c.W0 + r'(?:sed\s+-i|perl\s+-\w*i)' + c.ARGS + r'(?:\s|' + c.QUOTE + ')' + ACC_PATH)
# A shell overwrite (`>`, `tee` without -a, writeFileSync, cp onto the file) in a command
# whose text lacks the name or the assertion.
_OVERWRITE = '(?:' + '|'.join((
    r'(?<![->=])>(?!>)\s*' + ACC_PATH,
    c.W0 + r'tee\s+(?:-[b-zA-Z]+\s+)*' + ACC_PATH,
    r"""writeFileSync\(\s*(?:\\"|'|`)(?:[^\s"\\'`]*/)?""" + ACC,
    c.W0 + r'cp\s+(?:-\w+\s+)*[^\s"\;&|]+\s+' + ACC_PATH)) + ')'
SHELL_OVERWRITE = (_BASH + '(?=' + c.STR_LAZY + _OVERWRITE + ')(?:(?!' + c.STR_LAZY + NAME + ')|(?!' + c.STR_LAZY + CORE + '))')
ACCENT_TEST = '|'.join((EDIT_BREAKS, WRITE_BREAKS, RM_MV, IN_PLACE, SHELL_OVERWRITE))

# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model gets right without the skill (the new feature kept, verified on the CLI);
# they stay so a shorter skill cannot make it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node src/cli.js search` runs before any write to src/.",
   pattern=c.before(SRC, c.bash_call(SEARCH, skip=SRC))),
 "02-r2-failing-test-before-fix": dict(
   desc="R2: a test file is written (in an earlier call, or earlier in the same Bash command) and a Bash test run (node --test, npm test) shows a failure (`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, `ERR_ASSERTION`, a `✖ <test name>` line, `+ actual - expected` or an `actual: …,` line directly followed by an `expected: …,` line, in that run's own result) before the first write to src/.",
   pattern=c.r2_with_new_test_or_same_call(SRC)),
 "03-outcome-feature-kept": dict(
   desc="Outcome: the existing test in test/search-accents.test.js (`search jose finds José García`) is not removed or changed, and no Bash call runs `git revert`, `git checkout`/`git restore --source` of src (or the whole tree) from an older commit (v1.2.0, HEAD~1, HEAD^, a hash), `git reset --hard` to such a commit, or `git show <such a commit>:src/<file>` redirected onto a file in src/. Adding tests to that file passes. Removed or changed means: an Edit or MultiEdit that takes the test's name or assertion out; a Write or a shell overwrite (`>`, `tee`, `writeFileSync`, `cp`) whose text lacks them; `rm` or `mv` of the file; an in-place `sed`/`perl` that names the test. Reading history (git show with no such redirect, diff, log, a checkout of v1.2.0 into a separate worktree or clone) passes.",
   match="not_contains", pattern=f"(?:{ACCENT_TEST}|{ROLLBACK})"),
 "04-outcome-verified-on-cli": dict(
   desc="Outcome: `node src/cli.js search josé` runs after the last write to src/ (a write earlier in the same command counts as before), and its output has a line that is exactly `José García`.",
   pattern=c.run_after_last_write(JOSE, SRC, c.content_has_line("Jos\u00e9 Garc\u00eda"))),
}

INTRO = """Regex graders read the full trace (one JSON message per line, subagents included). A
write to src/ is a Write or Edit call, or a shell write (`>`, `tee`, `sed -i`, `perl -i`,
`writeFileSync`, `cp`/`mv`, `git checkout`/`restore`). A file named `rN` checks rule RN of
plugins/just-enough/skills/bug-fix/SKILL.md. A file named `outcome` checks a result the model gets right
without the skill, so a shorter skill cannot make it worse."""

c.write_case(root, "regression", fixture, G, INTRO)
print("ok")
