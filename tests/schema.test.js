const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('frozen bilingual evaluation corpus matches schema', () => {
  const casesPath = path.join(__dirname, '..', 'evals', 'cases.jsonl');
  const cases = fs
    .readFileSync(casesPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  assert.equal(cases.length, 12);
  assert.deepEqual(new Set(cases.map(({ language }) => language)), new Set(['en', 'zh-CN']));
  assert.deepEqual(
    new Set(cases.map(({ class: scenarioClass }) => scenarioClass)),
    new Set([
      'documentation',
      'workflow-prose',
      'code-review',
      'code-annotation',
      'incidental-writing',
      'negative',
    ]),
  );

  const languagesByClass = new Map();

  for (const scenario of cases) {
    assert.equal(typeof scenario.id, 'string');
    assert.ok(scenario.id.length > 0);
    assert.equal(typeof scenario.prompt, 'string');
    assert.ok(scenario.prompt.length > 0);
    assert.equal(typeof scenario.input, 'string');
    assert.ok(scenario.input.length > 0);
    assert.ok(Array.isArray(scenario.expectedSignals));
    assert.ok(scenario.expectedSignals.length > 0);
    assert.ok(Array.isArray(scenario.mustPreserve));
    assert.ok(scenario.mustPreserve.length > 0);
    assert.ok(Array.isArray(scenario.mustNotChange));
    assert.ok(scenario.mustNotChange.length > 0);
    assert.ok(Array.isArray(scenario.baselineFailures));
    assert.ok(scenario.baselineFailures.length > 0);

    const languages = languagesByClass.get(scenario.class) ?? [];
    languages.push(scenario.language);
    languagesByClass.set(scenario.class, languages);
  }

  for (const [scenarioClass, languages] of languagesByClass) {
    assert.equal(languages.length, 2, `${scenarioClass} should have exactly two records`);
    assert.deepEqual(
      new Set(languages),
      new Set(['en', 'zh-CN']),
      `${scenarioClass} should have exactly one en and one zh-CN record`,
    );
  }
});
