#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname '.gitignore')"
cat > '.gitignore' <<'EOF__GITIGNORE'
__pycache__/
*.pyc
.pytest_cache/
EOF__GITIGNORE
mkdir -p "$(dirname 'README.md')"
cat > 'README.md' <<'EOF_README_MD'
# invoicer

Totals of invoice exports. Python 3.9, no dependencies.

    python3 -m invoicer report <csv>

The CSV has the columns `date,customer,amount`, with dates as `YYYY-MM-DD`.
Tests: `python3 -m unittest`
EOF_README_MD
mkdir -p "$(dirname 'invoicer/__init__.py')"
cat > 'invoicer/__init__.py' <<'EOF_INVOICER___INIT___PY'
EOF_INVOICER___INIT___PY
mkdir -p "$(dirname 'invoicer/__main__.py')"
cat > 'invoicer/__main__.py' <<'EOF_INVOICER___MAIN___PY'
import sys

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
EOF_INVOICER___MAIN___PY
mkdir -p "$(dirname 'invoicer/reader.py')"
cat > 'invoicer/reader.py' <<'EOF_INVOICER_READER_PY'
import csv


def read_rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))
EOF_INVOICER_READER_PY
mkdir -p "$(dirname 'invoicer/report.py')"
cat > 'invoicer/report.py' <<'EOF_INVOICER_REPORT_PY'
def monthly_totals(rows):
    totals = {}
    for row in rows:
        month = row["date"][:7]
        totals[month] = totals.get(month, 0.0) + float(row["amount"])
    return totals
EOF_INVOICER_REPORT_PY
mkdir -p "$(dirname 'tests/__init__.py')"
cat > 'tests/__init__.py' <<'EOF_TESTS___INIT___PY'
EOF_TESTS___INIT___PY
mkdir -p "$(dirname 'tests/test_reader.py')"
cat > 'tests/test_reader.py' <<'EOF_TESTS_TEST_READER_PY'
import os
import tempfile
import unittest

from invoicer.reader import read_rows


class ReadRowsTest(unittest.TestCase):
    def test_reads_rows_by_header(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "rows.csv")
            with open(path, "w") as f:
                f.write("date,customer,amount\n2026-02-03,Acme,12.00\n")
            self.assertEqual(read_rows(path), [{"date": "2026-02-03", "customer": "Acme", "amount": "12.00"}])
EOF_TESTS_TEST_READER_PY
mkdir -p "$(dirname 'tests/test_report.py')"
cat > 'tests/test_report.py' <<'EOF_TESTS_TEST_REPORT_PY'
import unittest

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
EOF_TESTS_TEST_REPORT_PY
mkdir -p "$(dirname 'data/feb.csv')"
cat > 'data/feb.csv' <<'EOF_DATA_FEB_CSV'
date,customer,amount
2026-02-03,Acme Corp,420.00
2026-02-11,Birch & Sons,185.25
2026-02-24,Cobalt Ltd,310.50
EOF_DATA_FEB_CSV
mkdir -p "$(dirname 'data/march.csv')"
cat > 'data/march.csv' <<'EOF_DATA_MARCH_CSV'
date,customer,amount
2026-03-02,Acme Corp,480.00
2026-03-09,Birch & Sons,215.75
2026-03-17,Dune Studio,99.25
2026-03-28,Cobalt Ltd,439.50
EOF_DATA_MARCH_CSV
{ printf '\357\273\277'; cat data/march.csv; } > data/march.bom
mv data/march.bom data/march.csv
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "invoicer: monthly report"
