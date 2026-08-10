const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { buildCopilotArgs, buildPrompt } = require('../scripts/run-evals');

const scenario = {
  prompt: 'Draft a PR description.',
  input: 'Include tenantId in the cache key.',
};

function sha256(file) {
  const content = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(content).digest('hex');
}

test('skill-only evaluation explicitly invokes the skill', () => {
  assert.equal(
    buildPrompt(scenario, 'skill-only'),
    'Use the /signal-prose skill. Return only the requested output; do not explain your work.\n\nDraft a PR description.\n\nInclude tenantId in the cache key.',
  );
});

test('hybrid evaluation relies on ambient plugin activation', () => {
  assert.equal(
    buildPrompt(scenario, 'hybrid'),
    'Return only the requested output; do not explain your work.\n\nDraft a PR description.\n\nInclude tenantId in the cache key.',
  );
});

test('evaluation uses the frozen model profile and mounted plugin', () => {
  assert.deepEqual(buildCopilotArgs(scenario, 'hybrid', 'plugin-root'), [
    '--plugin-dir',
    'plugin-root',
    '--model',
    'gpt-5.4',
    '--effort',
    'medium',
    '--no-custom-instructions',
    '--disable-builtin-mcps',
    '--no-remote',
    '--no-remote-export',
    '--no-auto-update',
    '--available-tools',
    '',
    '--no-color',
    '--silent',
    '--prompt',
    buildPrompt(scenario, 'hybrid'),
  ]);
});

for (const arm of ['skill-only', 'hybrid']) {
  test(`${arm} evidence covers every frozen case`, () => {
    const root = path.join(__dirname, '..');
    const casesPath = path.join(root, 'evals', 'cases.jsonl');
    const skillPath = path.join(root, 'skills', 'signal-prose', 'SKILL.md');
    const policyPath = path.join(
      root,
      'skills',
      'signal-prose',
      'references',
      'core-policy.md',
    );
    const caseIds = fs
      .readFileSync(casesPath, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line).id);
    const records = fs
      .readFileSync(path.join(root, 'evals', `${arm}.jsonl`), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    assert.deepEqual(
      records.map(({ id }) => id),
      caseIds,
    );
    for (const record of records) {
      assert.equal(typeof record.rawOutput, 'string');
      assert.ok(record.rawOutput.length > 0);
      assert.equal(record.metadata.arm, arm);
      assert.equal(record.metadata.model, 'gpt-5.4');
      assert.equal(record.metadata.effort, 'medium');
      assert.equal(record.metadata.casesSha256, sha256(casesPath));
      assert.equal(record.metadata.skillSha256, sha256(skillPath));
      assert.equal(record.metadata.policySha256, sha256(policyPath));
      assert.match(
        record.metadata.commandProfile,
        new RegExp(
          `--plugin-dir ${arm === 'skill-only' ? '<skill-only-plugin-dir>' : '\\.'}`,
        ),
      );
      assert.ok(Number.isFinite(Date.parse(record.metadata.capturedAt)));
    }
  });
}
