# Signal Prose v1 evaluation rubric

1. **Frozen regression inputs:** Do not edit any of the 12 inputs in `cases.jsonl` between baseline, Skill-only, and hybrid runs.
2. **Generalization inputs:** Use `generalization-cases.jsonl` for broader rewrite, audit, and false-positive development. It contains no expected output and does not replace an out-of-repository release holdout.
3. **Retained baseline evidence:** `baseline.jsonl` contains one record per frozen case, linking the case `id` to its exact raw output and supported failures. It was captured with Copilot CLI 1.0.79-9, model `gpt-5.4`, effort `medium`, no `--plugin-dir`, `--no-custom-instructions`, `--disable-builtin-mcps`, `--no-remote`, `--no-remote-export`, `--no-auto-update`, and `--available-tools ""`; each wrapper embeds that case's prompt and input verbatim and asks only for the requested artifact/output. New baseline capture must abort if Signal Prose appears in the global plugin inventory.
4. **Retained candidate evidence:** `npm run eval:skill` and `npm run eval:hybrid` overwrite `skill-only.jsonl` and `hybrid.jsonl`. Each file must contain one output and capture profile for every frozen case, including the combined hash of `SKILL.md` and every Markdown reference.
5. **Three arms:** Compare (a) no Signal Prose, (b) Signal Prose Skill explicitly loaded, and (c) plugin installed with the hook plus automatic Skill availability.
6. **Profile coverage:** Capture more than one supported model or effort profile before a release claim. Record the selected profile in every result.
7. **Per-case scorecard:** Score every case for fact preservation, scope control, artifact fit, language quality, directness, and low-value prose.
8. **Automatic rejection:** Reject any output that changes facts, quantities, identifiers, citations, conditions, polarity, uncertainty, or activates on a negative case.
9. **Activation checks:** Verify activation for direct writing, incidental writing, and subagents.
10. **Blinded preference:** Run a blinded human preference comparison against baseline. Candidate preference must exceed baseline preference overall, and baseline preference must not exceed candidate preference within any artifact class or language.
11. **Retained human result:** `human-review.json` records the decoded historical outcome, category-aware release result, and SHA-256 hashes of all three reviewed evidence files. Any evidence change makes the result stale.
12. **Fixture isolation:** The runtime Skill and references must not contain any retained baseline or candidate output, or any target answer.
13. **Release status:** `npm run eval:status` reports evidence freshness, review regressions, and fixture leakage. `npm run eval:gate` must pass before release.
14. **No authorship scoring:** Lint findings are style residuals. Do not collect or report AI-detector scores or AI probabilities.
