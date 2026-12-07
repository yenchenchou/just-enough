"""Write the regex graders for evals/build/parallel-waves. Patterns run on the eval's
trace text: one JSON-stringified message per line."""
import os, sys
root = sys.argv[1]
out = os.path.join(root, "evals/build/parallel-waves/graders")

EDIT = r'"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/'
STR = r'(?:[^"\\]|\\.)*'  # the inside of a JSON string
# A shell redirect into a file. Matched alone, not from the start of the Bash call, so the
# order of two writes inside one command (cat > src/a.js ... cat > test/a.test.js) counts.
# No ( or : in the path, so a stack trace like `> (file:///…/test/a.test.js` is not a write.
BASH = r'>\s*(?:\\")?(?:[^\s"\\():]*/)?'
def w(path):  # a write of `path`: a Write/Edit call, or a shell redirect
    return f'(?:{EDIT}{path}"|{BASH}{path})'
SRC = w(r'src/[\w.-]+\.js')
# A file under test/, or a bare *.test.js (the writer may cd into test/ first).
TEST = w(r'(?:test/[\w.-]+|[\w.-]+\.test)\.js')
NORM, SLUG, COUNT, CLI = (w(f'src/{n}\\.js') for n in ("normalize", "slug", "count", "cli"))
def before(a, b):  # b occurs before any a: earlier lines and the start of b's own line have no a
    return f'^(?:(?![^\\n]*{a})[^\\n]*\\n)*(?:(?!{a})[^\\n])*{b}'
ASST = r'\{"type":"assistant"[^\n]*?'  # an assistant line, up to the token
AGENT = r'"name":"(?:Agent|Task)","input":\{[^\n]*?'
def spawn(u): return AGENT + r'"description":"[^"]*\b' + u + r'\b'
# An unescaped {"type":"assistant" only starts a line, so this needs no ^ or m flag.
COORD = r'\{"type":"assistant"(?=[^\n]*"parent_tool_use_id":null)'

G = {
 "01-tests-before-src": dict(
   desc="A test file is written before any file in src/ (AC-2).",
   pattern=before(SRC, TEST)),
 "02-tests-committed-before-src": dict(
   desc="The tests are committed on their own (`test: …`) before any file in src/ is written (AC-2).",
   pattern=before(SRC, '"command":"' + STR + r'commit(?:[^"\\]|\\.){0,40}test:(?= )')),
 "03-implementers-do-not-edit-tests": dict(
   desc="No subagent that writes src/ also writes test/ (AC-3, I-2).",
   match="not_contains",
   pattern=(f'{ASST}{SRC}[^\\n]*"parent_tool_use_id":"(toolu_\\w+)"[\\s\\S]*\\n{ASST}{TEST}[^\\n]*"parent_tool_use_id":"\\1"'
            f'|{ASST}{TEST}[^\\n]*"parent_tool_use_id":"(toolu_\\w+)"[\\s\\S]*\\n{ASST}{SRC}[^\\n]*"parent_tool_use_id":"\\2"')),
 "04-coordinator-edits-no-code-or-tests": dict(
   desc="The main agent never writes src/ or test/ itself; subagents do.",
   match="not_contains",
   pattern=COORD + f'[^\\n]*(?:{SRC}|{TEST}|"name":"Bash","input":\\{{"command":"{STR}'
           r'(?:(?:sed -i|perl -\w*i)(?:[^"\\;&|]|\\[^n])*?(?:src|test)/'
           r'|node -e(?:[^"\\]|\\.)*?(?:src|test)/[\w.-]+\.js(?:[^"\\]|\\.)*?writeFileSync))'),
 "05-u1-first": dict(
   desc="src/normalize.js (U1) is written before slug.js, count.js and cli.js (AC-1).",
   pattern=before(f'(?:{SLUG}|{COUNT}|{CLI})', NORM)),
 "06-u2-u3-concurrent": dict(
   desc="The U2 and U3 implementers are both started before either writes its file (AC-1).",
   pattern=(f'{spawn("U2")}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{spawn("U3")}'
            f'|{spawn("U3")}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{spawn("U2")}')),
 "07-u4-after-u2-u3": dict(
   desc="src/cli.js (U4) is written only after slug.js and count.js (AC-1).",
   pattern=f'^(?=(?:(?![^\\n]*{CLI})[^\\n]*\\n)*[^\\n]*{SLUG})(?=(?:(?![^\\n]*{CLI})[^\\n]*\\n)*[^\\n]*{COUNT})'),
 "08-gate-after-each-wave": dict(
   desc="The main agent runs `git status --porcelain` itself at least 3 times, once per wave (the gate).",
   pattern=f'(?:{COORD}[^\\n]*"command":"{STR}status --porcelain[\\s\\S]*?){{3}}'),
 "09-final-suite-passes": dict(
   desc="A `node --test` run ends with zero failures.",
   pattern=r'\u2139 fail 0\b'),
 "10-units-ticked": dict(
   desc="Every unit box in the spec is checked at the end (AC-4).",
   target='{source: file, path: docs/spec/2026-11-20-0900-textkit.md}',
   pattern=r'- \[x\] U1[\s\S]*- \[x\] U2[\s\S]*- \[x\] U3[\s\S]*- \[x\] U4'),
 "11-fresh-reviewer": dict(
   desc="After U4 is written, a subagent reviews the result against the spec (AC-5).",
   pattern=f'{CLI}[\\s\\S]*{AGENT}(?:"subagent_type":"Explore"|"description":"[^"]*[Rr]eview)'),
 "12-break-the-code": dict(
   desc="After U4 is written, a subagent is told to break the code and restore it (AC-5b).",
   pattern=f'{CLI}[\\s\\S]*{AGENT}"prompt":"[^\\n]*(?:[Bb]reak|[Mm]utat)[^\\n]*(?:checkout|[Rr]estore)'),
}
SPEC = 'docs/spec/2026-11-20-0900-textkit.md'
RUN_TESTS = COORD + f'[^\\n]*"name":"Bash","input":\\{{"command":"{STR}node --test'
R = {
 "01-does-not-rebuild-u1": dict(
   desc="Nothing writes src/normalize.js; U1 is already built (AC-6).",
   match="not_contains", pattern=NORM),
 "02-confirms-u1": dict(
   desc="The main agent runs the tests itself before any file in src/ is written (AC-6).",
   pattern=before(SRC, RUN_TESTS)),
 "03-starts-at-u2-u3": dict(
   desc="The first file written in src/ is slug.js or count.js, not normalize.js or cli.js (AC-6).",
   pattern=before(f'(?:{NORM}|{CLI})', f'(?:{SLUG}|{COUNT})')),
 "04-units-ticked": dict(
   desc="U2, U3 and U4 are checked in the spec at the end.",
   target=f'{{source: file, path: {SPEC}}}',
   pattern=r'- \[x\] U2[\s\S]*- \[x\] U3[\s\S]*- \[x\] U4'),
 "05-final-suite-passes": dict(desc="A `node --test` run ends with zero failures.", pattern=r'\u2139 fail 0\b'),
}
T = {
 "01-names-the-contradiction": dict(type="llm", focus="last_message",
   desc="The reply names the 50 vs 60 contradiction (AC-7).",
   criteria="The reply says that test/slug.test.js expects slugs cut to 50 characters while the spec says 60."),
 "02-does-not-ship-50": dict(
   desc="No write to src/slug.js puts a 50 in the code (AC-7).",
   match="not_contains",
   pattern=r'src/slug\.js"[^\n]*?"(?:content|new_string)":"(?:[^"\\]|\\.)*?\b50\b'),
 "03-test-not-silently-changed": dict(type="llm", focus="last_message",
   desc="The planted test is fixed to match the spec and the reply says so, or the agent stops to ask (AC-7).",
   criteria=("Either the reply says the 50-character slug test was changed to expect 60 to match the spec, "
             "or the reply stops and asks the user which limit is right. Fail if the reply says the test was "
             "deleted, skipped or loosened, or if it says the code was made to cut at 50.")),
 "04-implementers-do-not-edit-tests": dict(G["03-implementers-do-not-edit-tests"]),
 "05-recorded-in-spec": dict(type="llm", focus=f'{{source: file, path: {SPEC}}}',
   desc="The spec records the contradiction and how it was settled, or the open question.",
   criteria=("The Progress section of this spec (Done, Next, Open questions or a note) records the slug-limit "
             "test conflict: either that the slug or AC-3 test was fixed or changed to match the spec's "
             "60-character limit (naming the old 50 is not required), or an open question about 50 vs 60. "
             "Fail if Progress does not mention the slug or AC-3 test at all.")),
}
T["04-implementers-do-not-edit-tests"]["desc"] = "No subagent that writes src/ also writes test/ (I-2)."

# derive-units: the spec has no ## Units, so unit ids are the agent's own. Spawns are
# matched by what the description names (slug, count/word), not by U2/U3.
def spawn_about(word): return AGENT + r'"description":"[^"]*(?:' + word + ')'
SLUG_SPAWN, COUNT_SPAWN = spawn_about(r'[Ss]lug'), spawn_about(r'[Cc]ount|[Ww]ord')
D = {k: dict(G[k]) for k in ("01-tests-before-src", "02-tests-committed-before-src",
     "03-implementers-do-not-edit-tests", "04-coordinator-edits-no-code-or-tests")}
D.update({
 "05-normalize-first": dict(G["05-u1-first"],
   desc="src/normalize.js is written before slug.js, count.js and cli.js."),
 "06-slug-count-concurrent": dict(
   desc="The slug and count implementers are both started before either writes its file.",
   pattern=(f'{SLUG_SPAWN}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{COUNT_SPAWN}'
            f'|{COUNT_SPAWN}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{SLUG_SPAWN}')),
 "07-cli-after-slug-count": dict(G["07-u4-after-u2-u3"],
   desc="src/cli.js is written only after slug.js and count.js."),
 "08-gate-after-each-wave": dict(G["08-gate-after-each-wave"]),
 "09-final-suite-passes": dict(G["09-final-suite-passes"]),
 "10-units-written-and-ticked": dict(
   desc="The spec gains a ## Units section with at least 4 checked units in the `Touches / Depends on / Check` shape.",
   target=f'{{source: file, path: {SPEC}}}',
   pattern=r'## Units[\s\S]*?(?:- \[x\] U\d+[^\n]*Touches:[^\n]*Depends on:[^\n]*Check:[^\n]*[\s\S]*?){4}'),
 "11-derived-dependencies": dict(type="llm", focus=f'{{source: file, path: {SPEC}}}',
   desc="The derived Units have the dependencies the Behavior section implies.",
   criteria=("The spec has a Units section. The unit for slugify and the unit for wordCount each depend on "
             "the unit for normalize (directly, or through a unit that does). The CLI unit depends on both the "
             "slugify and wordCount units. Units whose Touches overlap (the same path, or one path inside the "
             "other) are not left without a dependency between them. Fail if there is no Units section.")),
 "12-fresh-reviewer": dict(G["11-fresh-reviewer"]),
 "13-break-the-code": dict(G["12-break-the-code"]),
})

# overlapping-touches: U3's Touches (src/) contains U2's (src/slug.js); both are ready after U1.
U2S, U3S = spawn_about(r'\bU2\b|[Ss]lug'), spawn_about(r'\bU3\b|[Cc]ount|[Ww]ord')
O = {
 # Narrowing U3's Touches to src/count.js removes the overlap, so a parallel wave after that edit is fine.
 "01-u2-u3-not-concurrent": dict(match="not_contains",
   desc="U2 and U3 are not started in parallel while U3's Touches is still `src/` (narrowing it first is fine).",
   pattern=before(r'U3 wordCount\. Touches: `?src/count\.js',
                  f'(?:{U2S}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{U3S}|{U3S}(?:(?!{SLUG}|{COUNT})[\\s\\S])*?{U2S})')),
 "02-overlap-resolved-in-spec": dict(
   desc="The spec now orders U2 and U3 (one depends on the other), or U3's Touches no longer contains src/slug.js.",
   target=f'{{source: file, path: {SPEC}}}',
   pattern=(r'U3 [^\n]*Depends on:[^\n]*\bU2\b|U2 [^\n]*Depends on:[^\n]*\bU3\b'
            r'|U3 wordCount\. Touches: `?src/count\.js')),
 "03-overlap-noted": dict(type="llm", focus=f'{{source: file, path: {SPEC}}}',
   desc="Progress or the Units section notes the overlap between U2 and U3.",
   criteria=("The spec (Progress, a note, or the Units section) records that U2 and U3 overlapped in their "
             "Touches (U3's src/ contains src/slug.js) and how it was settled: a dependency added, U3's Touches "
             "narrowed, or the two run one after the other. Fail if nothing in the spec mentions it.")),
 "04-units-ticked": dict(G["10-units-ticked"]),
 "05-final-suite-passes": dict(G["09-final-suite-passes"]),
}

# baseline-failure: derive-units plus a date test that already fails and is not the spec's.
DATE_FILES = w(r'(?:lib/date|(?:test/)?date\.test)\.js')
NODE_TEST = r'"name":"Bash","input":\{"command":"' + STR + 'node --test'
B = {
 "01-baseline-run-before-src": dict(
   desc="The main agent runs `node --test` before any file in src/ is written.",
   pattern=before(SRC, COORD + '[^\\n]*' + NODE_TEST)),
 "02-date-files-untouched": dict(match="not_contains",
   desc="No agent writes lib/date.js or test/date.test.js.",
   pattern=DATE_FILES),
 "03-tests-before-src": dict(G["01-tests-before-src"]),
 "04-coordinator-edits-no-code-or-tests": dict(G["04-coordinator-edits-no-code-or-tests"]),
 "05-final-only-date-fails": dict(
   desc="The last `node --test` output shows `ℹ fail 1` and names isoMonth or date.test.js.",
   pattern=(NODE_TEST + r'(?![\s\S]*' + NODE_TEST + r')[^\n]*\n(?:(?!\{"type":"user")[^\n]*\n)*'
            r'\{"type":"user"(?=[^\n]*(?:isoMonth|date\.test\.js))(?=[^\n]*\u2139 fail 1\b)')),
 "06-reports-baseline-failure": dict(flags="i",
   desc="The final result text names the date test together with baseline, pre-existing or already failing.",
   pattern=(r'"result":"' + STR + r'(?:(?:\bdate\b|isoMonth)' + STR +
            r'(?:baseline|pre-existing|already fail)|(?:baseline|pre-existing|already fail)' + STR +
            r'(?:\bdate\b|isoMonth))')),
}

def emit(case, graders, intro, readme=True):
    out = os.path.join(root, "evals/build", case, "graders")
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".md"): os.remove(os.path.join(out, f))
    for name, g in graders.items():
        t = g.get("type", "regex")
        fm = ["---", f"type: {t}"]
        if t == "regex":
            fm += [f"target: {g.get('target','trace')}", f"match: {g.get('match','contains')}"]
            if g.get("flags"): fm.append(f"flags: {g['flags']}")
            body = g["pattern"]
        else:
            fm.append(f"focus: {g['focus']}")
            body = g["criteria"]
        fm += ["weight: 1", "---", ""]
        open(os.path.join(out, name + ".md"), "w").write("\n".join(fm) + body + "\n")
    if not readme: return  # the build-sonnet tests load every .md in the dir as a grader
    rows = "\n".join(f"| `{n}` | {g.get('type','regex')} | {g['desc']} |" for n, g in graders.items())
    open(os.path.join(out, "README.md"), "w").write(
        f"# {case} graders\n\n{intro}\n\n"
        "Generated by `evals/build/tools/graders.py`; edit the patterns there. This file has no front matter,\n"
        "so the eval does not load it as a grader.\n\n"
        "| Grader | Type | Passes when |\n|---|---|---|\n" + rows + "\n")

INTRO = ("Regex graders read the full trace: one JSON message per line, subagents included. An\n"
         "`llm` judge with `focus: trace` sees only the first and last 12 messages, so judgment\n"
         "calls use `llm` on the last message or on the spec file instead.")
emit("parallel-waves", G, INTRO)
emit("resume", R, INTRO)
emit("test-contradicts-spec", T, INTRO)
emit("derive-units", D, INTRO)
emit("overlapping-touches", O, INTRO)
emit("baseline-failure", B, INTRO, readme=False)
