#!/usr/bin/env node

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const {
  assessEvidenceFreshness,
  assessHumanReview,
  assessReviewEvidence,
  assessRelease,
  findEmbeddedOutputsBySource,
  sha256,
} = require('./run-evals');

const root = join(__dirname, '..');

function readJsonl(file) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function buildReport() {
  const casesPath = join(root, 'evals', 'cases.jsonl');
  const skillPath = join(root, 'skills', 'signal-prose', 'SKILL.md');
  const policyPath = join(root, 'skills', 'signal-prose', 'references', 'core-policy.md');
  const scenarios = readJsonl(casesPath);
  const recordsByArm = {
    'skill-only': readJsonl(join(root, 'evals', 'skill-only.jsonl')),
    hybrid: readJsonl(join(root, 'evals', 'hybrid.jsonl')),
  };
  const evidencePaths = {
    baseline: join(root, 'evals', 'baseline.jsonl'),
    skill: join(root, 'evals', 'skill-only.jsonl'),
    hybrid: join(root, 'evals', 'hybrid.jsonl'),
  };
  const review = JSON.parse(readFileSync(join(root, 'evals', 'human-review.json'), 'utf8'));
  const freshness = assessEvidenceFreshness(
    recordsByArm,
    {
      casesSha256: sha256(casesPath),
      skillSha256: sha256(skillPath),
      policySha256: sha256(policyPath),
    },
    scenarios.map(({ id }) => id),
  );
  const reviewAssessment = assessHumanReview(review, scenarios);
  const reviewEvidence = assessReviewEvidence(review.evidence, {
    baseline: sha256(evidencePaths.baseline),
    skill: sha256(evidencePaths.skill),
    hybrid: sha256(evidencePaths.hybrid),
  });
  const embeddedOutputs = findEmbeddedOutputsBySource(
    {
      skill: readFileSync(skillPath, 'utf8'),
      policy: readFileSync(policyPath, 'utf8'),
    },
    Object.values(recordsByArm).flat(),
  );
  const release = assessRelease({
    freshness,
    review: reviewAssessment,
    reviewEvidence,
    embeddedOutputs,
  });

  return {
    ...release,
    freshness,
    review: reviewAssessment,
    reviewEvidence,
    embeddedOutputs,
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--gate')) {
    throw new Error('Usage: check-evidence.js [--gate]');
  }
  const report = buildReport();
  process.stdout.write(`${JSON.stringify(report)}\n`);
  if (args.includes('--gate') && !report.releaseReady) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}

module.exports = { buildReport, main, readJsonl };
