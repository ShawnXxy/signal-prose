# Signal Prose

Signal Prose applies ambient authoring guidance only to newly generated or intentionally edited persisted developer prose, so it can tighten documentation, reports, reviews, PR text, issues, commits, changelogs, comments, docstrings, and tests without rewriting ordinary chat or untouched repository text.

## Scope

Covered artifacts: documentation, design notes, reports, pull requests, issues, commits, changelogs, review comments, code comments, docstrings, and tests.

Out of scope: ordinary chat, untouched prose, source tokens, generated code, and structured data.

## Install

### Copilot CLI local development

```shell
copilot plugin install .
```

### Marketplace install

```shell
copilot plugin marketplace add OWNER/REPOSITORY
copilot plugin install signal-prose@signal-prose
```

Replace `OWNER/REPOSITORY` with the published repository before running the marketplace command.

## Host behavior

For Copilot CLI plugin installs, `sessionStart` and `subagentStart` load the compact shared policy. Substantial direct writing can then load or explicitly invoke the full `signal-prose` Skill when needed.

Copilot App and cloud agent can still use the bundled Skill. Copilot App plugin hooks are not currently documented. Cloud agent hooks are loaded from repository configuration, not installed plugins. On those surfaces, v1 provides best-effort automatic Skill selection and does not alter custom instructions.

## Portability

Compatible hosts should reuse `skills/signal-prose` and add only a host adapter.

## Privacy and failure

Signal Prose makes no network calls, adds no telemetry, performs no prompt/output recording, and hook failure does not block the session.

## Validation

```shell
npm test
```

After the automated check, use the manual three-arm rubric in `evals/rubric.md` to compare baseline, Skill-only, and plugin-assisted runs.
