const test = require('node:test');
const assert = require('node:assert/strict');

const evaluation = require('../scripts/run-evals');

const scenarios = [
  { id: 'docs-en', class: 'documentation', language: 'en' },
  { id: 'docs-zh', class: 'documentation', language: 'zh-CN' },
  { id: 'workflow-en', class: 'workflow-prose', language: 'en' },
  { id: 'workflow-zh', class: 'workflow-prose', language: 'zh-CN' },
];

test('human review gate rejects an artifact-class regression despite an aggregate win', () => {
  assert.equal(typeof evaluation.assessHumanReview, 'function');

  const result = evaluation.assessHumanReview(
    {
      summary: { automaticRegressions: 0, invalidSelections: 0 },
      cases: [
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-zh', outcome: 'candidate' },
        { id: 'workflow-en', outcome: 'baseline' },
        { id: 'workflow-zh', outcome: 'tie' },
      ],
    },
    scenarios,
  );

  assert.equal(result.pass, false);
  assert.deepEqual(result.regressions, [
    {
      dimension: 'class',
      value: 'workflow-prose',
      candidatePreferred: 0,
      baselinePreferred: 1,
    },
  ]);
});

test('human review gate passes aggregate and grouped non-regressions', () => {
  assert.equal(typeof evaluation.assessHumanReview, 'function');

  const result = evaluation.assessHumanReview(
    {
      summary: { automaticRegressions: 0, invalidSelections: 0 },
      cases: [
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-zh', outcome: 'tie' },
        { id: 'workflow-en', outcome: 'tie' },
        { id: 'workflow-zh', outcome: 'candidate' },
      ],
    },
    scenarios,
  );

  assert.equal(result.pass, true);
  assert.deepEqual(result.regressions, []);
  assert.deepEqual(result.overall, {
    candidatePreferred: 2,
    baselinePreferred: 0,
    ties: 2,
  });
});

test('human review gate rejects malformed and inconsistent summary counts', () => {
  const result = evaluation.assessHumanReview(
    {
      summary: {
        candidatePreferred: 99,
        baselinePreferred: 0,
        ties: 2,
        automaticRegressions: '0',
        invalidSelections: 0,
      },
      cases: [
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-zh', outcome: 'tie' },
        { id: 'workflow-en', outcome: 'tie' },
        { id: 'workflow-zh', outcome: 'candidate' },
      ],
    },
    scenarios,
  );

  assert.equal(result.pass, false);
  assert.equal(result.summaryValid, false);
  assert.deepEqual(
    result.summaryIssues.map(({ field }) => field),
    ['automaticRegressions', 'candidatePreferred'],
  );
  assert.deepEqual(
    evaluation.assessRelease({
      freshness: { fresh: true, mismatches: [] },
      review: result,
      embeddedOutputs: [],
    }),
    {
      releaseReady: false,
      reasons: ['invalid-review-summary'],
    },
  );
});

test('human review gate rejects missing scenario coverage', () => {
  const result = evaluation.assessHumanReview(
    {
      summary: { automaticRegressions: 0, invalidSelections: 0 },
      cases: [
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-zh', outcome: 'candidate' },
      ],
    },
    scenarios,
  );

  assert.equal(result.pass, false);
  assert.deepEqual(result.coverage, {
    complete: false,
    missingIds: ['workflow-en', 'workflow-zh'],
    duplicateIds: [],
    unknownIds: [],
    invalidOutcomes: [],
  });
});

test('human review gate rejects duplicate, unknown, and invalid entries', () => {
  const result = evaluation.assessHumanReview(
    {
      summary: { automaticRegressions: 0, invalidSelections: 0 },
      cases: [
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-en', outcome: 'candidate' },
        { id: 'docs-zh', outcome: 'undecided' },
        { id: 'workflow-en', outcome: 'tie' },
        { id: 'workflow-zh', outcome: 'tie' },
        { id: 'unknown-case', outcome: 'baseline' },
      ],
    },
    scenarios,
  );

  assert.equal(result.pass, false);
  assert.deepEqual(result.coverage, {
    complete: false,
    missingIds: [],
    duplicateIds: ['docs-en'],
    unknownIds: ['unknown-case'],
    invalidOutcomes: [{ id: 'docs-zh', outcome: 'undecided' }],
  });
});

test('evidence freshness reports the exact stale capture metadata', () => {
  assert.equal(typeof evaluation.assessEvidenceFreshness, 'function');

  const result = evaluation.assessEvidenceFreshness(
    {
      'skill-only': [
        {
          id: 'docs-en',
          metadata: {
            casesSha256: 'cases',
            skillSha256: 'skill',
            policySha256: 'policy',
          },
        },
      ],
      hybrid: [
        {
          id: 'docs-en',
          metadata: {
            casesSha256: 'cases',
            skillSha256: 'skill',
            policySha256: 'old-policy',
          },
        },
      ],
    },
    {
      casesSha256: 'cases',
      skillSha256: 'skill',
      policySha256: 'policy',
    },
  );

  assert.equal(result.fresh, false);
  assert.deepEqual(result.mismatches, [
    {
      arm: 'hybrid',
      id: 'docs-en',
      field: 'policySha256',
      expected: 'policy',
      actual: 'old-policy',
    },
  ]);
});

test('evidence freshness rejects incomplete and duplicate candidate arms', () => {
  const metadata = {
    casesSha256: 'cases',
    skillSha256: 'skill',
    policySha256: 'policy',
  };
  const result = evaluation.assessEvidenceFreshness(
    {
      'skill-only': [{ id: 'case-a', metadata }],
      hybrid: [
        { id: 'case-a', metadata },
        { id: 'case-a', metadata },
        { id: 'unknown-case', metadata },
      ],
    },
    metadata,
    ['case-a', 'case-b'],
  );

  assert.equal(result.fresh, false);
  assert.deepEqual(result.mismatches, []);
  assert.deepEqual(result.coverage, {
    complete: false,
    arms: {
      'skill-only': {
        missingIds: ['case-b'],
        duplicateIds: [],
        unknownIds: [],
      },
      hybrid: {
        missingIds: ['case-b'],
        duplicateIds: ['case-a'],
        unknownIds: ['unknown-case'],
      },
    },
  });
});

test('evidence freshness reports missing metadata instead of throwing', () => {
  const result = evaluation.assessEvidenceFreshness(
    {
      hybrid: [{ id: 'case-a' }],
    },
    {
      casesSha256: 'cases',
      skillSha256: 'skill',
      policySha256: 'policy',
    },
    ['case-a'],
  );

  assert.equal(result.fresh, false);
  assert.deepEqual(result.mismatches, [
    {
      arm: 'hybrid',
      id: 'case-a',
      field: 'casesSha256',
      expected: 'cases',
      actual: null,
    },
    {
      arm: 'hybrid',
      id: 'case-a',
      field: 'skillSha256',
      expected: 'skill',
      actual: null,
    },
    {
      arm: 'hybrid',
      id: 'case-a',
      field: 'policySha256',
      expected: 'policy',
      actual: null,
    },
  ]);
});

test('release assessment reports incomplete candidate evidence separately', () => {
  const result = evaluation.assessRelease({
    freshness: {
      fresh: false,
      mismatches: [],
      coverage: { complete: false },
    },
    review: {
      pass: true,
      coverage: { complete: true },
      regressions: [],
      automaticRegressions: 0,
      invalidSelections: 0,
    },
    embeddedOutputs: [],
  });

  assert.deepEqual(result, {
    releaseReady: false,
    reasons: ['incomplete-evidence'],
  });
});

test('review evidence freshness validates all three reviewed files', () => {
  assert.equal(typeof evaluation.assessReviewEvidence, 'function');

  const result = evaluation.assessReviewEvidence(
    {
      baseline: 'baseline-hash',
      skill: 'skill-hash',
      hybrid: 'old-hybrid-hash',
    },
    {
      baseline: 'baseline-hash',
      skill: 'skill-hash',
      hybrid: 'hybrid-hash',
    },
  );

  assert.deepEqual(result, {
    fresh: false,
    mismatches: [
      {
        arm: 'hybrid',
        expected: 'hybrid-hash',
        actual: 'old-hybrid-hash',
      },
    ],
  });
});

test('fixture leakage reports retained output embedded in runtime policy', () => {
  assert.equal(typeof evaluation.findEmbeddedOutputs, 'function');

  const result = evaluation.findEmbeddedOutputs(
    'For this case, use Handle null nextToken() by stopping parser cleanly.',
    [
      {
        id: 'incidental-en',
        rawOutput: 'Handle null nextToken() by stopping parser cleanly\n\n',
      },
      {
        id: 'review-en',
        rawOutput: 'Guard the refill with the same version check.\n',
      },
    ],
  );

  assert.deepEqual(result, [
    {
      id: 'incidental-en',
      output: 'Handle null nextToken() by stopping parser cleanly',
    },
  ]);
});

test('fixture leakage includes short retained outputs', () => {
  const result = evaluation.findEmbeddedOutputs('只返回：请提供原因。', [
    { id: 'short-zh', rawOutput: '请提供原因。\n' },
  ]);

  assert.deepEqual(result, [{ id: 'short-zh', output: '请提供原因。' }]);
});

test('fixture leakage scans both runtime Skill and policy sources', () => {
  assert.equal(typeof evaluation.findEmbeddedOutputsBySource, 'function');

  const result = evaluation.findEmbeddedOutputsBySource(
    {
      skill: 'The embedded answer is concise output.',
      policy: 'No retained answer here.',
    },
    [{ id: 'short-en', rawOutput: 'concise output.\n' }],
  );

  assert.deepEqual(result, [
    {
      source: 'skill',
      id: 'short-en',
      output: 'concise output.',
    },
  ]);
});

test('release assessment reports stale evidence and grouped review regressions', () => {
  assert.equal(typeof evaluation.assessRelease, 'function');

  const result = evaluation.assessRelease({
    freshness: { fresh: false, mismatches: [{ field: 'policySha256' }] },
    review: {
      pass: false,
      regressions: [{ dimension: 'language', value: 'en' }],
      automaticRegressions: 0,
      invalidSelections: 0,
    },
    embeddedOutputs: [],
  });

  assert.deepEqual(result, {
    releaseReady: false,
    reasons: ['stale-evidence', 'human-review-regression'],
  });
});

test('release assessment passes only current, non-regressing evidence', () => {
  assert.equal(typeof evaluation.assessRelease, 'function');

  const result = evaluation.assessRelease({
    freshness: { fresh: true, mismatches: [] },
    review: {
      pass: true,
      regressions: [],
      automaticRegressions: 0,
      invalidSelections: 0,
    },
    embeddedOutputs: [],
  });

  assert.deepEqual(result, {
    releaseReady: true,
    reasons: [],
  });
});

test('release assessment rejects stale blinded-review hashes', () => {
  const result = evaluation.assessRelease({
    freshness: { fresh: true, mismatches: [] },
    reviewEvidence: { fresh: false, mismatches: [{ arm: 'baseline' }] },
    review: {
      pass: true,
      coverage: { complete: true },
      regressions: [],
      automaticRegressions: 0,
      invalidSelections: 0,
    },
    embeddedOutputs: [],
  });

  assert.deepEqual(result, {
    releaseReady: false,
    reasons: ['stale-review-evidence'],
  });
});
