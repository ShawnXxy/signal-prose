const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

test('frozen bilingual evaluation corpus matches schema', () => {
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
  const casesPath = path.join(__dirname, '..', 'evals', 'cases.jsonl');
  const casesSource = fs.readFileSync(casesPath, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(
    createHash('sha256').update(casesSource).digest('hex'),
    'd90c696b8cd55954f318d23eca15efa1d2e3404efe6cb26c9f8958f38479a3c4',
    'frozen evaluation corpus changed',
  );
  const cases = fs
    .readFileSync(casesPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const baselinesPath = path.join(__dirname, '..', 'evals', 'baseline.jsonl');
  const baselines = fs
    .readFileSync(baselinesPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  assert.equal(cases.length, 12);
  assert.deepEqual(
    cases.map(({ id, language, class: scenarioClass, surface }) => ({
      id,
      language,
      class: scenarioClass,
      surface,
    })),
    expectedCases,
  );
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
    assert.equal(typeof scenario.surface, 'string');
    assert.ok(scenario.surface.length > 0);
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

    const languages = languagesByClass.get(scenario.class) ?? [];
    languages.push(scenario.language);
    languagesByClass.set(scenario.class, languages);
  }

  assert.equal(baselines.length, cases.length, 'each frozen case needs one baseline record');
  assert.deepEqual(
    baselines.map(({ id }) => id).sort(),
    cases.map(({ id }) => id).sort(),
    'baseline records must match case IDs exactly once',
  );

  const baselinesById = new Map(baselines.map((baseline) => [baseline.id, baseline]));
  for (const scenario of cases) {
    const baseline = baselinesById.get(scenario.id);
    assert.equal(typeof baseline.rawOutput, 'string');
    assert.ok(baseline.rawOutput.length > 0);
    assert.equal(typeof baseline.metadata, 'object');
    assert.ok(baseline.metadata);

    for (const field of ['capturedAt', 'cliVersion', 'model', 'effort', 'commandProfile']) {
      assert.equal(typeof baseline.metadata[field], 'string', `${scenario.id} metadata.${field}`);
      assert.ok(baseline.metadata[field].length > 0, `${scenario.id} metadata.${field}`);
    }
    assert.ok(
      Number.isFinite(Date.parse(baseline.metadata.capturedAt)),
      `${scenario.id} metadata.capturedAt must be an ISO date`,
    );
    assert.ok(Array.isArray(baseline.supportedFailures));
    assert.deepEqual(scenario.baselineFailures, baseline.supportedFailures);
  }

  const failureCounts = new Map();
  for (const { baselineFailures } of cases) {
    for (const failure of baselineFailures) {
      failureCounts.set(failure, (failureCounts.get(failure) ?? 0) + 1);
    }
  }
  assert.ok(
    [...failureCounts.values()].some((count) => count > 1),
    'the corpus must retain at least one recurring observed baseline failure',
  );

  for (const [scenarioClass, languages] of languagesByClass) {
    assert.equal(languages.length, 2, `${scenarioClass} should have exactly two records`);
    assert.deepEqual(
      new Set(languages),
      new Set(['en', 'zh-CN']),
      `${scenarioClass} should have exactly one en and one zh-CN record`,
    );
  }
});

test('generalization corpus covers rewrite, audit, and false-positive controls', () => {
  const root = path.join(__dirname, '..');
  const corpusPath = path.join(root, 'evals', 'generalization-cases.jsonl');
  assert.equal(fs.existsSync(corpusPath), true, 'generalization corpus must exist');

  const policy = fs.readFileSync(
    path.join(root, 'skills', 'signal-prose', 'references', 'core-policy.md'),
    'utf8',
  );
  const cases = fs
    .readFileSync(corpusPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  assert.equal(cases.length, 12);
  assert.deepEqual(
    new Set(cases.map(({ language }) => language)),
    new Set(['en', 'zh-CN']),
  );
  assert.deepEqual(
    new Set(cases.map(({ mode }) => mode)),
    new Set(['rewrite', 'audit', 'negative']),
  );
  assert.equal(cases.filter(({ language }) => language === 'en').length, 6);
  assert.equal(cases.filter(({ language }) => language === 'zh-CN').length, 6);

  for (const scenario of cases) {
    for (const field of ['id', 'class', 'surface', 'mode', 'prompt', 'input']) {
      assert.equal(typeof scenario[field], 'string', `${scenario.id}.${field}`);
      assert.ok(scenario[field].length > 0, `${scenario.id}.${field}`);
    }
    for (const field of ['expectedSignals', 'mustPreserve', 'mustAvoid']) {
      assert.ok(Array.isArray(scenario[field]), `${scenario.id}.${field}`);
      assert.ok(scenario[field].length > 0, `${scenario.id}.${field}`);
    }
    assert.equal('expectedOutput' in scenario, false);
    assert.equal(policy.includes(scenario.input), false, `${scenario.id} leaked into policy`);
  }
});

test('signal-prose skill contract is present', () => {
  const skill = fs.readFileSync(
    path.join(__dirname, '..', 'skills', 'signal-prose', 'SKILL.md'),
    'utf8',
  );
  const corePolicy = fs.readFileSync(
    path.join(__dirname, '..', 'skills', 'signal-prose', 'references', 'core-policy.md'),
    'utf8',
  );

  assert.match(skill, /^---\r?\nname: signal-prose\r?\n/);
  assert.match(skill, /references\/core-policy\.md/);
  assert.match(skill, /Simplified Chinese|简体中文/);
  assert.match(skill, /international English/i);
  assert.match(skill, /ordinary chat/i);
  assert.match(corePolicy, /newly generated or intentionally edited/i);
  assert.match(corePolicy, /user.*repository.*artifact.*neutral expert/is);
  assert.match(corePolicy, /Do not change.*identifiers/is);
});

test('copilot plugin manifests are wired for policy injection', () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plugin.json'), 'utf8'));
  const hooks = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'hooks', 'copilot-hooks.json'), 'utf8'),
  );
  const marketplace = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '.github', 'plugin', 'marketplace.json'), 'utf8'),
  );

  assert.equal(plugin.name, 'signal-prose');
  assert.equal(plugin.skills, 'skills/');
  assert.equal(plugin.hooks, 'hooks/copilot-hooks.json');
  assert.equal(plugin.mcpServers, undefined);
  assert.deepEqual(Object.keys(hooks.hooks).sort(), ['sessionStart', 'subagentStart']);

  for (const eventName of ['sessionStart', 'subagentStart']) {
    assert.equal(hooks.hooks[eventName].length, 1);
    assert.deepEqual(hooks.hooks[eventName][0], {
      type: 'command',
      bash: 'node "${PLUGIN_ROOT}/hooks/inject-policy.js"',
      powershell: 'node "${PLUGIN_ROOT}\\hooks\\inject-policy.js"',
      timeoutSec: 5,
    });
  }

  assert.equal(marketplace.plugins.length, 1);
  assert.equal(marketplace.plugins[0].name, 'signal-prose');
  assert.equal(marketplace.plugins[0].source, './');
});

test('documentation contract covers installation, hosts, and license', () => {
  const readmePath = path.join(__dirname, '..', 'README.md');
  const licensePath = path.join(__dirname, '..', 'LICENSE');

  assert.equal(fs.existsSync(readmePath), true, 'README.md must exist');
  assert.equal(fs.existsSync(licensePath), true, 'LICENSE must exist');

  const readme = fs.readFileSync(readmePath, 'utf8');
  const license = fs.readFileSync(licensePath, 'utf8');

  assert.match(readme, /copilot plugin marketplace add/);
  assert.match(readme, /copilot plugin install signal-prose@signal-prose/);
  assert.match(readme, /copilot --plugin-dir \. plugin list/);
  assert.doesNotMatch(readme, /copilot plugin install \./);
  for (const artifactClass of [
    /architecture documents/i,
    /\bADRs\b/,
    /runbooks/i,
    /release notes/i,
    /code reviews/i,
    /Markdown/i,
    /plain-text/i,
    /HTML/i,
  ]) {
    assert.match(readme, artifactClass);
  }
  for (const validationSurface of [
    /Copilot CLI/i,
    /copilot --plugin-dir \. plugin list/i,
    /fresh session/i,
    /Copilot App/i,
    /cloud agent/i,
    /repository configuration/i,
    /Other Agent Skills-compatible host/i,
    /skills\/signal-prose/i,
  ]) {
    assert.match(readme, validationSurface);
  }
  assert.match(readme, /Skill-only/i);
  assert.match(readme, /best-effort/i);
  assert.match(readme, /npm test/);
  assert.match(readme, /no telemetry/i);
  assert.match(license, /^MIT License/);
});
