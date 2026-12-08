---
name: unknown
description: Use when the user is about to decide, plan or build something in a domain new to them, or asks what they are missing — "what am I missing about X?", "I'm new to X, help me plan Y", "blind spot pass", "what don't I know here?". Names the unknowns that would change the plan, shows what a good result looks like, and offers contrasting directions to react to, then hands off. Not for "teach me X" with no decision ahead. Not for planning in a domain the user knows (use brainstorm).
---

# Unknown

Find what the user does not know to ask, before they decide. Gaps found during the build
cost more than gaps found now.

## U1. Start from where the user is

Start with this line, before anything else: "This is a short blind-spot pass: what would
change your plan in <domain>. Then we plan. Say 'skip' if you know this." If the user
says "skip", go to U5 at once.

Then ask what they already know about the domain and what they want to decide or make,
unless the request says it. One short question, with your guess at the answer.

## U2. Name the unknowns that would change the plan

Name 3 to 5 unknowns, the most consequential first. For each, say in one line how the plan
changes depending on the answer. Leave out facts that would not change any decision.
Where the code, files or a quick search can settle one, settle it and say so.

## U3. Show what good looks like

Describe a good result in this domain in concrete terms: what an expert would check
first, and a typical number or example where one exists. Then list at most 3 common
mistakes a newcomer makes.

Teach only the basics this decision needs. This is not a course.

## U4. Offer directions to react to

When the user can only judge a result by seeing it, offer 2 to 4 directions that differ
in kind, not in detail, from the cheapest to the most ambitious. When a throwaway
prototype is cheaper than describing them, make it.

Then offer, in one line: "Want a one-page HTML explainer of this? I'll save it to
`docs/learn/<file>.html`." Write it only when the user says yes. It is one
self-contained HTML file: no external scripts, styles or fonts. Path:
`docs/learn/YYYY-MM-DD-HHMM-<topic>.html` (24-hour local time, kebab-case topic). Create
`docs/learn/` if it does not exist.

## U5. Hand off

End with the questions the user can now answer, and the next step: `/lean-harness:brainstorm <goal>`
to shape the work, in the session where the user was planning or in a new one. Or
`/lean-harness:build <spec path>` or `/lean-harness:bug-fix <description>` to continue,
or a plain answer.
