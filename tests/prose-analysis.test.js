const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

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

function runWithoutClosingStdin(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`CLI waited for stdin before rejecting: ${args.join(' ')}`));
    }, 1_000);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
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

test('lint masks an entire fenced block when it contains structured data', () => {
  const result = run(
    ['lint', '--artifact', 'documentation', '--language', 'en'],
    '```text\n{"mode":"safe"}\nHere\'s what changed.\n```',
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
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

test('invalid invocations fail before stdin closes', async () => {
  for (const { args, message } of [
    { args: [], message: /Usage: prose-check\.js/ },
    { args: ['lint', '--bogus'], message: /Unknown option: --bogus/ },
    {
      args: ['preserve', '--artifact', 'review'],
      message: /preserve command does not accept options/,
    },
  ]) {
    const result = await runWithoutClosingStdin(args);
    assert.equal(result.code, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});

test('lint rejects unsupported language and artifact values', () => {
  for (const { args, message } of [
    { args: ['lint', '--language', 'zh'], message: /Unsupported language: zh/ },
    { args: ['lint', '--artifact', 'essay'], message: /Unsupported artifact: essay/ },
  ]) {
    const result = run(args, '值得注意的是，该配置已更改。');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});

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

test('preservation protects timestamp ranges as one span', () => {
  const timestamp = '2026-08-08 09:00-09:15 UTC';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Sample window: ${timestamp}.`,
      output: 'Sample window: 2026-08-08 09:15 UTC-09:00.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'timestamp', span: timestamp }],
  );
});

test('preservation protects ranges with full timestamp endpoints', () => {
  const timestampRange = '2026-08-08T09:00Z - 2026-08-08T09:15Z';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Window: ${timestampRange}.`,
      output: 'Window: 2026-08-08T09:15Z - 2026-08-08T09:00Z.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'timestamp', span: timestampRange }],
  );
});

test('preservation protects request-style identifiers as one span', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Request REQ-12345 failed.',
      output: 'Request 12345 failed.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'identifier', span: 'REQ-12345' }],
  );
});

test('preservation protects every segment of multipart request identifiers', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Request req-prod-123 failed.',
      output: 'Request prod-123 failed.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'identifier', span: 'req-prod-123' }],
  );
});

test('preservation protects scaled quantities and quantity ranges', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Throughput reached 120k events/min with 10-20 ms latency.',
      output: 'Throughput reached 120 events/min with 20 ms-10 latency.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'quantity', span: '120k events/min' },
      { kind: 'quantity', span: '10-20 ms' },
    ],
  );
});

test('preservation protects ranges with units on both endpoints', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Latency ranged from 10 ms - 20 ms.',
      output: 'Latency ranged from 20 ms - 10 ms.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'quantity', span: '10 ms - 20 ms' }],
  );
});

test('preservation protects version ranges as one span', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Affected versions: v1.2.3 to v1.2.5.',
      output: 'Affected versions: v1.2.5 to v1.2.3.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'version-range', span: 'v1.2.3 to v1.2.5' }],
  );
});

test('preservation keeps absolute and relative path prefixes', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source:
        'Compare G:/Repo/signal-prose/lib/prose-analysis.js, /usr/local/bin, and src/cache.js.',
      output:
        'Compare Repo/signal-prose/lib/prose-analysis.js, usr/local/bin, and cache.js.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [
      { kind: 'file-path', span: 'G:/Repo/signal-prose/lib/prose-analysis.js' },
      { kind: 'file-path', span: '/usr/local/bin' },
      { kind: 'file-path', span: 'src/cache.js' },
    ],
  );
});

test('preservation does not absorb prose or sentence punctuation into paths', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Use /usr/local/bin and src/cache.js.',
      output: 'Use /usr/local/bin, and src/cache.js.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('preservation protects Windows file paths containing spaces', () => {
  const filePath = 'C:\\Program Files\\nodejs\\node.exe';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Open ${filePath}.`,
      output: 'Open C:\\Program-Files\\nodejs\\node.exe.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'file-path', span: filePath }],
  );
});

test('preservation keeps spaced Windows paths separate from neighboring paths', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'Open C:\\Program Files\\nodejs\\node.exe and src\\cache.js.',
      output: 'Open C:\\Program Files\\nodejs\\node.exe, and src\\cache.js.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('preservation keeps balanced parentheses in URLs', () => {
  const url = 'https://example.com/a(b)';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `See ${url}\nDetails follow.`,
      output: 'See https://example.com/a(b\nDetails follow.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'url', span: url }],
  );
});

test('preservation keeps URL-valid terminal punctuation', () => {
  const url = 'https://example.com/!';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `See ${url}`,
      output: 'See https://example.com/',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'url', span: url }],
  );
});

test('preservation excludes conventional sentence punctuation after URLs', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'See https://example.com/foo, and continue.',
      output: 'See https://example.com/foo and continue.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('preservation excludes unbalanced URL delimiters before sentence punctuation', () => {
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: 'See (https://example.com/foo).',
      output: 'See https://example.com/foo.',
    }),
  );
  const report = parseResult(result);

  assert.equal(result.status, 0);
  assert.deepEqual(report.issues, []);
});

test('preservation still detects deletion after trimming an unbalanced URL delimiter', () => {
  const url = 'https://example.com/foo';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `See (${url}).`,
      output: 'See the runbook.',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'url', span: url }],
  );
});

test('preservation protects JSON array lines byte-for-byte', () => {
  const payload = '["keep","exact"]';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: `Values:\n${payload}`,
      output: 'Values:\n["exact","keep"]',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'structured-data', span: payload }],
  );
});

test('preservation protects a complete fenced block before nested structured data', () => {
  const fenced = '```text\n{"mode":"safe"}\nHere\'s what remains.\n```';
  const result = run(
    ['preserve'],
    JSON.stringify({
      source: fenced,
      output: '```text\n{"mode":"safe"}\nChanged.\n```',
    }),
  );
  const report = parseResult(result);

  assert.deepEqual(
    report.issues.map(({ kind, span }) => ({ kind, span })),
    [{ kind: 'fenced-code', span: fenced }],
  );
});
