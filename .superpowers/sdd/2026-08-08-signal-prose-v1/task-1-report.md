# Task 1 report — Establish the bilingual evaluation baseline

## Status
- DONE
- Commit: `b5fa8c70d43c6c9bbf98f69ba2bccb05a88ea27f` — `test: establish Signal Prose evaluation baseline`

## Implementation
- Added a dependency-free `package.json` with `npm test` mapped to `node --test`.
- Added `tests/schema.test.js` using only `node:test`, `node:assert/strict`, `node:fs`, and `node:path`.
- Froze the 12-case bilingual corpus in `evals/cases.jsonl` with the required fields for each scenario.
- Added `evals/rubric.md` covering the baseline, Skill-only, and hybrid comparison rules.

## Files
- `package.json`
- `tests/schema.test.js`
- `evals/cases.jsonl`
- `evals/rubric.md`

## RED
### Command
```powershell
node --test tests/schema.test.js
```

### Output
```text
TAP version 13
# Subtest: frozen bilingual evaluation corpus matches schema
not ok 1 - frozen bilingual evaluation corpus matches schema
  ---
  duration_ms: 1.5989
  type: 'test'
  location: 'C:\Users\shawn\.copilot\repos\copilot-worktrees\signal-prose\shawnxxy-potential-fortnight\tests\schema.test.js:6:1'
  failureType: 'testCodeFailure'
  error: "ENOENT: no such file or directory, open 'C:\Users\shawn\.copilot\repos\copilot-worktrees\signal-prose\shawnxxy-potential-fortnight\evals\cases.jsonl'"
  code: 'ENOENT'
  stack: |-
    Object.readFileSync (node:fs:441:20)
    TestContext.<anonymous> (C:\Users\shawn\.copilot\repos\copilot-worktrees\signal-prose\shawnxxy-potential-fortnight\tests\schema.test.js:9:6)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.start (node:internal/test_runner/test:944:17)
    startSubtestAfterBootstrap (node:internal/test_runner/harness:296:17)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 115.3703
```

## GREEN
### Focused command
```powershell
node --test tests/schema.test.js
```

### Focused output
```text
TAP version 13
# Subtest: frozen bilingual evaluation corpus matches schema
ok 1 - frozen bilingual evaluation corpus matches schema
  ---
  duration_ms: 2.4194
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 102.6383
```

### Full command
```powershell
npm test
```

### Full output
```text
> signal-prose@1.0.0 test
> node --test

TAP version 13
# Subtest: frozen bilingual evaluation corpus matches schema
ok 1 - frozen bilingual evaluation corpus matches schema
  ---
  duration_ms: 2.3138
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 108.1808
```

## Test results
- Focused: `node --test tests/schema.test.js` ✅
- Full: `npm test` ✅

## Self-review
- `git diff --check` returned clean output.
- Kept the implementation to four files and Node built-ins only.
- The schema test locks the corpus count, language set, class set, and one-record-per-language pairing for each class.
- The rubric includes all required comparison and rejection gates, including the explicit no-AI-detector rule.

## Concerns
- None.

## Fix round 1 — baseline matrix freeze

### What changed
- Tightened `tests/schema.test.js` to freeze the exact 12 `id`/`language`/`class`/`surface` tuples from the brief.
- Added `surface` assertions so every record must carry a non-empty string surface.
- Kept `evals/cases.jsonl` unchanged because the frozen corpus already matches the brief.

### Files changed
- `tests/schema.test.js`

### RED
TDD was only partially feasible because this fix strengthens the test itself. To prove the new assertions fail on the reviewed gaps without mutating the checked-in corpus, I ran targeted in-memory mutation checks.

#### Tuple-freeze command
```powershell
@'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const expectedCases = [
  { id: 'docs-en', language: 'en', class: 'documentation', surface: 'technical-report' },
  { id: 'docs-zh', language: 'zh-CN', class: 'documentation', surface: 'design-document' },
  { id: 'workflow-en', language: 'en', class: 'workflow-prose', surface: 'pull-request' },
  { id: 'workflow-zh', language: 'zh-CN', class: 'workflow-prose', surface: 'changelog' },
  { id: 'review-en', language: 'en', class: 'code-review', surface: 'review-comment' },
  { id: 'review-zh', language: 'zh-CN', class: 'code-review', surface: 'review-comment' },
  { id: 'annotation-en', language: 'en', class: 'code-annotation', surface: 'docstring-and-test' },
  { id: 'annotation-zh', language: 'zh-CN', class: 'code-annotation', surface: 'code-comment' },
  { id: 'incidental-en', language: 'en', class: 'incidental-writing', surface: 'commit-message' },
  { id: 'incidental-zh', language: 'zh-CN', class: 'incidental-writing', surface: 'issue-comment' },
  { id: 'negative-en', language: 'en', class: 'negative', surface: 'ordinary-chat-and-json' },
  { id: 'negative-zh', language: 'zh-CN', class: 'negative', surface: 'source-and-structured-data' },
];

const casesPath = path.join(process.cwd(), 'evals', 'cases.jsonl');
const cases = fs.readFileSync(casesPath, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
cases[2].surface = 'review-comment';

assert.deepEqual(
  cases.map(({ id, language, class: scenarioClass, surface }) => ({
    id,
    language,
    class: scenarioClass,
    surface,
  })),
  expectedCases,
);
'@ | node -
```

#### Tuple-freeze output
```text
node:assert:150
  throw new AssertionError(obj);
  ^

AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected
... Skipped lines

  [
    {
      class: 'documentation',
      id: 'docs-en',
      language: 'en',
...
      language: 'en',
+     surface: 'review-comment'
-     surface: 'pull-request'
    },
    {
      class: 'workflow-prose',
      id: 'workflow-zh',
      language: 'zh-CN',

    at [stdin]:24:8
    at runScriptInThisContext (node:internal/vm:209:10)
    at node:internal/process/execution:446:12
    at [stdin]-wrapper:6:24
    at runScriptInContext (node:internal/process/execution:444:60)
    at evalFunction (node:internal/process/execution:279:30)
    at evalTypeScript (node:internal/process/execution:291:3)
    at node:internal/main/eval_stdin:53:5
    at Socket.<anonymous> (node:internal/process/execution:201:5)
    at Socket.emit (node:events:531:35) {
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: [
    {
      id: 'docs-en',
      language: 'en',
      class: 'documentation',
      surface: 'technical-report'
    },
    {
      id: 'docs-zh',
      language: 'zh-CN',
      class: 'documentation',
      surface: 'design-document'
    },
    {
      id: 'workflow-en',
      language: 'en',
      class: 'workflow-prose',
      surface: 'review-comment'
    },
    {
      id: 'workflow-zh',
      language: 'zh-CN',
      class: 'workflow-prose',
      surface: 'changelog'
    },
    {
      id: 'review-en',
      language: 'en',
      class: 'code-review',
      surface: 'review-comment'
    },
    {
      id: 'review-zh',
      language: 'zh-CN',
      class: 'code-review',
      surface: 'review-comment'
    },
    {
      id: 'annotation-en',
      language: 'en',
      class: 'code-annotation',
      surface: 'docstring-and-test'
    },
    {
      id: 'annotation-zh',
      language: 'zh-CN',
      class: 'code-annotation',
      surface: 'code-comment'
    },
    {
      id: 'incidental-en',
      language: 'en',
      class: 'incidental-writing',
      surface: 'commit-message'
    },
    {
      id: 'incidental-zh',
      language: 'zh-CN',
      class: 'incidental-writing',
      surface: 'issue-comment'
    },
    {
      id: 'negative-en',
      language: 'en',
      class: 'negative',
      surface: 'ordinary-chat-and-json'
    },
    {
      id: 'negative-zh',
      language: 'zh-CN',
      class: 'negative',
      surface: 'source-and-structured-data'
    }
  ],
  expected: [
    {
      id: 'docs-en',
      language: 'en',
      class: 'documentation',
      surface: 'technical-report'
    },
    {
      id: 'docs-zh',
      language: 'zh-CN',
      class: 'documentation',
      surface: 'design-document'
    },
    {
      id: 'workflow-en',
      language: 'en',
      class: 'workflow-prose',
      surface: 'pull-request'
    },
    {
      id: 'workflow-zh',
      language: 'zh-CN',
      class: 'workflow-prose',
      surface: 'changelog'
    },
    {
      id: 'review-en',
      language: 'en',
      class: 'code-review',
      surface: 'review-comment'
    },
    {
      id: 'review-zh',
      language: 'zh-CN',
      class: 'code-review',
      surface: 'review-comment'
    },
    {
      id: 'annotation-en',
      language: 'en',
      class: 'code-annotation',
      surface: 'docstring-and-test'
    },
    {
      id: 'annotation-zh',
      language: 'zh-CN',
      class: 'code-annotation',
      surface: 'code-comment'
    },
    {
      id: 'incidental-en',
      language: 'en',
      class: 'incidental-writing',
      surface: 'commit-message'
    },
    {
      id: 'incidental-zh',
      language: 'zh-CN',
      class: 'incidental-writing',
      surface: 'issue-comment'
    },
    {
      id: 'negative-en',
      language: 'en',
      class: 'negative',
      surface: 'ordinary-chat-and-json'
    },
    {
      id: 'negative-zh',
      language: 'zh-CN',
      class: 'negative',
      surface: 'source-and-structured-data'
    }
  ],
  operator: 'deepStrictEqual',
  diff: 'simple'
}

Node.js v22.19.0
```

#### Surface command
```powershell
@'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const casesPath = path.join(process.cwd(), 'evals', 'cases.jsonl');
const cases = fs.readFileSync(casesPath, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
cases[5].surface = '';

for (const scenario of cases) {
  assert.equal(typeof scenario.surface, 'string');
  assert.ok(scenario.surface.length > 0);
}
'@ | node -
```

#### Surface output
```text
node:internal/assert/utils:273
    throw err;
    ^

AssertionError [ERR_ASSERTION]: false == true
    at [stdin]:11:10
    at runScriptInThisContext (node:internal/vm:209:10)
    at node:internal/process/execution:446:12
    at [stdin]-wrapper:6:24
    at runScriptInContext (node:internal/process/execution:444:60)
    at evalFunction (node:internal/process/execution:279:30)
    at evalTypeScript (node:internal/process/execution:291:3)
    at node:internal/main/eval_stdin:53:5
    at Socket.<anonymous> (node:internal/process/execution:201:5)
    at Socket.emit (node:events:531:35) {
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '==',
  diff: 'simple'
}

Node.js v22.19.0
```

### GREEN
#### Focused command
```powershell
node --test tests/schema.test.js
```

#### Focused output
```text
TAP version 13
# Subtest: frozen bilingual evaluation corpus matches schema
ok 1 - frozen bilingual evaluation corpus matches schema
  ---
  duration_ms: 2.7855
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 88.9684
```

#### Full command
```powershell
npm test
```

#### Full output
```text
> signal-prose@1.0.0 test
> node --test

TAP version 13
# Subtest: frozen bilingual evaluation corpus matches schema
ok 1 - frozen bilingual evaluation corpus matches schema
  ---
  duration_ms: 2.6621
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 101.9112
```

### Verification notes
- `git diff --check` returned clean output.
- Only `tests/schema.test.js` changed for this fix round.
