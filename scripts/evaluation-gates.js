function preferenceCounts(cases) {
  return cases.reduce(
    (counts, entry) => {
      if (entry.outcome === 'candidate') {
        counts.candidatePreferred += 1;
      } else if (entry.outcome === 'baseline') {
        counts.baselinePreferred += 1;
      } else if (entry.outcome === 'tie') {
        counts.ties += 1;
      }
      return counts;
    },
    { candidatePreferred: 0, baselinePreferred: 0, ties: 0 },
  );
}

function assessHumanReview(review, scenarios) {
  const scenariosById = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const expectedIds = new Set(scenariosById.keys());
  const idCounts = new Map();
  const unknownIds = [];
  const invalidOutcomes = [];
  const validCases = [];

  for (const entry of review.cases) {
    idCounts.set(entry.id, (idCounts.get(entry.id) ?? 0) + 1);
    if (!expectedIds.has(entry.id)) {
      if (!unknownIds.includes(entry.id)) {
        unknownIds.push(entry.id);
      }
      continue;
    }
    if (!['candidate', 'baseline', 'tie'].includes(entry.outcome)) {
      invalidOutcomes.push({ id: entry.id, outcome: entry.outcome });
      continue;
    }
    if (idCounts.get(entry.id) === 1) {
      validCases.push(entry);
    }
  }

  const missingIds = scenarios
    .map(({ id }) => id)
    .filter((id) => !idCounts.has(id));
  const duplicateIds = [...idCounts]
    .filter(([id, count]) => expectedIds.has(id) && count > 1)
    .map(([id]) => id);
  const coverage = {
    complete:
      missingIds.length === 0 &&
      duplicateIds.length === 0 &&
      unknownIds.length === 0 &&
      invalidOutcomes.length === 0,
    missingIds,
    duplicateIds,
    unknownIds,
    invalidOutcomes,
  };
  const overall = preferenceCounts(validCases);
  const regressions = [];

  for (const dimension of ['class', 'language']) {
    const values = new Set(scenarios.map((scenario) => scenario[dimension]));
    for (const value of values) {
      const scopedCases = validCases.filter(
        (entry) => scenariosById.get(entry.id)?.[dimension] === value,
      );
      const counts = preferenceCounts(scopedCases);
      if (counts.baselinePreferred > counts.candidatePreferred) {
        regressions.push({
          dimension,
          value,
          candidatePreferred: counts.candidatePreferred,
          baselinePreferred: counts.baselinePreferred,
        });
      }
    }
  }

  const summaryIssues = [];
  for (const field of ['automaticRegressions', 'invalidSelections']) {
    const value = review.summary?.[field];
    if (!Number.isInteger(value) || value < 0) {
      summaryIssues.push({
        field,
        expected: 'non-negative integer',
        actual: value ?? null,
      });
    }
  }
  for (const field of ['candidatePreferred', 'baselinePreferred', 'ties']) {
    if (
      Object.prototype.hasOwnProperty.call(review.summary ?? {}, field) &&
      review.summary[field] !== overall[field]
    ) {
      summaryIssues.push({
        field,
        expected: overall[field],
        actual: review.summary[field],
      });
    }
  }
  const summaryValid = summaryIssues.length === 0;
  const automaticRegressions = Number.isInteger(review.summary?.automaticRegressions)
    ? review.summary.automaticRegressions
    : null;
  const invalidSelections = Number.isInteger(review.summary?.invalidSelections)
    ? review.summary.invalidSelections
    : null;
  const pass =
    summaryValid &&
    automaticRegressions === 0 &&
    invalidSelections === 0 &&
    coverage.complete &&
    overall.candidatePreferred > overall.baselinePreferred &&
    regressions.length === 0;

  return {
    pass,
    summaryValid,
    summaryIssues,
    coverage,
    overall,
    regressions,
    automaticRegressions,
    invalidSelections,
  };
}

function assessReviewEvidence(recorded, expected) {
  const mismatches = [];
  for (const arm of ['baseline', 'skill', 'hybrid']) {
    if (recorded?.[arm] !== expected[arm]) {
      mismatches.push({
        arm,
        expected: expected[arm],
        actual: recorded?.[arm],
      });
    }
  }
  return {
    fresh: mismatches.length === 0,
    mismatches,
  };
}

function assessEvidenceFreshness(recordsByArm, expected, expectedIds, fieldsByArm) {
  const mismatches = [];
  const coverage = {
    complete: true,
    arms: {},
  };

  for (const [arm, records] of Object.entries(recordsByArm)) {
    if (expectedIds) {
      const counts = new Map();
      for (const { id } of records) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const expectedSet = new Set(expectedIds);
      const armCoverage = {
        missingIds: expectedIds.filter((id) => !counts.has(id)),
        duplicateIds: [...counts]
          .filter(([id, count]) => expectedSet.has(id) && count > 1)
          .map(([id]) => id),
        unknownIds: [...counts.keys()].filter((id) => !expectedSet.has(id)),
      };
      coverage.arms[arm] = armCoverage;
      if (Object.values(armCoverage).some((ids) => ids.length > 0)) {
        coverage.complete = false;
      }
    }

    for (const record of records) {
      const fields = fieldsByArm?.[arm] ?? [
        'casesSha256',
        'skillSha256',
        'policySha256',
      ];
      for (const field of fields) {
        const actual = record.metadata?.[field] ?? null;
        if (actual !== expected[field]) {
          mismatches.push({
            arm,
            id: record.id,
            field,
            expected: expected[field],
            actual,
          });
        }
      }
    }
  }

  return {
    fresh: mismatches.length === 0 && coverage.complete,
    mismatches,
    coverage,
  };
}

function findEmbeddedOutputs(policy, records) {
  return records.flatMap((record) => {
    const output = record.rawOutput.trim();
    if (!output || !policy.includes(output)) {
      return [];
    }
    return [{ id: record.id, output }];
  });
}

function findEmbeddedOutputsBySource(sources, records) {
  return Object.entries(sources).flatMap(([source, content]) =>
    findEmbeddedOutputs(content, records).map((leak) => ({
      source,
      ...leak,
    })),
  );
}

function assessRelease({
  freshness,
  review,
  embeddedOutputs,
  reviewEvidence = { fresh: true },
}) {
  const reasons = [];
  if (freshness.coverage && !freshness.coverage.complete) {
    reasons.push('incomplete-evidence');
  }
  if (
    freshness.mismatches.length > 0 ||
    (!freshness.fresh && (!freshness.coverage || freshness.coverage.complete))
  ) {
    reasons.push('stale-evidence');
  }
  if (!reviewEvidence.fresh) {
    reasons.push('stale-review-evidence');
  }
  if (embeddedOutputs.length > 0) {
    reasons.push('fixture-leakage');
  }
  if (review.summaryValid === false) {
    reasons.push('invalid-review-summary');
  }
  if (review.automaticRegressions > 0) {
    reasons.push('automatic-regression');
  }
  if (review.invalidSelections > 0) {
    reasons.push('invalid-review-selection');
  }
  if (review.coverage && !review.coverage.complete) {
    reasons.push('invalid-review-coverage');
  } else if (!review.pass && review.regressions.length > 0) {
    reasons.push('human-review-regression');
  } else if (
    !review.pass &&
    review.automaticRegressions === 0 &&
    review.invalidSelections === 0
  ) {
    reasons.push('insufficient-preference');
  }
  if (
    !review.pass &&
    !reasons.some((reason) =>
      [
        'invalid-review-summary',
        'automatic-regression',
        'invalid-review-selection',
        'invalid-review-coverage',
        'human-review-regression',
        'insufficient-preference',
      ].includes(reason),
    )
  ) {
    reasons.push('failed-review');
  }

  return {
    releaseReady: reasons.length === 0,
    reasons,
  };
}

module.exports = {
  assessEvidenceFreshness,
  assessHumanReview,
  assessReviewEvidence,
  assessRelease,
  findEmbeddedOutputs,
  findEmbeddedOutputsBySource,
};
