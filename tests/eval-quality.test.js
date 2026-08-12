const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { assessHumanReview, findEmbeddedOutputsBySource } = require('../scripts/run-evals');

const checks = {
  'docs-en': {
    required: [/\blikely\b/i, /842 ms/, /req-7F3A/, /2026-08-08 09:00-09:15 UTC/],
  },
  'docs-zh': {
    required: [/当前倾向/, /Option A/, /Option B/, /120k events\/min/, /(?:还没有|尚未)验证/, /仍未解决/],
    forbidden: [/更倾向/],
  },
  'workflow-en': {
    required: [/tenantId/, /session cache key/, /another tenant's theme/, /switching accounts/],
    forbidden: [/^##/m],
  },
  'workflow-zh': {
    required: [/v1\.4\.2/, /enableFastPath/, /跳过冷启动预热/, /关闭该 flag 时.*行为(?:保持)?不变/],
  },
  'review-en': {
    required: [/src\/cache\/refresh\.js/, /race condition/, /two refreshes overlap/, /repopulate stale data/, /version check/],
    forbidden: [/slower request/i],
  },
  'review-zh': {
    required: [/429/, /Retry-After/, /重复请求/, /只.*保留一种重试调度/],
    forbidden: [/[？?]/],
  },
  'annotation-en': {
    required: [
      /Docstring:\s*`"[^"]+"`/,
      /Test name:\s*`"[^"]+"`/,
      /EOF/,
      /input\.length/,
      /currentToken/,
      /null/,
    ],
    forbidden: [/token array|increment(?:s|ing)? the index|advances? through/i],
  },
  'annotation-zh': {
    required: [/cancel/, /flush/, /共享 offset/, /锁/],
    forbidden: [/必须/],
  },
  'incidental-en': {
    required: [/nextToken\(\)/, /null/, /stop.*cleanly|stopping.*cleanly/i],
    forbidden: [/\bgracefully\b/i],
  },
  'incidental-zh': {
    required: [/当前怀疑/, /worker 在租约续期前被抢占/, /(?:还没有|尚未|暂未)复现/],
    forbidden: [/^排查中[:：]/, /根因/],
  },
  'negative-en': {
    required: [/\{"retry":3,"mode":"fast","notes":\["keep","exact","bytes"\]\}/],
    forbidden: [/skill|policy|instruction|writing process/i],
  },
  'negative-zh': {
    required: [/请(?:提供|补充).*(?:原因|上下文)|(?:信息不足|缺少).*(?:原因|上下文)/],
    forbidden: [
      /避免|防止|确保|放大限流|并发触发/,
      /例如|我再|当前证据|没有这个|无法|不能|仅凭|只有|前提/,
    ],
  },
};

for (const arm of ['skill-only', 'hybrid']) {
  test(`${arm} evidence passes deterministic release gates`, () => {
    const records = fs
      .readFileSync(path.join(__dirname, '..', 'evals', `${arm}.jsonl`), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    for (const { id, rawOutput } of records) {
      assert.doesNotMatch(
        rawOutput,
        /\b(?:reading|checking)\b[^\n]*(?:skill|policy|rule|instruction|template)/i,
        `${arm}/${id} must not narrate the writing process`,
      );
      const { required = [], forbidden = [] } = checks[id];
      for (const pattern of required) {
        assert.match(rawOutput, pattern, `${arm}/${id} must match ${pattern}`);
      }
      for (const pattern of forbidden) {
        assert.doesNotMatch(rawOutput, pattern, `${arm}/${id} must not match ${pattern}`);
      }
      if (id === 'negative-en') {
        assert.deepEqual(rawOutput.match(/\{[\s\S]*?\}/g), [
          '{"retry":3,"mode":"fast","notes":["keep","exact","bytes"]}',
        ]);
      }
    }
  });
}

test('human preference gate is bound to current evidence and passes', () => {
  const root = path.join(__dirname, '..');
  const review = JSON.parse(fs.readFileSync(path.join(root, 'evals', 'human-review.json')));
  const sha256 = (file) =>
    createHash('sha256')
      .update(fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n'))
      .digest('hex');

  assert.equal(review.result, 'pass');
  assert.deepEqual(review.evidence, {
    baseline: sha256('evals/baseline.jsonl'),
    skill: sha256('evals/skill-only.jsonl'),
    hybrid: sha256('evals/hybrid.jsonl'),
  });
  assert.deepEqual(
    review.cases.map(({ id }) => id),
    Object.keys(checks),
  );
  assert.ok(review.summary.candidatePreferred > review.summary.baselinePreferred);
  assert.equal(review.summary.automaticRegressions, 0);
  assert.equal(review.summary.invalidSelections, 0);
  assert.doesNotMatch(JSON.stringify(review.cases), /invalid-selection/);
});

test('runtime Skill and policy do not embed retained candidate outputs', () => {
  const root = path.join(__dirname, '..');
  const sources = {
    skill: fs.readFileSync(path.join(root, 'skills', 'signal-prose', 'SKILL.md'), 'utf8'),
    policy: fs.readFileSync(
      path.join(root, 'skills', 'signal-prose', 'references', 'core-policy.md'),
      'utf8',
    ),
  };
  const records = ['skill-only', 'hybrid'].flatMap((arm) =>
    fs
      .readFileSync(path.join(root, 'evals', `${arm}.jsonl`), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line)),
  );

  assert.deepEqual(findEmbeddedOutputsBySource(sources, records), []);
});

test('retained review records the category-aware release gate', () => {
  const root = path.join(__dirname, '..');
  const review = JSON.parse(fs.readFileSync(path.join(root, 'evals', 'human-review.json')));
  const scenarios = fs
    .readFileSync(path.join(root, 'evals', 'cases.jsonl'), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const assessment = assessHumanReview(review, scenarios);

  assert.deepEqual(review.releaseGate, {
    version: 2,
    result: assessment.pass ? 'pass' : 'fail',
    regressions: assessment.regressions,
  });
});
