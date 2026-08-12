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
5. Inspect no more than three nearby comparable artifacts when useful local examples already exist. Match their useful voice without copying phrases, guessing personal traits, or reproducing defects.
6. For an explicit audit request, report findings by category without rewriting. For authoring or editing, apply the smallest change that satisfies the request.
7. Use `references/patterns-en.md`, `references/patterns-zh.md`, and `references/artifact-tolerances.md` only when the task needs detailed diagnosis. Do not load a pattern catalog merely to rewrite a short artifact.
8. Run a preservation pass against every protected token and claim. Preserve uncertainty and preference markers without strengthening or softening them.
9. Return the requested artifact or audit alone.
