const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const hookPath = path.join(root, 'hooks', 'inject-policy.js');
const corePolicyPath = path.join(root, 'skills', 'signal-prose', 'references', 'core-policy.md');

test('hook emits canonical policy as additionalContext', () => {
  const result = spawnSync(process.execPath, [hookPath], {
    cwd: root,
    encoding: 'utf8',
  });

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    additionalContext: fs.readFileSync(corePolicyPath, 'utf8').trim(),
  });
});

test('hook fails open when the policy file is unavailable', () => {
  const tempRoot = fs.mkdtempSync(path.join(root, '.hook-test-'));
  const tempHooksDir = path.join(tempRoot, 'hooks');
  fs.mkdirSync(tempHooksDir, { recursive: true });
  fs.copyFileSync(hookPath, path.join(tempHooksDir, 'inject-policy.js'));

  try {
    const result = spawnSync(process.execPath, [path.join(tempHooksDir, 'inject-policy.js')], {
      cwd: tempRoot,
      encoding: 'utf8',
    });

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.deepEqual(JSON.parse(result.stdout), {});
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('hook source stays dependency-free and non-telemetry', () => {
  const source = fs.readFileSync(hookPath, 'utf8');

  for (const pattern of ['http', 'https', 'fetch(', 'net', 'tls', 'child_process', 'telemetry']) {
    assert.ok(!source.includes(pattern), `expected hook source not to include ${pattern}`);
  }
});
