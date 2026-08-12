const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'prose-check.js');

function run(args, input) {
  return spawnSync(process.execPath, [script, ...args], {
    input,
    encoding: 'utf8',
  });
}

function parseResult(result) {
  assert.match(result.stdout, /^\{/);
  return JSON.parse(result.stdout);
}

test('lint reports strong English framing without treating it as authorship proof', () => {
  const result = run(
    ['lint', '--artifact', 'review', '--language', 'en'],
    "Nice work overall. Here's what changed. Let me know if you need anything else.",
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.equal(report.label, 'style-residuals');
  assert.deepEqual(
    report.issues.map(({ id }) => id),
    ['generic-praise', 'canned-framing', 'chatbot-closer'],
  );
  assert.equal(report.authorshipClaim, false);
});

test('lint ignores protected inline code and URLs', () => {
  const result = run(
    ['lint', '--artifact', 'documentation', '--language', 'en'],
    'Keep `let me know if` unchanged. See https://example.com/heres-what for details.',
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('lint masks protected text correctly after astral Unicode characters', () => {
  const result = run(
    ['lint', '--artifact', 'review', '--language', 'en'],
    "🙂 `Here's what`Nice work overall.",
  );
  const report = parseResult(result);

  assert.deepEqual(report.issues.map(({ id }) => id), ['generic-praise']);
});

test('lint reports Simplified Chinese framing and inflated product language', () => {
  const result = run(
    ['lint', '--artifact', 'documentation', '--language', 'zh-CN'],
    '值得注意的是，该方案能够赋能团队并重塑技术格局。',
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(
    report.issues.map(({ id }) => id),
    ['zh-canned-framing', 'zh-inflated-language', 'zh-inflated-language'],
  );
});

test('lint reports generic conclusions, inflated significance, and formulaic contrasts', () => {
  const result = run(
    ['lint', '--artifact', 'documentation', '--language', 'en'],
    'In conclusion, this pivotal change is not just faster but also transformative.',
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ id }) => id),
    [
      'generic-conclusion',
      'inflated-significance',
      'formulaic-contrast',
      'inflated-significance',
    ],
  );
});

test('lint reports mechanical translated syntax in Simplified Chinese', () => {
  const result = run(
    ['lint', '--artifact', 'documentation', '--language', 'zh-CN'],
    '通过增加缓存来实现延迟下降。',
  );
  const report = parseResult(result);

  assert.deepEqual(report.issues.map(({ id }) => id), ['zh-translated-syntax']);
});

test('heading tolerance depends on the target artifact', () => {
  const review = parseResult(run(['lint', '--artifact', 'review'], '## Summary\n\nFix the race.'));
  const documentation = parseResult(
    run(['lint', '--artifact', 'documentation'], '## Summary\n\nExplain the cache.'),
  );

  assert.deepEqual(review.issues.map(({ id }) => id), ['unexpected-heading']);
  assert.deepEqual(documentation.issues, []);
});

test('preservation reports missing technical tokens, quantities, and modality', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source:
        'Update `enableFastPath` in v1.4.2 at src/cache.js; likely p95 remains 842 ms. See https://example.com/runbook.',
      output:
        'Update the fast path in v1.4 at src/cache.ts; p95 remains 840 ms. See https://example.com/runbook.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'inline-code', span: '`enableFastPath`' },
      { kind: 'file-path', span: 'src/cache.js' },
      { kind: 'version', span: 'v1.4.2' },
      { kind: 'quantity', span: '842 ms' },
      { kind: 'modality', span: 'likely' },
    ],
  );
});

test('preservation requires structured data to remain byte-for-byte unchanged', () => {
  const payload = '{"retry":3,"mode":"fast","notes":["keep","exact","bytes"]}';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Configuration:\n${payload}`,
      output: 'Configuration:\n{"retry": 3, "mode": "fast", "notes": ["keep", "exact", "bytes"]}',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(report.issues, [
    {
      type: 'missing-protected-span',
      kind: 'structured-data',
      span: payload,
      expectedCount: 1,
      actualCount: 0,
    },
  ]);
});

test('preservation includes structured-data indentation in the protected span', () => {
  const payload = '  {"retry":3}';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Configuration:\n${payload}`,
      output: 'Configuration:\n{"retry":3}',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(report.issues, [
    {
      type: 'missing-protected-span',
      kind: 'structured-data',
      span: payload,
      expectedCount: 1,
      actualCount: 0,
    },
  ]);
});

test('preservation protects line-oriented YAML fields', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: '# settings\nmode: cautious\nretryWindow: 45s\npreserveOrder: true',
      output: '# settings\nmode: fast\nretryWindow: 45 seconds\npreserveOrder: false',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'structured-data', span: 'mode: cautious' },
      { kind: 'structured-data', span: 'retryWindow: 45s' },
      { kind: 'structured-data', span: 'preserveOrder: true' },
    ],
  );
});

test('preservation protects negated verification state', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Verification: not yet run in production.',
      output: 'Verification: run in production.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(report.issues, [
    {
      type: 'missing-protected-span',
      kind: 'modality',
      span: 'not yet run in production',
      expectedCount: 1,
      actualCount: 0,
    },
  ]);
});

test('preservation protects function and configuration identifiers outside code spans', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Call nextToken() when retryLimit reaches 3.',
      output: 'Call nextToken when retry limit reaches 3.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 1);
  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'identifier', span: 'nextToken()' },
      { kind: 'identifier', span: 'retryLimit' },
    ],
  );
});

for (const option of ['--artifact', '--language']) {
  test(`lint rejects ${option} without a value`, () => {
    const result = run(['lint', option], 'Plain text.');

    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, new RegExp(`Missing value for ${option}`));
  });
}

test('preservation rejects protected values that are not an array of strings', () => {
  for (const protectedValue of [null, 'tenantId', ['tenantId', 42], ['']]) {
    const result = run(
      ['preserve'],
      JSON.stringify({
        source: 'Keep tenantId.',
        output: 'Keep the tenant.',
        protected: protectedValue,
      }),
    );

    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /protected must be an array of non-empty strings/i);
  }
});

test('preservation does not classify ordinary hex-letter words as hashes', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'The buffer was defaced during cleanup.',
      output: 'The buffer changed during cleanup.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('preservation protects abbreviated and full commit hashes', () => {
  const abbreviated = 'abcdef1';
  const full = 'abcdefabcdefabcdefabcdefabcdefabcdefabcd';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Compare ${abbreviated} with ${full}.`,
      output: 'Compare the previous and current commits.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'hash', span: abbreviated },
      { kind: 'hash', span: full },
    ],
  );
});
