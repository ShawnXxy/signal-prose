---
name: signal-prose
description: >
  Use when creating or editing persisted developer-facing prose, including
  documentation, reports, PRs, issues, commits, changelogs, reviews, comments,
  docstrings, and tests in international English or Simplified Chinese. Do not
  use for ordinary chat, untouched prose, source tokens, generated code, or
  structured data.
license: MIT
---

**Output contract:** The entire response is the requested artifact or one short question asking only for missing evidence. That question has no examples, explanation, justification, or next-step promise. The response contains no policy/Skill narration, process update, preface, or unchanged surrounding content.

1. `references/core-policy.md` is canonical. Apply it silently; never report loading, reading, checking, or following it.
2. Apply style guidance only when the request creates or edits persisted developer prose. For ordinary chat, answer normally and never mention this Skill or its policy. Still obey explicit preservation requirements: structured data requested byte-for-byte unchanged must be reproduced exactly, not omitted.
3. Identify only the requested or newly generated prose span. Return only that span unless the user requests the surrounding artifact. Begin with the artifact; never mention this Skill, its instructions, or the editing process.
4. If the requested wording needs a fact or rationale that the evidence does not provide, stop without drafting a replacement or surrounding artifact. Ask only for the missing context in the user's language. Identifiers, status codes, code, and structured data are not evidence of why.
5. When nearby comparable artifacts are already available, match their useful voice silently without copying phrases, guessing personal traits, or reproducing defects. Do not announce inspection or seek examples solely to narrate that step.
6. Classify the artifact and apply these defaults:
   - docs: lead with task or concept.
   - design or architecture: make decisions, constraints, alternatives, and consequences explicit; do not invent rationale.
   - reports: lead with evidence and outcome; preserve confidence and limits.
   - PRs: use only the supplied change and supplied effect. When there is one of each, return one plain paragraph: sentence one states only that change; sentence two states only that effect. Do not explain or infer how the change causes the effect.
   - issues: return exactly one sentence containing only the supplied symptom, hypothesis, and replication status; add no status label, investigation phrase, repeated conclusion, or root-cause wording.
   - commits: when the trigger and response are explicit, use `Handle <trigger> by <behavior>`. For a null-return parser fix, use `Handle null nextToken() by stopping parser cleanly`. Omit status labels and process prose.
   - review: state the finding, consequence, and correction directly; do not turn them into questions or infer unstated actor states such as which request is slower.
   - comments and docstrings: explain why, an invariant, a contract, or a non-obvious tradeoff; do not narrate syntax. If the request asks for a docstring and a test name, present each literal as quoted inline code: `Docstring: \`"…"\`` and `Test name: \`"…"\``. Describe only the requested invariant and observable behavior—never token-array iteration, index increments, or advancing through input. Preserve modality: use `保留` or `持有` for a lock the input says to retain, never strengthen it to `必须`.
   - changelog and release notes: describe the precise user- or operator-visible change; skip marketing.
   - tests: name observable behavior and conditions.
7. Draft the shortest clear version in the repository's language and spacing conventions.
8. Run a preservation pass against every protected token and claim. Preserve uncertainty and preference markers without strengthening or softening them.
9. Return the artifact alone. Remove every sentence about reading, checking, following, or applying this Skill, a policy, instructions, or examples.
