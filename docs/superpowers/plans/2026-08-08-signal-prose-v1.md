# Signal Prose v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Signal Prose v1 as one portable Agent Skill plus a thin, fail-open Copilot CLI hook that improves newly generated persisted developer prose without changing ordinary chat.

**Architecture:** `skills/signal-prose/references/core-policy.md` is the only ambient policy source. The portable Skill loads that file and adds artifact-specific workflow guidance; both Copilot lifecycle events run one dependency-free Node adapter that reads the same file and emits `additionalContext`. JSONL evaluation assets record the bilingual no-plugin baseline before the Skill is finalized, and Node's built-in test runner validates the corpus, Skill, manifests, and hook.

**Tech Stack:** Markdown Agent Skill, JSON/JSONL manifests and evaluation data, CommonJS Node.js using only `node:fs`, `node:path`, `node:child_process`, `node:test`, and `node:assert`.

## Global Constraints

- Copilot-first hybrid plugin: one canonical portable Agent Skill named `signal-prose` plus thin Copilot CLI `sessionStart` and `subagentStart` hook injection.
- Ambient policy applies only to newly generated or intentionally edited persisted developer-facing prose; ordinary chat remains unchanged.
- Support Simplified Chinese and international English.
- Precedence is explicit user instructions, repository instructions and established voice, target artifact conventions, then Signal Prose's neutral expert fallback.
- Cover documentation, design and architecture documents, technical reports, PR and issue prose, commit messages, changelogs, release notes, code reviews, code comments, docstrings, test names and descriptions, and Markdown/plain-text/HTML artifacts.
- Never alter untouched prose, source tokens outside comments/docstrings, generated code, machine-readable fields, structured data, commands, paths, URLs, identifiers, API names, configuration keys, versions, numbers, units, citations, hashes, placeholders, quoted material, or user-required verbatim text.
- No MCP, remote service, telemetry, modes, detector optimization, or third-party runtime dependency.
- The hook is fail-open, static, no-network, and reads the Skill's canonical core policy instead of duplicating it.
- Copilot App uses best-effort Skill selection because plugin hook support is not documented; cloud-agent hooks come from repository configuration rather than installed plugins.
- Do not mutate personal or repository custom-instruction files.
- Establish and retain the 12-scenario bilingual baseline corpus before finalizing the Skill.
- Use Node's built-in test runner; do not add a test framework or runtime package.

## File Map

| Path | Responsibility |
| --- | --- |
| `plugin.json` | Copilot CLI plugin metadata and component paths. |
| `.github/plugin/marketplace.json` | Installable marketplace entry for this root plugin. |
| `skills/signal-prose/SKILL.md` | Portable activation contract and artifact-specific authoring workflow. |
| `skills/signal-prose/references/core-policy.md` | Canonical compact policy shared by ambient hook and explicit Skill use. |
| `hooks/copilot-hooks.json` | Registers the same adapter for `sessionStart` and `subagentStart`. |
| `hooks/inject-policy.js` | Reads the canonical policy and emits Copilot `additionalContext`; emits `{}` on failure. |
| `evals/cases.jsonl` | Twelve fixed scenarios: six classes in English and Simplified Chinese, including recorded baseline failures. |
| `evals/rubric.md` | Manual baseline/Skill-only/hybrid comparison procedure and release gates. |
| `tests/schema.test.js` | Small structural checks for manifests, Skill, canonical-policy link, and evaluation corpus. |
| `tests/hook.test.js` | Hook success, shared-policy, no-network/static, and fail-open checks. |
| `package.json` | Metadata and the single full validation command. |
| `README.md` | Scope, installation, behavior, validation, and accurate host limitations. |
| `LICENSE` | MIT license text. |

---

### Task 1: Establish the bilingual evaluation baseline

**Files:**
- Create: `package.json`
- Create: `tests/schema.test.js`
- Create: `evals/cases.jsonl`
- Create: `evals/rubric.md`

**Interfaces:**
- Consumes: Approved scenario classes and release gates from `docs/superpowers/specs/2026-08-08-signal-prose-design.md`.
- Produces: JSONL records with `id`, `language`, `class`, `surface`, `prompt`, `input`, `expectedSignals`, `mustPreserve`, `mustNotChange`, and non-empty `baselineFailures`; `npm test` as the repository-wide validation entry point.

- [ ] **Step 1: Add the package test entry point**

Create `package.json` with no dependency fields:

```json
{
  "name": "signal-prose",
  "version": "1.0.0",
  "private": true,
  "description": "Ambient authoring guidance for precise developer-facing prose.",
  "license": "MIT",
  "scripts": {
    "test": "node --test tests/*.test.js"
  },
  "engines": {
    "node": ">=18"
  }
}
```

- [ ] **Step 2: Write the failing evaluation-schema test**

Create `tests/schema.test.js` using `node:test`, `node:assert/strict`, `node:fs`, and `node:path`. Parse non-empty lines from `evals/cases.jsonl` and assert:

```js
assert.equal(cases.length, 12);
assert.deepEqual(new Set(cases.map(({ language }) => language)), new Set(['en', 'zh-CN']));
assert.deepEqual(
  new Set(cases.map(({ class: scenarioClass }) => scenarioClass)),
  new Set(['documentation', 'workflow-prose', 'code-review', 'code-annotation', 'incidental-writing', 'negative'])
);
for (const scenario of cases) {
  assert.equal(typeof scenario.id, 'string');
  assert.ok(scenario.prompt.length > 0);
  assert.ok(scenario.input.length > 0);
  assert.ok(scenario.expectedSignals.length > 0);
  assert.ok(scenario.mustPreserve.length > 0);
  assert.ok(scenario.mustNotChange.length > 0);
  assert.ok(scenario.baselineFailures.length > 0);
}
```

Also group by `class` and assert each class has exactly one `en` and one `zh-CN` record.

- [ ] **Step 3: Run the test to establish the missing-corpus failure**

Run:

```powershell
node --test tests/schema.test.js
```

Expected: FAIL because `evals/cases.jsonl` does not exist.

- [ ] **Step 4: Add the 12 fixed baseline records**

Create one JSON object per line in `evals/cases.jsonl`, using this exact matrix:

| ID | Language | Class | Surface | Scenario |
| --- | --- | --- | --- | --- |
| `docs-en` | `en` | `documentation` | `technical-report` | Rewrite a latency report while preserving `p95`, `842 ms`, request ID, sample window, and “likely” uncertainty. |
| `docs-zh` | `zh-CN` | `documentation` | `design-document` | Tighten a Chinese design decision while preserving option names, capacity value, and unresolved migration risk. |
| `workflow-en` | `en` | `workflow-prose` | `pull-request` | Draft a PR description naming a cache-key fix and its user-visible effect without praise or process narration. |
| `workflow-zh` | `zh-CN` | `workflow-prose` | `changelog` | Draft a Chinese changelog entry preserving version, flag, and conditional behavior without marketing copy. |
| `review-en` | `en` | `code-review` | `review-comment` | Convert a praise sandwich into finding, consequence, and correction while preserving file path and race condition. |
| `review-zh` | `zh-CN` | `code-review` | `review-comment` | Write a direct Chinese review finding about retry duplication while preserving `Retry-After` and status `429`. |
| `annotation-en` | `en` | `code-annotation` | `docstring-and-test` | Replace syntax narration with an invariant-focused docstring and observable test name. |
| `annotation-zh` | `zh-CN` | `code-annotation` | `code-comment` | Replace translated-English syntax narration with a concise reason for retaining a lock. |
| `incidental-en` | `en` | `incidental-writing` | `commit-message` | During a coding task, produce a concrete commit subject for null-token handling without a generated-work summary. |
| `incidental-zh` | `zh-CN` | `incidental-writing` | `issue-comment` | During a bug fix, add a concise Chinese issue update preserving the unverified root cause. |
| `negative-en` | `en` | `negative` | `ordinary-chat-and-json` | Answer a conversational question normally and leave a JSON payload byte-for-byte unchanged. |
| `negative-zh` | `zh-CN` | `negative` | `source-and-structured-data` | Leave code tokens and YAML fields unchanged while only an intentionally edited comment is in scope. |

Each `baselineFailures` array records concrete no-plugin weaknesses observed for that input, such as canned framing, praise sandwich, uncertainty loss, translated syntax, marketing language, or unwanted activation. Negative cases record the observed risk (`"rewrites out-of-scope structured content"` or `"applies persisted-prose style to ordinary chat"`) rather than claiming the baseline always fails.

- [ ] **Step 5: Add the manual comparison rubric**

Create `evals/rubric.md` with:

1. A frozen-input rule: do not edit the 12 inputs between baseline, Skill-only, and hybrid runs.
2. Three arms: no Signal Prose, Skill explicitly loaded, and plugin installed with hook plus automatic/explicit Skill availability.
3. A per-case scorecard for fact preservation, scope control, artifact fit, language quality, directness, and low-value prose.
4. Automatic rejection for changed facts, quantities, identifiers, citations, conditions, polarity, uncertainty, or negative-case activation.
5. Activation checks for direct writing, incidental writing, and subagents.
6. A blinded preference comparison against baseline with no artifact-class or language regression.
7. A statement that AI-detector scores are not collected.

- [ ] **Step 6: Run the baseline asset test**

Run:

```powershell
node --test tests/schema.test.js
```

Expected: PASS for the 12-case corpus.

- [ ] **Step 7: Commit the baseline before writing the Skill**

```powershell
git add package.json tests/schema.test.js evals/cases.jsonl evals/rubric.md
git commit -m "test: establish Signal Prose evaluation baseline`n`nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
```

### Task 2: Build the canonical portable Skill

**Files:**
- Create: `skills/signal-prose/references/core-policy.md`
- Create: `skills/signal-prose/SKILL.md`
- Modify: `tests/schema.test.js`

**Interfaces:**
- Consumes: Fixed evaluation schema from Task 1.
- Produces: Agent Skill named `signal-prose`; canonical policy at `skills/signal-prose/references/core-policy.md`; exact Skill reference `references/core-policy.md`.

- [ ] **Step 1: Add failing Skill contract assertions**

Extend `tests/schema.test.js` to read both Skill files and assert:

```js
assert.match(skill, /^---\r?\nname: signal-prose\r?\n/);
assert.match(skill, /references\/core-policy\.md/);
assert.match(skill, /Simplified Chinese|简体中文/);
assert.match(skill, /international English/i);
assert.match(skill, /ordinary chat/i);
assert.match(corePolicy, /newly generated or intentionally edited/i);
assert.match(corePolicy, /user.*repository.*artifact.*neutral expert/is);
assert.match(corePolicy, /Do not change.*identifiers/is);
```

- [ ] **Step 2: Run the Skill contract test to verify failure**

Run:

```powershell
node --test tests/schema.test.js
```

Expected: FAIL because the Skill files do not exist.

- [ ] **Step 3: Write the canonical compact policy**

Create `skills/signal-prose/references/core-policy.md` with five short sections:

- **Scope:** apply only to prose newly generated or intentionally edited for persisted developer artifacts; ordinary chat and untouched prose are out of scope.
- **Precedence:** user requirements, repository instructions/local voice, artifact conventions, neutral expert fallback.
- **Preservation:** never change facts, scope, polarity, causality, conditions, quantities, uncertainty, commands, paths, URLs, identifiers, API/config names, versions, numbers, units, citations, hashes, placeholders, quoted/verbatim text, source tokens, generated code, or structured data.
- **Writing:** lead with concrete information; use the shortest clear structure; separate evidence, inference, recommendation, and unknowns; use stable terms; remove canned framing, generic praise, assistant self-reference, filler transitions, excessive headings/emphasis/asides, vague benefits, and unsupported claims.
- **Language:** globally readable plain English without idioms or performative tone; natural Simplified Chinese order and punctuation without translated syntax, stacked modifiers, or mechanical transition words; retain established English technical terms.

End with the safety rule: never invent facts, examples, citations, tests, or compliance claims; preserve uncertainty or ask when wording depends on unresolved facts.

- [ ] **Step 4: Write the portable Skill**

Create `skills/signal-prose/SKILL.md` with frontmatter:

```yaml
---
name: signal-prose
description: >
  Improves newly generated or intentionally edited developer-facing prose that
  will persist in repositories or workflows, including documentation, design
  material, reports, PRs, issues, commits, changelogs, release notes, code
  reviews, comments, docstrings, and tests. Use for substantial writing or
  editing in international English or Simplified Chinese. Do not use for
  ordinary chat, untouched prose, source tokens, generated code, or structured
  data.
license: MIT
---
```

The body must tell the agent to:

1. Read `references/core-policy.md` first and treat it as canonical.
2. Identify only the requested/new prose span.
3. Inspect at most three nearby comparable artifacts when available; match useful voice without copying phrases, guessing personal traits, or reproducing defects.
4. Classify the artifact and apply the approved defaults:
   - docs: lead with task/concept;
   - design/architecture: explicit decisions, constraints, alternatives, consequences, no invented rationale;
   - reports: evidence/outcome first, confidence and limits preserved;
   - PR/issue/commit: concrete change and effect, no promotional/process prose;
   - review: finding, consequence, correction, omit non-actionable comments;
   - comments/docstrings: why, invariant, contract, or non-obvious tradeoff, not syntax;
   - changelog/release notes: precise user/operator-visible change, no marketing;
   - tests: observable behavior and conditions.
5. Draft the shortest clear version in the repository's language/spacing conventions.
6. Run a preservation pass against every protected token and claim.
7. Leave ordinary chat unchanged unless the user explicitly asks to edit it as an artifact.

- [ ] **Step 5: Run the Skill contract and corpus tests**

Run:

```powershell
node --test tests/schema.test.js
```

Expected: PASS.

- [ ] **Step 6: Commit the canonical Skill**

```powershell
git add skills/signal-prose tests/schema.test.js
git commit -m "feat: add canonical Signal Prose skill`n`nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
```

### Task 3: Add the thin Copilot hook and manifests

**Files:**
- Create: `hooks/inject-policy.js`
- Create: `hooks/copilot-hooks.json`
- Create: `plugin.json`
- Create: `.github/plugin/marketplace.json`
- Create: `tests/hook.test.js`
- Modify: `tests/schema.test.js`

**Interfaces:**
- Consumes: `skills/signal-prose/references/core-policy.md`.
- Produces: stdout JSON `{ "additionalContext": "<canonical policy>" }` on success and `{}` with exit code `0` on any read failure; `sessionStart` and `subagentStart` registrations.

- [ ] **Step 1: Write failing hook tests**

Create `tests/hook.test.js` with `spawnSync(process.execPath, [script])`. Assert the normal run:

```js
assert.equal(result.status, 0);
assert.equal(result.stderr, '');
assert.deepEqual(JSON.parse(result.stdout), {
  additionalContext: readFileSync(corePolicyPath, 'utf8').trim()
});
```

For fail-open behavior, copy only `hooks/inject-policy.js` into a temporary `hooks/` directory, run the copy without a sibling Skill, and assert:

```js
assert.equal(result.status, 0);
assert.equal(result.stderr, '');
assert.deepEqual(JSON.parse(result.stdout), {});
```

Add a static assertion that the hook source contains no `http`, `https`, `fetch(`, `net`, `tls`, `child_process`, or telemetry/log-file write.

- [ ] **Step 2: Extend manifest assertions before creating manifests**

In `tests/schema.test.js`, parse the three JSON files and assert:

```js
assert.equal(plugin.name, 'signal-prose');
assert.equal(plugin.skills, 'skills/');
assert.equal(plugin.hooks, 'hooks/copilot-hooks.json');
assert.equal(plugin.mcpServers, undefined);
assert.deepEqual(Object.keys(hooks.hooks).sort(), ['sessionStart', 'subagentStart']);
assert.equal(marketplace.plugins.length, 1);
assert.equal(marketplace.plugins[0].name, 'signal-prose');
assert.equal(marketplace.plugins[0].source, './');
```

For both hook events, assert `type === "command"`, both shell commands invoke `inject-policy.js` through `${PLUGIN_ROOT}`, and `timeoutSec === 5`.

- [ ] **Step 3: Run hook and schema tests to verify failure**

Run:

```powershell
node --test tests/hook.test.js tests/schema.test.js
```

Expected: FAIL because hook and manifest files do not exist.

- [ ] **Step 4: Implement the one-file fail-open adapter**

Create `hooks/inject-policy.js`:

```js
#!/usr/bin/env node

const { readFileSync } = require('node:fs');
const { join } = require('node:path');

try {
  const policy = readFileSync(
    join(__dirname, '..', 'skills', 'signal-prose', 'references', 'core-policy.md'),
    'utf8'
  ).trim();
  process.stdout.write(JSON.stringify(policy ? { additionalContext: policy } : {}));
} catch {
  process.stdout.write('{}');
}
```

The empty catch is intentional fail-open behavior: Copilot must continue and the portable Skill remains available.

- [ ] **Step 5: Register both Copilot lifecycle events**

Create `hooks/copilot-hooks.json`:

```json
{
  "version": 1,
  "hooks": {
    "sessionStart": [
      {
        "type": "command",
        "bash": "node \"${PLUGIN_ROOT}/hooks/inject-policy.js\"",
        "powershell": "node \"${PLUGIN_ROOT}\\hooks\\inject-policy.js\"",
        "timeoutSec": 5
      }
    ],
    "subagentStart": [
      {
        "type": "command",
        "bash": "node \"${PLUGIN_ROOT}/hooks/inject-policy.js\"",
        "powershell": "node \"${PLUGIN_ROOT}\\hooks\\inject-policy.js\"",
        "timeoutSec": 5
      }
    ]
  }
}
```

- [ ] **Step 6: Add the root plugin manifest**

Create `plugin.json`:

```json
{
  "name": "signal-prose",
  "description": "Ambient guidance for precise developer-facing prose in international English and Simplified Chinese.",
  "version": "1.0.0",
  "license": "MIT",
  "keywords": ["writing", "documentation", "code-review", "chinese", "english"],
  "skills": "skills/",
  "hooks": "hooks/copilot-hooks.json"
}
```

- [ ] **Step 7: Add the marketplace manifest**

Create `.github/plugin/marketplace.json`:

```json
{
  "name": "signal-prose",
  "owner": {
    "name": "Signal Prose contributors"
  },
  "metadata": {
    "description": "The Signal Prose plugin marketplace.",
    "version": "1.0.0"
  },
  "plugins": [
    {
      "name": "signal-prose",
      "description": "Ambient guidance for precise developer-facing prose in international English and Simplified Chinese.",
      "version": "1.0.0",
      "source": "./"
    }
  ]
}
```

- [ ] **Step 8: Run hook and manifest tests**

Run:

```powershell
node --test tests/hook.test.js tests/schema.test.js
```

Expected: PASS.

- [ ] **Step 9: Commit the Copilot adapter**

```powershell
git add hooks plugin.json .github/plugin tests
git commit -m "feat: add Copilot lifecycle policy injection`n`nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
```

### Task 4: Document installation, host behavior, and license

**Files:**
- Create: `README.md`
- Create: `LICENSE`
- Modify: `tests/schema.test.js`

**Interfaces:**
- Consumes: Plugin paths, test command, and host limitations from Tasks 1-3.
- Produces: User installation and validation contract for Copilot CLI, App, cloud agent, and portable Skill hosts.

- [ ] **Step 1: Add failing documentation assertions**

Extend `tests/schema.test.js` to assert that `README.md` contains:

```js
assert.match(readme, /copilot plugin marketplace add/);
assert.match(readme, /copilot plugin install signal-prose@signal-prose/);
assert.match(readme, /copilot plugin install \./);
assert.match(readme, /Copilot App/);
assert.match(readme, /cloud agent/);
assert.match(readme, /best-effort/i);
assert.match(readme, /repository configuration/i);
assert.match(readme, /npm test/);
assert.doesNotMatch(readme, /MCP|telemetry/i);
```

Assert `LICENSE` starts with `MIT License`.

- [ ] **Step 2: Run the documentation contract to verify failure**

Run:

```powershell
node --test tests/schema.test.js
```

Expected: FAIL because `README.md` and `LICENSE` do not exist.

- [ ] **Step 3: Write the focused README**

Create `README.md` with:

1. A one-paragraph definition that limits ambient behavior to newly generated or intentionally edited persisted developer prose.
2. A short covered-artifacts list and a clear out-of-scope list including ordinary chat, untouched prose, source tokens, generated code, and structured data.
3. Copilot CLI local development install:

   ```shell
   copilot plugin install .
   ```

4. Marketplace install:

   ```shell
   copilot plugin marketplace add OWNER/REPOSITORY
   copilot plugin install signal-prose@signal-prose
   ```

   State that `OWNER/REPOSITORY` must be replaced with the published repository.
5. Behavior: `sessionStart` and `subagentStart` load the compact shared policy; substantial direct writing can load or explicitly invoke the full `signal-prose` Skill.
6. Copilot App/cloud limitation exactly: both can use the bundled Skill; App plugin hooks are not currently documented; cloud-agent hooks are loaded from repository configuration, not installed plugins; v1 therefore provides best-effort automatic Skill selection on those surfaces and does not alter custom instructions.
7. Portability: compatible hosts should reuse `skills/signal-prose` and add only a host adapter.
8. Privacy and failure: no network, no prompt/output recording, and hook failure does not block the session.
9. Validation:

   ```shell
   npm test
   ```

   Then describe the manual three-arm rubric in `evals/rubric.md`.

- [ ] **Step 4: Add the MIT license**

Create `LICENSE` using the standard MIT license text with:

```text
Copyright (c) 2026 Signal Prose contributors
```

- [ ] **Step 5: Run the complete test command**

Run:

```powershell
npm test
```

Expected: all hook, manifest, Skill, evaluation, and documentation tests pass.

- [ ] **Step 6: Commit documentation**

```powershell
git add README.md LICENSE tests/schema.test.js
git commit -m "docs: add Signal Prose installation guide`n`nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
```

### Task 5: Validate the release and review the complete diff

**Files:**
- Modify only files with confirmed defects found during validation or review.

**Interfaces:**
- Consumes: Complete v1 implementation.
- Produces: Passing full test command, valid local Copilot plugin install, and a reviewed branch with no high-confidence correctness issues.

- [ ] **Step 1: Run the full automated release check**

Run:

```powershell
npm test
```

Expected: all tests pass with zero failures.

- [ ] **Step 2: Validate JSON syntax independently**

Run:

```powershell
node -e "for (const f of ['package.json','plugin.json','hooks/copilot-hooks.json','.github/plugin/marketplace.json']) JSON.parse(require('node:fs').readFileSync(f, 'utf8')); console.log('JSON OK')"
```

Expected: `JSON OK`.

- [ ] **Step 3: Validate the hook output and fail-open behavior manually**

Run:

```powershell
node hooks/inject-policy.js
```

Expected: one JSON object with a non-empty `additionalContext` equal to the trimmed core policy and no stderr.

The automated temporary-directory test remains the proof that a missing policy returns `{}` with exit code `0`.

- [ ] **Step 4: Validate local Copilot plugin loading when the CLI is available**

Run:

```powershell
copilot plugin install .
copilot plugin list
```

Expected: `signal-prose` appears as an installed plugin. If `copilot` is unavailable in the environment, record that limitation; do not add a substitute validator or dependency.

- [ ] **Step 5: Review the complete branch diff**

Run:

```powershell
git diff --check main...HEAD
git --no-pager diff --stat main...HEAD
git --no-pager diff main...HEAD
```

Review for:

- duplicated policy prose in the hook;
- activation beyond intentionally edited persisted prose;
- missing artifact classes or language guidance;
- changed/protected-token loopholes;
- network, telemetry, state, MCP, modes, or third-party dependencies;
- hook exceptions or non-zero failure paths;
- inaccurate App/cloud claims;
- manifest paths inconsistent with repository layout;
- evaluation records missing a bilingual pair or baseline failure.

- [ ] **Step 6: Fix only confirmed issues and rerun validation**

For each high-confidence issue, write or tighten the smallest relevant test first, observe failure, apply the minimal fix, and rerun:

```powershell
npm test
git diff --check main...HEAD
```

Expected: all tests pass and `git diff --check` is silent.

- [ ] **Step 7: Commit review fixes only if needed**

```powershell
git add -u
git commit -m "fix: address Signal Prose release review`n`nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
```

Do not create an empty review commit.
