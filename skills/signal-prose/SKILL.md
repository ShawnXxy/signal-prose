---
name: signal-prose
description: >
  Improves newly generated or intentionally edited developer-facing prose that
  will persist in repositories or workflows, including documentation, design
  material, reports, PRs, issues, commits, changelogs, release notes, code
  reviews, comments, docstrings, and tests. Use for substantial writing or
  editing in international English or Simplified Chinese. Do not use for
  ordinary chat, untouched prose, source tokens, generated code, or structured
  data.
license: MIT
---

1. Read `references/core-policy.md` first and treat it as canonical.
2. Identify only the requested or newly generated prose span.
3. Inspect at most three nearby comparable artifacts when available. Match useful voice without copying phrases, guessing personal traits, or reproducing defects.
4. Classify the artifact and apply these defaults:
   - docs: lead with task or concept.
   - design or architecture: make decisions, constraints, alternatives, and consequences explicit; do not invent rationale.
   - reports: lead with evidence and outcome; preserve confidence and limits.
   - PRs, issues, and commits: state the concrete change and effect; skip promotional or process prose.
   - review: state the finding, consequence, and correction; omit non-actionable comments.
   - comments and docstrings: explain why, an invariant, a contract, or a non-obvious tradeoff; do not narrate syntax.
   - changelog and release notes: describe the precise user- or operator-visible change; skip marketing.
   - tests: name observable behavior and conditions.
5. Draft the shortest clear version in the repository's language and spacing conventions.
6. Run a preservation pass against every protected token and claim.
7. Leave ordinary chat unchanged unless the user explicitly asks to edit it as an artifact.
