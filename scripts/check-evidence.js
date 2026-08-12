#!/usr/bin/env node

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const {
  assessEvidenceFreshness,
  assessHumanReview,
  assessReviewEvidence,
  assessRelease,
  buildRuntimeSources,
  findEmbeddedOutputsBySource,
  sha256,
  sha256RuntimeSources,
} = require('./run-evals');

const root = join(__dirname, '..');

function readJsonl(file) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function flattenEvidenceRecords(recordsByArm) {
  return Object.values(recordsByArm).flat();
}

function buildReport() {
  const casesPath = join(root, 'evals', 'cases.jsonl');
  const skillPath = join(root, 'skills', 'signal-prose', 'SKILL.md');
  const referencesDir = join(root, 'skills', 'signal-prose', 'references');
  const policyPath = join(referencesDir, 'core-policy.md');
  const runtimeSources = buildRuntimeSources(skillPath, referencesDir);
  const scenarios = readJsonl(casesPath);
  const evidencePaths = {
    baseline: join(root, 'evals', 'baseline.jsonl'),
    skill: join(root, 'evals', 'skill-only.jsonl'),
    hybrid: join(root, 'evals', 'hybrid.jsonl'),
  };
  const recordsByArm = {
    baseline: readJsonl(evidencePaths.baseline),
    'skill-only': readJsonl(evidencePaths.skill),
    hybrid: readJsonl(evidencePaths.hybrid),
  };
  const review = JSON.parse(readFileSync(join(root, 'evals', 'human-review.json'), 'utf8'));
  const captureHashes = {
    casesSha256: sha256(casesPath),
    skillSha256: sha256(skillPath),
    policySha256: sha256(policyPath),
    runtimeSha256: sha256RuntimeSources(runtimeSources),
  };
  const freshness = assessEvidenceFreshness(
    recordsByArm,
    captureHashes,
    scenarios.map(({ id }) => id),
    {
      baseline: ['casesSha256'],
      'skill-only': [
        'casesSha256',
        'skillSha256',
        'policySha256',
        'runtimeSha256',
      ],
      hybrid: ['casesSha256', 'skillSha256', 'policySha256', 'runtimeSha256'],
    },
  );
  const reviewAssessment = assessHumanReview(review, scenarios);
  const reviewEvidence = assessReviewEvidence(review.evidence, {
    baseline: sha256(evidencePaths.baseline),
    skill: sha256(evidencePaths.skill),
    hybrid: sha256(evidencePaths.hybrid),
  });
  const embeddedOutputs = findEmbeddedOutputsBySource(
    Object.fromEntries(
      runtimeSources.map((source) => [source.name, readFileSync(source.path, 'utf8')]),
    ),
    flattenEvidenceRecords(recordsByArm),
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

module.exports = { buildReport, flattenEvidenceRecords, main, readJsonl };
