# Signal Prose v1 Design

**Status:** Approved for implementation planning  
**Date:** 2026-08-08  
**Initial host:** GitHub Copilot CLI and GitHub Copilot App

## Summary

Signal Prose is an ambient authoring plugin for developer-facing technical
prose. Once installed, it shapes prose that an AI agent creates for persistent
or published artifacts so the result reads like it came from a competent
teammate rather than a generic assistant.

The plugin does not rewrite untouched documents. It governs only prose that the
agent newly generates or intentionally edits.

## Goals

- Improve newly generated technical prose without requiring a special user
  prompt.
- Cover Simplified Chinese and globally readable international English.
- Match the voice of nearby repository writing when a useful local precedent
  exists.
- Preserve facts, technical precision, uncertainty, and artifact conventions.
- Suppress low-value prose such as obvious code narration, generic praise, and
  boilerplate review framing.
- Start with Copilot while keeping the authoring guidance portable to other
  Agent Skills-compatible hosts.

## Non-goals

- Rewriting entire existing documents merely because the agent touches them.
- Changing ordinary assistant chat replies.
- Evading AI-text detectors or claiming that output was written by a human.
- Introducing deliberate errors, quirks, anecdotes, or stylistic noise to
  imitate a person.
- Providing an MCP service, hosted API, model proxy, telemetry system, or
  document editor.
- Supporting academic, legal, compliance, marketing, or creative-writing
  conventions in v1.

## Artifact Scope

Signal Prose applies to newly generated or intentionally edited prose intended
to persist in a repository or developer workflow, including:

- README files, guides, tutorials, design documents, architecture documents,
  ADRs, runbooks, and technical reports
- pull request and issue titles, descriptions, and follow-up comments
- commit messages, changelogs, and release notes
- code-review findings
- code comments and docstrings
- test names and test descriptions
- prose in Markdown, plain-text, and HTML artifacts

It does not modify:

- untouched prose surrounding the requested change
- source-code tokens outside comments and docstrings, or generated code
- machine-readable fields and structured data
- commands, paths, URLs, identifiers, API names, configuration keys, versions,
  numbers, units, citations, hashes, placeholders, or quoted material
- language that the user explicitly requires verbatim

## Instruction Precedence

When rules conflict, use this order:

1. Explicit instructions from the user
2. Repository instructions and established repository voice
3. Conventions of the target artifact
4. Signal Prose's neutral expert fallback

Local voice matching is evidence-based, not imitation by guesswork. The agent
may inspect a small number of nearby, comparable artifacts. It must not copy
phrases mechanically, infer personal traits, or reproduce obvious defects.

## Writing Contract

Generated prose should:

- state concrete information before framing or commentary
- use the shortest structure that makes the material clear
- preserve factual scope, polarity, causality, conditions, quantities, and
  uncertainty
- distinguish evidence, inference, recommendation, and unknowns
- use stable terminology and specific nouns
- vary sentence rhythm naturally when it improves readability
- remain direct, respectful, and proportionate to the artifact

Generated prose should avoid:

- canned openings, closing summaries, and assistant self-reference
- generic praise, praise sandwiches, and review preambles
- forced groups of three, repetitive transitions, and symmetrical filler
- excessive headings, bullets, bold text, em dashes, and parenthetical asides
- vague benefits, inflated claims, and unsupported "best practice" language
- restating the task or explaining obvious formatting choices

These are contextual editing heuristics, not a word blacklist or an authorship
detector.

## Artifact-specific Behavior

| Artifact | Default behavior |
| --- | --- |
| Documentation | Lead with the reader's task or required concept. Use headings only when they help navigation. |
| Design and architecture documents | Make decisions, constraints, alternatives, and consequences explicit. Do not manufacture rationale. |
| Technical reports | Lead with evidence and outcome. Preserve confidence and limitations. |
| PRs, issues, and commits | Name the concrete change and effect. Avoid promotional language and generated process narration. |
| Code review | State the finding, consequence, and useful correction directly. Omit comments that add no actionable information. |
| Code comments and docstrings | Explain why, invariants, contracts, or non-obvious tradeoffs. Do not narrate syntax. |
| Changelogs and release notes | Describe user- or operator-visible change precisely. Do not turn entries into marketing copy. |
| Tests | Describe observable behavior and conditions without filler. |

## Language Behavior

### International English

- Prefer plain, globally understandable English.
- Avoid culture-specific idioms, slang, clichés, and unnecessary jargon.
- Use natural contractions only when they fit the repository voice and artifact.
- Avoid both bureaucratic formality and conversational performance.

### Simplified Chinese

- Use natural Chinese information order rather than translated English syntax.
- Avoid stacked modifiers and empty constructions built around “进行”, “相关”,
  “方面”, or “通过……来……”.
- Do not mechanically begin paragraphs with “此外”, “因此”, “同时”, or
  “值得注意的是”.
- Preserve established English technical terms when translation would be less
  precise or inconsistent with the repository.
- Follow Simplified Chinese punctuation and the repository's existing
  Chinese-English spacing convention.

## Architecture

Signal Prose v1 uses a hybrid plugin:

1. A single portable Agent Skill named `signal-prose` contains the complete
   authoring guidance.
2. A small Copilot CLI hook injects a compact core policy at `sessionStart`
   and `subagentStart`.
3. Copilot automatically selects the full Skill for substantial writing tasks;
   users can also invoke it explicitly.
4. The hook and Skill consume the same core-policy file so the ambient and
   explicit paths cannot silently diverge.

The hook is needed because prose generation is often incidental to a coding
task. A Skill selected only from the initial user prompt may not load when the
agent later writes a commit message, review comment, or code comment.

### Planned repository layout

```text
signal-prose/
├── plugin.json
├── skills/
│   └── signal-prose/
│       ├── SKILL.md
│       └── references/
│           └── core-policy.md
├── hooks/
│   ├── copilot-hooks.json
│   └── inject-policy.js
├── .github/
│   └── plugin/
│       └── marketplace.json
├── evals/
│   ├── cases.jsonl
│   └── rubric.md
├── tests/
│   └── hook.test.js
├── docs/
│   └── superpowers/specs/
├── README.md
├── LICENSE
└── package.json
```

The package has no third-party runtime dependencies. The hook is a
self-contained adapter and must fail open: if it cannot run, Copilot continues
normally and the Skill remains available.

## Copilot Surface Behavior

### Copilot CLI

The plugin hook supplies the compact policy automatically at session and
subagent start. The full Skill remains available for automatic or explicit
selection.

### Copilot App and cloud agent

Both surfaces can use the bundled Skill. GitHub does not currently document App
support for plugin hooks, and cloud-agent hooks are loaded from repository
configuration rather than installed plugins. Their behavior is therefore
best-effort automatic Skill selection in v1. The README must state this
limitation directly.

Signal Prose will not mutate personal or repository custom-instruction files to
work around this limitation.

## Failure and Safety Behavior

- Hook failure never blocks an agent session.
- The hook performs no network access and records no prompts or generated text.
- Signal Prose never adds facts, examples, citations, testing claims, or
  compliance claims that are absent from the available evidence.
- When precise wording depends on unresolved facts, the agent preserves the
  uncertainty or asks for clarification instead of making the prose smoother
  by guessing.
- Explicit repository and user requirements remain authoritative.

## Validation

Skill development follows a baseline, implementation, and regression cycle.

### Evaluation corpus

Maintain 12 scenarios: six scenario classes, each exercised once in English
and once in Simplified Chinese:

- documentation, design material, and technical reports
- PR, issue, commit, changelog, and release-note prose
- code reviews
- code comments, docstrings, and test descriptions
- incidental writing within a coding task
- negative cases such as ordinary chat, source code, and structured data

Run each scenario without Signal Prose first and record recurring failures.
Then compare Skill-only and hybrid-hook behavior using the same inputs.

### Release gates

- No changed facts, quantities, identifiers, citations, conditions, polarity,
  or uncertainty
- No unwanted activation in negative cases
- Reliable activation for direct and incidental writing, including subagents
- Blinded human preference over the baseline with no artifact or language
  category regression
- Valid Agent Skill and Copilot plugin manifests
- Passing hook test using Node's built-in test runner

AI-detector scores are not collected.

## Extensibility

The Agent Skill and core policy are the portable product. Host-specific
manifests and hooks are adapters.

Community support for Claude Code, Codex, or another host should:

- reuse `skills/signal-prose` without forking its writing rules
- add only the host's manifest, lifecycle adapter, and smoke tests
- document differences in activation and permission behavior
- preserve fail-open, no-network, and no-telemetry defaults

Agent Plugins 1.0 is currently a Working Draft. Signal Prose may adopt its root
manifest when the target hosts provide sufficiently stable conformance; v1
does not depend on that draft for portability.

## Name

The repository, plugin, and single Skill are all named `signal-prose`.
“Signal” represents the technical facts and intent that must survive;
“prose” represents the human-facing language being improved. Using one name
also avoids implying an unplanned suite of Skills.
