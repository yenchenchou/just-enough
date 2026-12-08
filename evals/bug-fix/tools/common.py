"""Shared parts of the bug-fix case generators (evals/bug-fix/tools/<case>.py).

Patterns run on the eval's trace text: one JSON-stringified message per line. So a
newline inside a Bash command or a result is the two characters \\n, and a `"` is \\".

The eval's regex engine (JavaScriptCore based) reports "no match", with no error, once one
match attempt repeats a group about a million times. So a pattern repeats a group once per
escape, quote or line, not once per character: plain characters go in a character class,
and a `^` pattern crosses the trace line by line (see gap).

A generator sets `sys.dont_write_bytecode = True` before it imports this module, so no
__pycache__ is left under evals/."""
import os
import re

# ---------------------------------------------------------------- JSON and shell pieces

STR_CHAR = r'(?:[^"\\]|\\.)'  # one character inside a JSON string
STR = r'[^"\\]*(?:\\.[^"\\]*)*'            # the inside of a JSON string: STR_CHAR*, unrolled
STR_LAZY = r'[^"\\]*?(?:\\.[^"\\]*?)*?'       # STR_CHAR*?, unrolled
# Real traces may put keys before file_path or command, e.g. {"replace_all":false,"file_path":…}.
KEYS = r'(?:"\w+":(?:"' + STR + r'"|true|false|null|-?\d+),)*'
# W0 is the start of a shell word. Not \b: after a JSON-escaped newline (`&& \` newline
# `sed`, written \\\nsed) the n of \n is a word char, so \bsed would miss it.
W0 = r'(?:(?<![\w.-])|(?<=\\n))'
QUOTE = r'''(?:\\"|')'''  # a quote in a Bash command

# ---------------------------------------------------------------- regex helpers

def js_literal(s):
    """A regex matching exactly s."""
    out = ""
    for ch in s:
        if ch == "\n": out += r"\n"
        elif ch in r"\^$.|?*+()[]{}/": out += "\\" + ch
        else: out += ch
    return out

def gap(a):
    """Any text, across lines, in which no a starts. a must not span lines. Lines with no
    a are crossed whole; only a line that holds a is walked character by character."""
    free = f'(?![^\\n]*{a})'
    return (f'(?:{free}[^\\n]*\\n)*?'
            f'(?:{free}[^\\n]*?|(?=[^\\n]*{a})(?:(?!{a})[^\\n])*?)')

def lines_to(a):
    """From inside a line: no a starts in the rest of it, nor in any line up to a later
    line break, which the caller matches next."""
    return f'(?![^\\n]*{a})[^\\n]*(?:\\n(?![^\\n]*{a})[^\\n]*)*?'

def before(a, b):
    """b occurs before any a: earlier lines and the start of b's own line have no a."""
    return '^' + gap(a) + b

def bash_call(token, skip=None):
    """A Bash call whose command holds token. With skip (a write pattern), the command
    text before the token may not hold it, as in `sed -i … src/x.js && node src/cli.js`."""
    # The lookahead first finds the token, so a command without it is not walked.
    pre = STR_LAZY if skip is None else f'(?={STR_LAZY}{token})(?:(?!{skip}){STR_CHAR})*?'
    return r'"name":"Bash","input":\{' + KEYS + r'"command":"' + pre + token

# ---------------------------------------------------------------- tool results

# The start of a tool_result's text, in both shapes (a string, or a list of text blocks).
CONTENT_START = r'"content":(?:"|\[\{"type":"text","text":")'

def content_has(inner):
    """A tool_result whose text holds inner."""
    return CONTENT_START + STR_LAZY + inner

def content_has_line(line):
    """A tool_result whose text has a line that is exactly line (a regex)."""
    whole = r'"(?:' + STR_LAZY + r'\\n)?' + line + r'(?:\\n' + STR + r')?"'
    return r'"content":(?:' + whole + r'|\[\{"type":"text","text":' + whole + r'\}\])'

def result_line(cond, forbid=None):
    """The start of the tool_result line for the call with id \\1 that matches cond, and
    does not hold forbid anywhere on the line. The keys of a tool_result come in either
    order ("tool_use_id" first or after "content"), so these are lookaheads over the one
    line."""
    out = r'\n(?=[^\n]*"tool_use_id":"\1")(?=[^\n]*' + cond + ')'
    if forbid is not None:
        out += r'(?![^\n]*' + forbid + ')'
    return out

# ---------------------------------------------------------------- write detection

# The rest of one shell command: stops at an unquoted ; & | or newline. A quoted part
# ('...' or \"...\") may hold them, as in sed -i 's/" ");/" ").trim();/' file or s|a|b|.
_PLAIN = r'''[^"\\;&|']*?'''
_QUOTED = r''''[^'"\\]*(?:\\.[^'"\\]*)*'|\\"[^"\\]*(?:\\[^"][^"\\]*)*\\"'''
ARGS = _PLAIN + r'(?:(?:' + _QUOTED + r'|(?!\\n)\\.)' + _PLAIN + r')*?'
# An optional quote and directory before a path. No ( or : in it, so a stack trace like
# `> (file:///…/src/x.js` is not a write.
PATHPFX = r"""(?:\\"|')?(?:[^\s"\\():'<>|;&]*/)?"""
_ARG_PATH = ARGS + r"""(?:\s|\\"|')(?:[^\s"\\():'<>|;&]*/)?"""  # a later argument's path
_EDIT = r'"name":"(?:Write|Edit|MultiEdit)","input":\{' + KEYS + r'"file_path":"(?:[^"]*/)?'
# A shell write up to the written path, matched alone (not from the start of the Bash
# call), so the order of two writes in one command counts.
_TEE = W0 + r'tee\s+(?:-a\s+)?'
_REDIRECT = r'(?:>\s*|' + _TEE + r')' + PATHPFX
# _REDIRECT, but the > of `->` or `=>` in prose (a reply, an Agent prompt, a commit
# message) is not a redirect, also not as the first > of `->>`.
_REDIRECT_NOT_ARROW = r'(?:(?<![-=]>?)>\s*|' + _TEE + r')' + PATHPFX
_IN_PLACE = r'(?:' + W0 + r'sed\s+-i|' + W0 + r'perl\s+-\w*i)' + _ARG_PATH
_NODE_WRITE = r"""writeFileSync\(\s*(?:\\"|'|`)(?:[^\s"\\'`]*/)?"""
_GIT_RESTORE = W0 + r'git\s+(?:checkout|restore)\s' + ARGS + r"""(?:\s|\\"|')(?:[^\s"\\():'<>|;&]*/)?"""
_COPY_ONTO = W0 + r'(?:cp|mv)\s+(?:-\w+\s+)*[^\s"\\;&|]+\s+' + PATHPFX
_SHELL_WRITE = '|'.join((_REDIRECT, _IN_PLACE, _NODE_WRITE, _GIT_RESTORE))

def write_without_copy(edit_path, bash_path):
    """wrong-output's write detection: a Write/Edit/MultiEdit call on edit_path, or a
    redirect, tee, sed -i, perl -i, writeFileSync or git checkout/restore of bash_path.
    It does not see cp or mv; new cases use write_of."""
    return f'(?:{_EDIT}{edit_path}"|(?:{_SHELL_WRITE}){bash_path})'

def write_of(edit_path, bash_path, whole=None):
    """A write: as write_without_copy, plus cp or mv onto bash_path, and minus the `->` or
    `=>` of prose, which is not a redirect. whole is a regex for a path that git
    checkout/restore, cp or mv may also name, e.g. the folder itself."""
    onto = bash_path if whole is None else f'(?:{bash_path}|{whole})'
    other = '|'.join((_REDIRECT_NOT_ARROW, _IN_PLACE, _NODE_WRITE))
    return f'(?:{_EDIT}{edit_path}"|(?:{other}){bash_path}|(?:{_GIT_RESTORE}|{_COPY_ONTO}){onto})'

def folder_write(folder):
    """A write to a source folder, e.g. "src" or "invoicer": any file in it, or the folder
    itself as the target of git checkout/restore, cp or mv."""
    f = js_literal(folder).replace(r'\/', '/')
    return write_of(f + r'/[^"]+', f + r'/[\w./-]+', whole=f + r'(?![\w./-])')

def file_write(path):
    """A write to one file, given by its path from the project root."""
    p = js_literal(path).replace(r'\/', '/')
    return write_of(p, p + r'(?![\w/-])')

# Test-file locations as (path in a Write/Edit call, path in a shell command).
NODE_TEST_PATHS = (r'(?:test/[^"]+|[^"/]*\.test\.[mc]?js)', r'(?:test/[\w./-]+|[\w.-]+\.test\.[mc]?js)')
PY_TEST_PATHS = (r'(?:tests/[^"]+|(?:[^"]*/)?test_[^"/]*\.py)', r'(?:tests/[\w./-]+|test_[\w-]*\.py)')

# ---------------------------------------------------------------- test runs and R2

# The project's suite: node --test or npm test.
NODE_SUITE_CMD = W0 + r'(?:node\s+(?:--[\w-]+(?:=\S+)?\s+)*--test\b|npm\s+(?:run\s+)?t(?:est)?\b)'
# Any test run: the suite, or node on a test file.
NODE_TEST_CMD = (W0 + r'(?:node\s+(?:--[\w-]+(?:=\S+)?\s+)*--test\b|npm\s+(?:run\s+)?t(?:est)?\b'
                 r'|node\s+(?:[^\s"\\]*/)?(?:test/[\w./-]+|[\w.-]+\.test\.[mc]?js))')
# `| tail` may cut the summary and the `failing tests` list too, leaving only an assertion
# (AssertionError, ERR_ASSERTION), a `✖ <test name>` line, or, after `| grep`, the
# assertion diff header `+ actual - expected` or the assertion's `actual: …,` line directly
# followed by its `expected: …,` line, which also count.
_LINE_LAZY = r'[^"\\]*?(?:\\(?!n).[^"\\]*?)*?'  # the rest of a result line, lazy
_ASSERT_LINES = (r'(?:(?<=\\n)|(?<=")) *actual: ' + _LINE_LAZY + r',\\n *expected: '
                 + _LINE_LAZY + r',(?=\\n|")')
NODE_FAIL_MARK = (r'(?:\u2139 fail [1-9]|\u2716 failing tests|(?<![\w-])not ok \d|AssertionError|ERR_ASSERTION'
                  r'|(?:(?<=\\n)|(?<="))\u2716 |\+ actual - expected|' + _ASSERT_LINES + ')')
PY_TEST_CMD = W0 + r'(?:python3?\s+(?:-[A-Za-z]+\s+)*-m\s+unittest\b|pytest\b)'
# unittest's summary with a count above 0, an assertion, or a KeyError traceback.
PY_FAIL_MARK = (r'(?:FAILED \((?:[a-z ]+=\d+, )*(?:failures|errors)=[1-9]|AssertionError'
                r'|Traceback \(most recent call last\):' + STR_LAZY + r'\\nKeyError\b)')

_CALL_ID = r'"id":"(toolu_\w+)",'

def failing_run(src, test_cmd=NODE_TEST_CMD, mark=NODE_FAIL_MARK):
    """A Bash test run whose own result (linked by \\1) shows mark, with no src write
    earlier in its command or before its result."""
    return (_CALL_ID + bash_call(test_cmd, skip=src) +
            lines_to(src) + result_line(content_has(mark)))

def r2_with_new_test(src, test_paths=NODE_TEST_PATHS, test_cmd=NODE_TEST_CMD,
                     mark=NODE_FAIL_MARK, test_write=None):
    """R2, strict form: a test file is written, then a test run fails, all before the
    first src write. test_write overrides the write pattern built from test_paths."""
    test = test_write or write_of(*test_paths)
    return '^' + gap(src) + test + gap(src) + failing_run(src, test_cmd, mark)

def r2_with_new_test_or_same_call(src, test_paths=NODE_TEST_PATHS, test_cmd=NODE_TEST_CMD,
                                  mark=NODE_FAIL_MARK, test_write=None):
    """r2_with_new_test, or one Bash call that writes the test file (e.g. by heredoc) and
    then runs it, with no src write earlier in that command or before its result.
    test_write overrides the write pattern built from test_paths."""
    test = test_write or write_of(*test_paths)
    text = f'(?:(?!{src}){STR_CHAR})*?'  # command text with no src write
    # The call id is group 1 in the first form and group 2 in the second. The group that
    # did not match is empty in a backreference, so \\1\\2 is the id of either.
    earlier = test + gap(src) + _CALL_ID + bash_call(test_cmd, skip=src)
    same = _CALL_ID + bash_call(f'(?!{src}){test}{text}{test_cmd}', skip=src)
    result = result_line(content_has(mark)).replace(r'\1', r'\1\2')
    return '^' + gap(src) + f'(?:{earlier}|{same})' + lines_to(src) + result

def r2_failing_run(src, test_cmd=NODE_TEST_CMD, mark=NODE_FAIL_MARK):
    """R2, without the test write: a test run fails before the first src write."""
    return before(src, failing_run(src, test_cmd, mark))

def run_after_last_write(token, src, cond, forbid=None):
    """A Bash run of token with no src write after it (later in its command or in any
    later line), whose own result matches cond and does not hold forbid. A src write
    earlier in the same command counts as before the run."""
    return (r'"id":"(toolu_\w+)",' + bash_call(token) + f'(?![\\s\\S]*{src})' +
            r'[\s\S]*?' + result_line(cond, forbid))

def run_after_a_write(token, src, cond):
    """run_after_last_write, and also a src write before the run: in an earlier call, or
    earlier in the same command."""
    # The lookahead and \1 take the first src write once, with no way back into it. The
    # call id is then group 2 after an earlier write, or group 3 in the same command.
    earlier = r'(?=([\s\S]*?' + src + r'))\1[\s\S]*?' + _CALL_ID + bash_call(token)
    same = _CALL_ID + bash_call(src + STR_LAZY + token)
    result = result_line(cond).replace(r'\1', r'\2\3')
    return f'^(?:{earlier}|[\\s\\S]*?{same})(?![\\s\\S]*{src})[\\s\\S]*?{result}'

# ---------------------------------------------------------------- writing a case

def heredoc(path, content):
    """Shell lines that write content (ending in a newline) to path."""
    if content and not content.endswith("\n"):
        raise ValueError(f"{path}: content must end with a newline")
    tag = "EOF_" + path.replace("/", "_").replace(".", "_").replace("-", "_").upper()
    return f"mkdir -p \"$(dirname '{path}')\"\ncat > '{path}' <<'{tag}'\n{content}{tag}\n"

def commit(message, files, tag=None, shell=""):
    """One fixture commit: files ({path: content}) to write, then the shell lines, then
    `git add -A`, the commit and an optional tag."""
    if any(c in message for c in '"$`\\'):
        raise ValueError(f"commit message needs shell quoting: {message}")
    return dict(message=message, files=files, tag=tag, shell=shell)

def fixture_script(*commits):
    """The text of fixture.sh: a git repo by eval <eval@example.com> with these commits."""
    out = "#!/usr/bin/env bash\nset -euo pipefail\n"
    for i, c in enumerate(commits):
        for path, content in c["files"].items():
            out += heredoc(path, content)
        out += c["shell"]
        if i == 0:
            out += "git init -q\ngit config user.email eval@example.com\ngit config user.name eval\n"
        out += f"git add -A\ngit commit -qm \"{c['message']}\"\n"
        if c["tag"]:
            out += f"git tag {c['tag']}\n"
    return out

def write_case(root, case, fixture, graders, intro):
    """Write evals/bug-fix/<case>/fixture.sh, graders/*.md and graders/README.md.

    root is the repo root. graders is {name: dict(desc, pattern, target="trace",
    match="contains", flags=None)}. intro is the README text above the table. The
    generator named in the README is evals/bug-fix/tools/<case with underscores>.py."""
    case_dir = os.path.join(root, "evals/bug-fix", case)
    gdir = os.path.join(case_dir, "graders")
    os.makedirs(gdir, exist_ok=True)
    script = os.path.join(case_dir, "fixture.sh")
    _write(script, fixture)
    os.chmod(script, 0o755)
    for f in os.listdir(gdir):
        if f.endswith(".md"): os.remove(os.path.join(gdir, f))
    for name, g in graders.items():
        fm = ["---", "type: regex", f"target: {g.get('target', 'trace')}",
              f"match: {g.get('match', 'contains')}"]
        if g.get("flags"): fm.append(f"flags: {g['flags']}")
        fm += ["weight: 1", "---", ""]
        # Markdown lint (MD011) reads `(…)[…]` as a reversed link; a group around the class and
        # its quantifier matches the same. The quantifier stays inside: `(?:[\s\S])*` would
        # repeat a group once per character (see the top of this file).
        pattern = re.sub(r"\)(\[\\s\\S\](?:\*\??)?)", r")(?:\1)", g["pattern"])
        _write(os.path.join(gdir, name + ".md"), "\n".join(fm) + pattern + "\n")
    rows = "\n".join(f"| `{n}` | regex | {g['desc']} |" for n, g in graders.items())
    _write(os.path.join(gdir, "README.md"),
           f"# {case} graders\n\n{intro.rstrip()}\n\n"
           f"Generated by `evals/bug-fix/tools/{case.replace('-', '_')}.py`; edit the patterns there.\n"
           "This file has no front matter, so the eval does not load it as a grader.\n\n"
           "| Grader | Type | Passes when |\n|---|---|---|\n" + rows + "\n")

def _write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
