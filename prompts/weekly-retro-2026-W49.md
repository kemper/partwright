---
date: 2026-12-04
branch: claude/pensive-gauss-i47nfq
files_changed:
  - CLAUDE.md
  - retros/reports/2026-W49.md
  - retros/archive/2026-W49/
---

## Human

Scheduled weekly routine: run /retro-review — cluster retros/inbox/, apply
confident process diffs, write the ISO-week report, archive entries, open a
draft PR labelled ignore-for-release.

## Assistant

- 14 entries (14 sessions). Weighted clusters by distinct sessions; the top
  ones were the ai.md/tool budget ceiling (5), cross-PR invariants breaking
  main (3) and stacked-PR CI (3).
- Edited existing CLAUDE.md lines instead of adding sections: extended the
  stacked-PR note (retarget before the push), the AI-context item (subdoc from
  the start, re-run test:unit after merging main), and the reproduce-the-path
  callout (fixtures must take the real path).
- Workflow triggers, merge queue, helpers and model:preview flags went to the
  backlog: they are tooling/CI changes, not instruction edits.
- Did not merge the PR: the retro skill and the routine's own steps leave
  merging to a human review.
