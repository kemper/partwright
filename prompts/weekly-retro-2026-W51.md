---
date: 2026-12-18
branch: claude/pensive-gauss-ys0wv7
files_changed:
  - CLAUDE.md
  - retros/reports/2026-W51.md
  - retros/archive/2026-W51/
---

## Human

Scheduled weekly retro: run /retro-review over retros/inbox/, apply confident
process diffs, write the ISO-week report, archive the entries, open a draft PR.

## Assistant

Clustered 14 entries (14 sessions). Applied only two CLAUDE.md edits, both
replacing or tightening existing lines: the stacked-PR note now says
retargeting alone triggers no CI (3 agents), and the merge-from-main step now
names the cross-PR invariant unit tests (3 agents hit a red main from two green
PRs). The ai.md budget cluster (6 agents) got no new rule: ai:budget now shows
headroom and CLAUDE.md already says "subdoc first". Workflow triggers, merge
queue, test helpers and model:preview flags went to the backlog per the skill.
