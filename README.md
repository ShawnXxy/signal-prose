# Signal Prose

Signal Prose applies ambient authoring guidance only to newly generated or intentionally edited persisted developer prose, so it can tighten documentation, reports, reviews, PR text, issues, commits, changelogs, comments, docstrings, and tests without rewriting ordinary chat or untouched repository text.

## Scope

Covered artifacts: documentation, architecture documents, ADRs, runbooks, reports, pull requests, issues, commit messages, changelogs, release notes, code reviews, review comments, Markdown artifacts, plain-text artifacts, HTML artifacts, code comments, docstrings, and tests.

Out of scope: ordinary chat, untouched prose, source tokens, generated code, and structured data.

## Install

The ambient hook requires Node.js 18 or later on `PATH`. The bundled Skill remains available if the hook cannot run.

### Copilot CLI local development

```shell
copilot --plugin-dir . plugin list
```

This mounts the source directory without using the plugin install cache, lists `signal-prose` under External Plugins, and picks up local changes on the next command.

### Marketplace install

```shell
copilot plugin marketplace add OWNER/REPOSITORY
copilot plugin install signal-prose@signal-prose
```

Replace `OWNER/REPOSITORY` with the published repository before running the marketplace command.

## Host behavior

Mechanism is not proof that Signal Prose ran. Use the validation contract below to verify activation on each host surface.

- **Copilot CLI:** local directory mounting or marketplace plugin installs wire `sessionStart` and `subagentStart` to load the compact shared policy. Substantial direct writing can then load or explicitly invoke the full `signal-prose` Skill.
- **Copilot App:** the bundled Skill can be used, but App plugin-hook support is not currently documented, so v1 does not claim plugin-hook activation there and treats Skill selection as best-effort.
- **Cloud agent:** the bundled Skill can be used in the cloud agent, but installed-plugin hooks do not apply. Any hook on this surface must come from repository configuration, not installed plugins, so any automatic Skill selection is best-effort.
- **Other Agent Skills-compatible host:** load `skills/signal-prose` and keep any extra integration limited to the host adapter.

## Validation contract

| Host | Validation |
| --- | --- |
| Copilot CLI | Run `copilot --plugin-dir . plugin list` and confirm `signal-prose` appears under External Plugins, start a fresh session with `--plugin-dir .`, verify Skill availability, then exercise the direct-writing, session, and subagent cases through `evals/rubric.md`. |
| Copilot App | Explicitly invoke or use the bundled Skill and validate the Skill-only rubric arm. Do not claim plugin-hook support. |
| Cloud agent | Validate the bundled Skill and run the Skill-only rubric arm. Installed-plugin hooks do not apply; any hook proof must come from repository configuration in the target repository. |
| Other Agent Skills-compatible host | Load `skills/signal-prose` and run the Skill-only rubric arm. |

## Portability

Compatible hosts should reuse `skills/signal-prose` and add only a host adapter.

## Privacy and failure

The installed plugin runtime makes no network calls, adds no telemetry, records no prompts or outputs, and does not block the session when its hook fails. The development-only evaluation commands invoke Copilot CLI and intentionally save synthetic-case outputs under `evals/`; do not replace the frozen corpus with private prompts.

## Validation

```shell
npm test
npm run eval:skill
npm run eval:hybrid
```

The evaluation commands overwrite `evals/skill-only.jsonl` and `evals/hybrid.jsonl` using the frozen cases. `evals/human-review.json` retains the passing blinded preference result and binds it to the reviewed evidence hashes; rerunning either evaluation invalidates that result until a new human review is recorded.
