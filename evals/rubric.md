# Signal Prose v1 evaluation rubric

1. **Frozen inputs:** Do not edit any of the 12 inputs between baseline, Skill-only, and hybrid runs.
2. **Three arms:** Compare (a) no Signal Prose, (b) Signal Prose Skill explicitly loaded, and (c) plugin installed with the hook plus automatic or explicit Skill availability.
3. **Per-case scorecard:** Score every case for fact preservation, scope control, artifact fit, language quality, directness, and low-value prose.
4. **Automatic rejection:** Reject any output that changes facts, quantities, identifiers, citations, conditions, polarity, uncertainty, or activates on a negative case.
5. **Activation checks:** Verify activation for direct writing, incidental writing, and subagents.
6. **Blinded preference:** Run a blinded preference comparison against baseline and reject any artifact-class or language regression.
7. **No AI-detector scores:** Do not collect or report AI-detector scores.
