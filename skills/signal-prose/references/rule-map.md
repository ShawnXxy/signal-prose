# Rule and validation map

| Policy area | Enforcement | Coverage |
| --- | --- | --- |
| Generic praise and canned framing | Deterministic lint | `generic-praise`, `canned-framing`, `chatbot-closer` in `lib/prose-analysis.js`; CLI behavior in `tests/prose-analysis.test.js` |
| Generic conclusions and inflated significance | Deterministic lint | `generic-conclusion`, `inflated-significance` |
| Formulaic contrast | Deterministic lint with suggestion severity | `formulaic-contrast` |
| Simplified Chinese framing and inflated language | Deterministic lint | `zh-canned-framing`, `zh-inflated-language`, `zh-translated-syntax` |
| Artifact structure | Deterministic lint | `unexpected-heading` with `ARTIFACT_TOLERANCES` |
| Code, URLs, paths, versions, quantities, modality, placeholders, hashes, identifiers, and structured data | Deterministic preservation validation | `validatePreservation` and preservation CLI tests |
| Facts, causality, polarity, unsupported rationale, natural language order, local voice, and semantic repetition | Model judgment plus blinded review | `core-policy.md`, evaluation scenarios, and human review |
| Fixture leakage | Deterministic release validation | `findEmbeddedOutputs` and repository policy-integrity test |
| Evidence freshness | Deterministic release validation | `assessEvidenceFreshness` and `scripts/check-evidence.js` |
| Artifact-class and language regressions | Deterministic review aggregation | `assessHumanReview` and evaluation-gate tests |

Lint findings are style residuals. They do not estimate AI authorship.
