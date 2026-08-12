const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'check-evidence.js');

test('evidence status reports why the retained evaluation is not release-ready', () => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });

  assert.match(result.stdout, /^\{/);
  const report = JSON.parse(result.stdout);
  assert.equal(result.status, 0);
  assert.equal(report.releaseReady, false);
  assert.deepEqual(report.reasons, ['stale-evidence', 'human-review-regression']);
  assert.equal(report.freshness.fresh, false);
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
