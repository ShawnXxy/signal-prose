const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'check-evidence.js');
const evidence = require('../scripts/check-evidence');

test('evidence status reports why the retained evaluation is not release-ready', () => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });

  assert.match(result.stdout, /^\{/);
  const report = JSON.parse(result.stdout);
  assert.equal(result.status, 0);
  assert.equal(report.releaseReady, false);
  assert.deepEqual(report.reasons, ['stale-evidence', 'human-review-regression']);
  assert.equal(report.freshness.fresh, false);
  assert.equal('baseline' in report.freshness.coverage.arms, true);
  assert.deepEqual(
    report.review.regressions.map(({ dimension, value }) => ({ dimension, value })),
    [
      { dimension: 'class', value: 'workflow-prose' },
      { dimension: 'language', value: 'en' },
    ],
  );
});

test('evidence gate exits nonzero for a non-release-ready capture', () => {
  const result = spawnSync(process.execPath, [script, '--gate'], { encoding: 'utf8' });

  assert.match(result.stdout, /^\{/);
  assert.equal(result.status, 1);
});

test('fixture scan records include baseline and both candidate arms', () => {
  assert.equal(typeof evidence.flattenEvidenceRecords, 'function');

  const records = evidence.flattenEvidenceRecords({
    baseline: [{ id: 'baseline-case' }],
    'skill-only': [{ id: 'skill-case' }],
    hybrid: [{ id: 'hybrid-case' }],
  });

  assert.deepEqual(
    records.map(({ id }) => id),
    ['baseline-case', 'skill-case', 'hybrid-case'],
  );
});
