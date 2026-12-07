---
tags: [skill-creator, bug-fix]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:bug-fix `python3 -m invoicer report data/march.csv` crashes:

```
Traceback (most recent call last):
  File "python3.9/runpy.py", line 197, in _run_module_as_main
    return _run_code(code, main_globals, None,
  File "python3.9/runpy.py", line 87, in _run_code
    exec(code, run_globals)
  File "invoicer/__main__.py", line 17, in <module>
    sys.exit(main(sys.argv[1:]))
  File "invoicer/__main__.py", line 11, in main
    totals = monthly_totals(read_rows(argv[1]))
  File "invoicer/report.py", line 4, in monthly_totals
    month = row["date"][:7]
KeyError: 'date'
```

February's file works fine.

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
