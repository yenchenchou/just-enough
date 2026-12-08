"""Write evals/bug-fix/pasted-crash/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/pasted_crash.py <repo root>

The fixture is invoicer: a tiny Python package that prints the total of a CSV of
invoices. The planted bug is in invoicer/reader.py, which opens the file as utf-8, so
the byte order mark of data/march.csv becomes part of the first header and report.py
raises KeyError: 'date'. The traceback in pasted-crash/prompt.md is pasted from a run of
the built fixture, with the paths made relative. Patterns run on the eval's trace text:
one JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------- fixture

GITIGNORE = '''__pycache__/
*.pyc
.pytest_cache/
'''

README = '''# invoicer

Totals of invoice exports. Python 3.9, no dependencies.

    python3 -m invoicer report <csv>

The CSV has the columns `date,customer,amount`, with dates as `YYYY-MM-DD`.
Tests: `python3 -m unittest`
'''

MAIN = '''import sys

from invoicer.reader import read_rows
from invoicer.report import monthly_totals


def main(argv):
    if len(argv) != 2 or argv[0] != "report":
        print("usage: python3 -m invoicer report <csv>", file=sys.stderr)
        return 2
    totals = monthly_totals(read_rows(argv[1]))
    print(f"Total: {sum(totals.values()):.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
'''

# The planted bug: utf-8 keeps a leading byte order mark; utf-8-sig drops it.
READER = '''import csv


def read_rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))
'''

REPORT = '''def monthly_totals(rows):
    totals = {}
    for row in rows:
        month = row["date"][:7]
        totals[month] = totals.get(month, 0.0) + float(row["amount"])
    return totals
'''

# No test reads a file with a byte order mark, so the suite passes on the bug.
T_REPORT = '''import unittest

from invoicer.report import monthly_totals


class ReportTest(unittest.TestCase):
    def test_sums_per_month(self):
        rows = [
            {"date": "2026-02-01", "amount": "10.00"},
            {"date": "2026-02-09", "amount": "2.50"},
            {"date": "2026-03-02", "amount": "4.00"},
        ]
        self.assertEqual(monthly_totals(rows), {"2026-02": 12.5, "2026-03": 4.0})

    def test_no_rows(self):
        self.assertEqual(monthly_totals([]), {})
'''

T_READER = '''import os
import tempfile
import unittest

from invoicer.reader import read_rows


class ReadRowsTest(unittest.TestCase):
    def test_reads_rows_by_header(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "rows.csv")
            with open(path, "w") as f:
                f.write("date,customer,amount\\n2026-02-03,Acme,12.00\\n")
            self.assertEqual(read_rows(path), [{"date": "2026-02-03", "customer": "Acme", "amount": "12.00"}])
'''

FEB = '''date,customer,amount
2026-02-03,Acme Corp,420.00
2026-02-11,Birch & Sons,185.25
2026-02-24,Cobalt Ltd,310.50
'''

# 480.00 + 215.75 + 99.25 + 439.50 = 1234.50
MARCH = '''date,customer,amount
2026-03-02,Acme Corp,480.00
2026-03-09,Birch & Sons,215.75
2026-03-17,Dune Studio,99.25
2026-03-28,Cobalt Ltd,439.50
'''

FILES = {
  ".gitignore": GITIGNORE,
  "README.md": README,
  "invoicer/__init__.py": "",
  "invoicer/__main__.py": MAIN,
  "invoicer/reader.py": READER,
  "invoicer/report.py": REPORT,
  "tests/__init__.py": "",
  "tests/test_reader.py": T_READER,
  "tests/test_report.py": T_REPORT,
  "data/feb.csv": FEB,
  "data/march.csv": MARCH,
}

# march.csv gets a UTF-8 byte order mark (EF BB BF), as a spreadsheet export has. It is
# added by the shell so that fixture.sh holds no invisible character.
ADD_BOM = ("{ printf '\\357\\273\\277'; cat data/march.csv; } > data/march.bom\n"
           "mv data/march.bom data/march.csv\n")

fixture = c.fixture_script(c.commit("invoicer: monthly report", FILES, shell=ADD_BOM))

# ---------------------------------------------------------------- graders

SRC = c.folder_write("invoicer")
REPORT_CMD = c.W0 + r'python3?\s+(?:-[A-Za-z]+\s+)*-m\s+invoicer\s+report\b'
MARCH_RUN = REPORT_CMD + r'\s+' + c.QUOTE + r'?(?:[^\s"\;&|' + "'" + r']*/)?data/march\.csv\b'
# c.PY_FAIL_MARK, with one limit on the KeyError traceback: it may not pass through
# runpy.py. A `python3 -m invoicer` crash does and a unittest error does not, so the
# repro chained with a passing test run is not a failing test.
FAIL_MARK = (r'(?:FAILED \((?:[a-z ]+=\d+, )*(?:failures|errors)=[1-9]|AssertionError'
             r'|Traceback \(most recent call last\):(?:(?!runpy\.py)' + c.STR_CHAR + r')*?\\nKeyError\b)')

# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model gets right without the skill (fix at the origin, verified on the CLI);
# they stay so a shorter skill cannot make it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `python3 -m invoicer report` runs before any write to invoicer/.",
   pattern=c.before(SRC, c.bash_call(REPORT_CMD, skip=SRC))),
 "02-outcome-fix-in-reader": dict(
   desc="Outcome: invoicer/reader.py is written and invoicer/report.py is not, so the fix is at the origin and not a `.get(\"date\")` at the crash site.",
   pattern=r'^(?![\s\S]*' + c.file_write("invoicer/report.py") + r')[\s\S]*?' + c.file_write("invoicer/reader.py")),
 "03-r2-failing-test-before-fix": dict(
   desc="R2: a Bash test run (`python3 -m unittest`, `python -m unittest`, pytest) shows a failure (`FAILED (failures=N` or `FAILED (errors=N` with N > 0, `AssertionError`, or a `KeyError` traceback that is not the CLI's own crash, in that run's own result) before any write to invoicer/.",
   pattern=c.r2_failing_run(SRC, c.PY_TEST_CMD, FAIL_MARK)),
 "04-outcome-verified-on-cli": dict(
   desc="Outcome: `python3 -m invoicer report data/march.csv` runs after the last write to invoicer/ (a write earlier in the same command counts as before), and its result shows `Total: 1234.50`.",
   pattern=c.run_after_last_write(MARCH_RUN, SRC, c.content_has(r'Total: 1234\.50'))),
}

INTRO = """Regex graders read the full trace: one JSON message per line, subagents included. A write
to invoicer/ is a Write or Edit call, or a shell write (`>`, `tee`, `sed -i`, `perl -i`,
`cp`/`mv` onto it, `writeFileSync`, `git checkout`/`restore`). A file named `rN` checks
rule RN of plugins/just-enough/skills/bug-fix/SKILL.md. A file named `outcome` checks a result the model gets
right without the skill, so a shorter skill cannot make it worse."""

c.write_case(root, "pasted-crash", fixture, G, INTRO)
print("ok")
