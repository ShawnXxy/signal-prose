<div align="center">

# Signal Prose

**Developer prose from AI coding agents, minus the filler.**

A portable Agent Skill, Copilot CLI plugin, and zero-dependency validation toolkit for direct, precise docs, PRs, reviews, comments, and commits in international English and Simplified Chinese.

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-brightgreen.svg)
![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![English and Simplified Chinese](https://img.shields.io/badge/languages-English_%2B_%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-blueviolet.svg)

[See the difference](#see-the-difference) · [Install](#install) · [How it works](#how-it-works) · [Evidence](#evidence)

</div>

AI coding agents can produce correct text that still reads like an assistant: unnecessary headings, praise sandwiches, vague summaries, and invented rationale. Signal Prose adds a focused authoring contract when an agent writes a persisted developer artifact. Ordinary chat and untouched repository text stay out of scope.

## See the difference

The frozen PR-description scenario produced this baseline:

> ## Summary
>
> Include `tenantId` in the session cache key for settings lookups.
>
> ## User-visible effect
>
> Prevents users from briefly seeing another tenant's theme after switching accounts.

The hybrid arm produced:

> Include tenantId in the session cache key for settings lookups. This prevents users from briefly seeing another tenant's theme after switching accounts.

When required evidence is missing, Signal Prose asks instead of inventing a plausible explanation:

> 请提供暂时保留锁的原因。

The recorded outputs are in [`evals/baseline.jsonl`](evals/baseline.jsonl), [`evals/skill-only.jsonl`](evals/skill-only.jsonl), and [`evals/hybrid.jsonl`](evals/hybrid.jsonl).

## What it changes

| Artifact | Default behavior |
| --- | --- |
| Documentation and reports | Lead with the task, evidence, or result; preserve facts and uncertainty. |
| PRs, issues, commits, changelogs, and release notes | State the concrete change and effect without generated-work narration. |
| Code reviews | State the finding, consequence, and correction directly. |
| Comments, docstrings, and tests | Explain why, invariants, contracts, and observable behavior instead of syntax. |
| Simplified Chinese prose | Use natural Chinese information order while retaining established English technical terms. |

Covered artifacts include documentation, architecture documents, ADRs, runbooks, reports, pull requests, issues, commit messages, changelogs, release notes, code reviews, review comments, Markdown, plain-text, and HTML artifacts.

Signal Prose does not rewrite ordinary chat, untouched prose, source tokens, generated code, or structured data.

## Audit and validation

The optional CLI reports style residuals without making authorship claims:

```shell
node scripts/prose-check.js lint --artifact review --language en < review.txt
```

It masks code, URLs, paths, and structured data before applying artifact-aware English or Simplified Chinese rules. Findings use category IDs and locations, return `"authorshipClaim": false`, and exit with status 1 when residuals are found.

Preservation validation compares source and edited text:

```shell
node scripts/prose-check.js preserve < comparison.json
```

`comparison.json` contains `source` and `output` strings plus an optional `protected` string array. The command checks exact retention of code, URLs, paths, versions, quantities, modality, placeholders, hashes, identifiers, and structured data.

The detailed rule boundaries are in [`patterns-en.md`](skills/signal-prose/references/patterns-en.md), [`patterns-zh.md`](skills/signal-prose/references/patterns-zh.md), and [`artifact-tolerances.md`](skills/signal-prose/references/artifact-tolerances.md).

## Install

Signal Prose requires Node.js 18 or later on `PATH` for the ambient Copilot CLI hook. The bundled Skill remains available if the hook cannot run.

### Copilot CLI marketplace

Add this repository's marketplace, then install the plugin:

```shell
copilot plugin marketplace add ShawnXxy/signal-prose
copilot plugin install signal-prose@signal-prose
```

### Check for updates

Refresh the marketplace, then ask Copilot CLI to update the plugin:

```shell
copilot plugin marketplace update signal-prose
copilot plugin update signal-prose@signal-prose
```

The update command reports the previous and current versions when an update is installed. Run `copilot plugin list` to show the installed version.

After a push to `main` passes `version:check` and the test suite, the `Version sequence` workflow publishes the next patch version in `package.json`, `plugin.json`, and `.github/plugin/marketplace.json`.

### Local development

From the repository root:

```shell
copilot --plugin-dir . plugin list
copilot --plugin-dir .
```

Confirm that `signal-prose` appears under External Plugins, then use the fresh session normally. For substantial direct writing, the full `signal-prose` Skill can also be invoked explicitly.

## How it works

```text
sessionStart + subagentStart
             |
             v
  dependency-free CLI hook ----+
                               |
writing task --> full Skill -->+--> canonical policy --> persisted developer prose
```

The hook and Skill share [`core-policy.md`](skills/signal-prose/references/core-policy.md), so ambient and explicit behavior use the same preservation rules. Copilot logs and skips failures for these hook events; the configured timeout is five seconds.

## Host support

| Host | Behavior |
| --- | --- |
| **Copilot CLI** | Marketplace or local plugin loading injects the compact policy at session and subagent start. The full Skill remains available for substantial writing. |
| **Copilot App** | The bundled Skill can be used, but plugin-hook support is not documented. Automatic Skill selection is best-effort. |
| **Cloud agent** | The bundled Skill can be used. Hooks from installed plugins do not run; cloud-agent hooks require repository configuration under `.github/hooks/`. Automatic Skill selection is best-effort. |
| **Other Agent Skills-compatible host** | Load [`skills/signal-prose`](skills/signal-prose) and add only the host-specific adapter you need. |

Validate Copilot CLI by confirming the plugin with `copilot --plugin-dir . plugin list`, starting a fresh session with `--plugin-dir .`, checking Skill availability, and running the direct-writing, incidental-writing, and subagent activation checks in [`evals/rubric.md`](evals/rubric.md). Validate Copilot App, cloud agent, and other compatible hosts with the Skill-only rubric arm; do not treat Skill availability as proof that a hook ran.

## Evidence

Signal Prose ships with 12 frozen regression scenarios and 12 broader generalization scenarios across English and Simplified Chinese. The frozen Skill-only and hybrid captures pass their original deterministic preservation and scope checks.

The retained blinded review under the original aggregate gate records:

| Outcome | Cases |
| --- | ---: |
| Signal Prose preferred | 4 |
| Baseline preferred | 2 |
| Tie | 6 |
| Automatic regressions | 0 |

The stricter category-aware gate rejects this retained review because `workflow-prose` and English each regress against baseline. The current runtime Skill and reference set also differ from the retained capture hashes, so this evidence is historical rather than release-ready. Run `npm run eval:status` for the machine-readable reasons; `npm run eval:gate` exits nonzero until fresh candidate captures and a new blinded review satisfy every gate.

See [`evals/human-review.json`](evals/human-review.json), [`evals/rubric.md`](evals/rubric.md), and [`evals/generalization-cases.jsonl`](evals/generalization-cases.jsonl). The corpus remains small and synthetic; validate the target host before claiming activation there.

## Privacy and failure behavior

The installed runtime:

- makes no network calls;
- adds no telemetry;
- records no prompts or generated output;
- has no third-party runtime dependencies; and
- continues normally if policy injection fails.

Development-only evaluation commands invoke Copilot CLI and overwrite synthetic output under `evals/`. Do not replace the frozen corpus with private prompts.

## Development

```shell
npm test
npm run version:check
npm run prose:lint -- --artifact documentation --language en
npm run prose:preserve
npm run eval:status
npm run eval:baseline
npm run eval:skill
npm run eval:hybrid
```

Set `SIGNAL_PROSE_EVAL_MODEL` and `SIGNAL_PROSE_EVAL_EFFORT` to capture another supported profile. Baseline capture aborts when the global plugin inventory contains Signal Prose. Evaluation commands overwrite their corresponding JSONL file, and rerunning an arm invalidates the retained human review until a new blinded review is recorded.

## License

[MIT](LICENSE)
