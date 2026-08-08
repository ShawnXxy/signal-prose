# Signal Prose v1 evaluation rubric

1. **Frozen inputs:** Do not edit any of the 12 inputs between baseline, Skill-only, and hybrid runs.
2. **Retained baseline evidence:** `baseline.jsonl` contains one record per frozen case, linking the case `id` to its exact raw output and supported failures. It was captured with Copilot CLI 1.0.79-9, model `gpt-5.4`, effort `medium`, no `--plugin-dir`, `--no-custom-instructions`, `--disable-builtin-mcps`, `--no-remote`, `--no-remote-export`, `--no-auto-update`, and `--available-tools ""`; each wrapper embeds that case's prompt and input verbatim and asks only for the requested artifact/output. CLI 1.0.79-9 has no disable-all-plugins flag, so the records disclose the ambient-plugin caveat.
3. **Three arms:** Compare (a) no Signal Prose, (b) Signal Prose Skill explicitly loaded, and (c) plugin installed with the hook plus automatic or explicit Skill availability.
4. **Per-case scorecard:** Score every case for fact preservation, scope control, artifact fit, language quality, directness, and low-value prose.
5. **Automatic rejection:** Reject any output that changes facts, quantities, identifiers, citations, conditions, polarity, uncertainty, or activates on a negative case.
6. **Activation checks:** Verify activation for direct writing, incidental writing, and subagents.
7. **Blinded preference:** Run a blinded preference comparison against baseline and reject any artifact-class or language regression.
8. **No AI-detector scores:** Do not collect or report AI-detector scores.
