const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const evaluation = require('../scripts/run-evals');
const { buildCopilotArgs, buildPrompt } = evaluation;

const scenario = {
  id: 'workflow-en',
  prompt: 'Draft a PR description.',
  input: 'Include tenantId in the cache key.',
};

test('skill-only evaluation explicitly invokes the skill', () => {
  assert.equal(
    buildPrompt(scenario, 'skill-only'),
    'Use the /signal-prose skill. Return only the requested output; do not explain your work.\n\nDraft a PR description.\n\nInclude tenantId in the cache key.',
  );
});

test('hybrid evaluation relies on ambient plugin activation', () => {
  assert.equal(
    buildPrompt(scenario, 'hybrid'),
    'Return only the requested output; do not explain your work.\n\nDraft a PR description.\n\nInclude tenantId in the cache key.',
  );
});

test('evaluation uses the frozen model profile and mounted plugin', () => {
  assert.deepEqual(buildCopilotArgs(scenario, 'hybrid', 'plugin-root'), [
    '--plugin-dir',
    'plugin-root',
    '--model',
    'gpt-5.4',
    '--effort',
    'medium',
    '--no-custom-instructions',
    '--disable-builtin-mcps',
    '--no-remote',
    '--no-remote-export',
    '--no-auto-update',
    '--available-tools',
    '',
    '--no-color',
    '--silent',
    '--prompt',
    buildPrompt(scenario, 'hybrid'),
  ]);
});

test('evaluation profile can select another model and effort', () => {
  assert.deepEqual(
    buildCopilotArgs(scenario, 'hybrid', 'plugin-root', {
      model: 'gpt-5.6-sol',
      effort: 'high',
    }),
    [
      '--plugin-dir',
      'plugin-root',
      '--model',
      'gpt-5.6-sol',
      '--effort',
      'high',
      '--no-custom-instructions',
      '--disable-builtin-mcps',
      '--no-remote',
      '--no-remote-export',
      '--no-auto-update',
      '--available-tools',
      '',
      '--no-color',
      '--silent',
      '--prompt',
      buildPrompt(scenario, 'hybrid'),
    ],
  );
});

test('evaluation profile normalizes environment overrides', () => {
  assert.equal(typeof evaluation.resolveProfile, 'function');

  for (const { env, expected } of [
    {
      env: { SIGNAL_PROSE_EVAL_MODEL: '', SIGNAL_PROSE_EVAL_EFFORT: '' },
      expected: { model: 'gpt-5.4', effort: 'medium' },
    },
    {
      env: { SIGNAL_PROSE_EVAL_MODEL: '   ', SIGNAL_PROSE_EVAL_EFFORT: '\t' },
      expected: { model: 'gpt-5.4', effort: 'medium' },
    },
    {
      env: {
        SIGNAL_PROSE_EVAL_MODEL: ' gpt-5.6-sol ',
        SIGNAL_PROSE_EVAL_EFFORT: ' high ',
      },
      expected: { model: 'gpt-5.6-sol', effort: 'high' },
    },
    {
      env: { SIGNAL_PROSE_EVAL_MODEL: 'custom-model' },
      expected: { model: 'custom-model', effort: 'medium' },
    },
    {
      env: { SIGNAL_PROSE_EVAL_EFFORT: 'future-effort' },
      expected: { model: 'gpt-5.4', effort: 'future-effort' },
    },
  ]) {
    assert.deepEqual(evaluation.resolveProfile(env), expected);
  }
});

test('baseline evaluation does not mount the Signal Prose plugin', () => {
  const args = buildCopilotArgs(scenario, 'baseline', undefined, {
    model: 'gpt-5.4',
    effort: 'medium',
  });

  assert.equal(args.includes('--plugin-dir'), false);
  assert.equal(args.includes('signal-prose'), false);
});

test('evaluation builders reject invalid arms and plugin mount contracts', () => {
  for (const build of [
    () => buildPrompt(scenario, 'typo'),
    () => buildCopilotArgs(scenario, 'typo', 'plugin-root'),
  ]) {
    assert.throws(build, /Invalid evaluation arm: typo/);
  }

  for (const arm of ['skill-only', 'hybrid']) {
    for (const pluginDir of [undefined, null, '', '   ']) {
      assert.throws(
        () => buildCopilotArgs(scenario, arm, pluginDir),
        new RegExp(`${arm} evaluation requires a non-empty plugin directory`),
      );
    }
  }

  assert.throws(
    () => buildCopilotArgs(scenario, 'baseline', 'plugin-root'),
    /baseline evaluation must not use a plugin directory/i,
  );
});

test('evaluation builders reject malformed scenarios', () => {
  for (const invalidScenario of [
    null,
    {},
    { id: '', prompt: 'Prompt', input: 'Input' },
    { id: 'case', prompt: '', input: 'Input' },
    { id: 'case', prompt: '   ', input: 'Input' },
    { id: 'case', prompt: 'Prompt', input: '' },
    { id: 'case', prompt: 'Prompt', input: '   ' },
  ]) {
    assert.throws(
      () => buildCopilotArgs(invalidScenario, 'hybrid', 'plugin-root'),
      /scenario must contain non-empty id, prompt, and input strings/i,
    );
  }
});

test('evaluation builders reject malformed profiles without enumerating values', () => {
  for (const profile of [
    null,
    {},
    { model: '', effort: 'medium' },
    { model: 'gpt-5.4', effort: '' },
    { model: '   ', effort: 'medium' },
    { model: 'gpt-5.4', effort: '   ' },
  ]) {
    assert.throws(
      () => buildCopilotArgs(scenario, 'hybrid', 'plugin-root', profile),
      /profile must contain non-empty model and effort strings/i,
    );
  }

  assert.doesNotThrow(() =>
    buildCopilotArgs(scenario, 'hybrid', 'plugin-root', {
      model: 'custom-model',
      effort: 'future-effort',
    }),
  );
});

test('command args and recorded profile share one validated specification', () => {
  assert.equal(typeof evaluation.buildCommandSpec, 'function');

  const spec = evaluation.buildCommandSpec({
    scenario,
    arm: 'hybrid',
    pluginDir: 'custom-plugin-root',
    profile: { model: ' custom-model ', effort: ' future-effort ' },
  });

  assert.deepEqual(spec.profile, {
    model: 'custom-model',
    effort: 'future-effort',
  });
  assert.deepEqual(spec.args.slice(0, 6), [
    '--plugin-dir',
    'custom-plugin-root',
    '--model',
    'custom-model',
    '--effort',
    'future-effort',
  ]);
  assert.match(spec.commandProfile, /--plugin-dir <hybrid-plugin-dir>/);
  assert.match(spec.commandProfile, /--model custom-model --effort future-effort/);
});

test('evaluation output paths stay inside the evals directory', () => {
  assert.equal(typeof evaluation.resolveEvalOutputPath, 'function');

  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-output-'));
  try {
    assert.equal(
      evaluation.resolveEvalOutputPath(repoRoot, 'hybrid'),
      path.join(repoRoot, 'evals', 'hybrid.jsonl'),
    );
    for (const output of [
      'evals/baseline.jsonl',
      'evals/skill-only.jsonl',
      'evals/hybrid.jsonl',
      'evals/custom.jsonl',
    ]) {
      assert.equal(
        evaluation.resolveEvalOutputPath(repoRoot, 'hybrid', output),
        path.join(repoRoot, output),
      );
    }
    for (const output of [
      '../outside.jsonl',
      'outside.jsonl',
      'evals/not-json.txt',
      'evals/cases.jsonl',
      'evals/generalization-cases.jsonl',
      'skills/signal-prose/SKILL.md',
      path.join(os.tmpdir(), 'outside.jsonl'),
    ]) {
      assert.throws(
        () => evaluation.resolveEvalOutputPath(repoRoot, 'hybrid', output),
        /output must be a non-source \.jsonl file inside the evals directory/i,
      );
    }
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('skill-only plugin setup removes a partial temporary directory on failure', () => {
  assert.equal(typeof evaluation.createSkillOnlyPlugin, 'function');

  const tempParent = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-plugin-parent-'));
  try {
    assert.throws(
      () =>
        evaluation.createSkillOnlyPlugin(
          path.join(tempParent, 'missing-source'),
          tempParent,
        ),
      /failed to create skill-only plugin/i,
    );
    assert.deepEqual(fs.readdirSync(tempParent), []);
  } finally {
    fs.rmSync(tempParent, { recursive: true, force: true });
  }
});

test('baseline preflight rejects an ambient Signal Prose installation', () => {
  assert.equal(typeof evaluation.assertCleanBaselinePlugins, 'function');

  assert.throws(
    () =>
      evaluation.assertCleanBaselinePlugins(
        'Installed plugins:\n  • signal-prose@signal-prose (v1.0.0)\n  • unrelated-plugin (v2.0.0)',
      ),
    /ambient Signal Prose plugin/i,
  );
});

test('baseline preflight accepts plugin inventory without Signal Prose', () => {
  assert.equal(typeof evaluation.assertCleanBaselinePlugins, 'function');

  assert.doesNotThrow(() =>
    evaluation.assertCleanBaselinePlugins('Installed plugins:\n- unrelated-plugin 2.0.0'),
  );
});

test('capture hashes map to the cases, Skill, and policy source files', () => {
  assert.equal(typeof evaluation.buildCaptureHashes, 'function');

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-hashes-'));
  const casesPath = path.join(tempRoot, 'cases');
  const skillPath = path.join(tempRoot, 'skill');
  const policyPath = path.join(tempRoot, 'policy');
  fs.writeFileSync(casesPath, '');
  fs.writeFileSync(skillPath, 'abc');
  fs.writeFileSync(policyPath, 'hello');

  try {
    assert.deepEqual(
      evaluation.buildCaptureHashes({
        casesPath,
        skillPath,
        policyPath,
      }),
      {
        casesSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        skillSha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        policySha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
      },
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('capture freshness includes every runtime reference file', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-runtime-hash-'));
  const casesPath = path.join(tempRoot, 'cases');
  const skillPath = path.join(tempRoot, 'skill');
  const policyPath = path.join(tempRoot, 'policy');
  const patternsPath = path.join(tempRoot, 'patterns');
  fs.writeFileSync(casesPath, 'cases');
  fs.writeFileSync(skillPath, 'skill');
  fs.writeFileSync(policyPath, 'policy');
  fs.writeFileSync(patternsPath, 'patterns-v1');
  const runtimeSources = [
    { name: 'SKILL.md', path: skillPath },
    { name: 'references/core-policy.md', path: policyPath },
    { name: 'references/patterns-en.md', path: patternsPath },
  ];

  try {
    const first = evaluation.buildCaptureHashes({
      casesPath,
      skillPath,
      policyPath,
      runtimeSources,
    });
    const reordered = evaluation.buildCaptureHashes({
      casesPath,
      skillPath,
      policyPath,
      runtimeSources: [...runtimeSources].reverse(),
    });
    fs.writeFileSync(patternsPath, 'patterns-v2');
    const changed = evaluation.buildCaptureHashes({
      casesPath,
      skillPath,
      policyPath,
      runtimeSources,
    });

    assert.match(first.runtimeSha256, /^[a-f0-9]{64}$/);
    assert.equal(reordered.runtimeSha256, first.runtimeSha256);
    assert.notEqual(changed.runtimeSha256, first.runtimeSha256);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('runtime source hash uses a locale-independent canonical manifest', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-manifest-'));
  const zPath = path.join(tempRoot, 'z');
  const umlautPath = path.join(tempRoot, 'umlaut');
  fs.writeFileSync(zPath, 'z\r\n');
  fs.writeFileSync(umlautPath, 'a\r');
  const sources = [
    { name: 'references/ä.md', path: umlautPath },
    { name: 'references/z.md', path: zPath },
  ];
  const originalOrder = sources.map(({ name }) => name);

  try {
    assert.equal(
      evaluation.sha256RuntimeSources(sources),
      'f16b5fe571fbc0d780a84b5ec0571ba496d33d54bc48597b61e38e213341c6bd',
    );
    assert.deepEqual(
      sources.map(({ name }) => name),
      originalOrder,
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('runtime source hash rejects ambiguous manifests', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-invalid-manifest-'));
  const sourcePath = path.join(tempRoot, 'source');
  fs.writeFileSync(sourcePath, 'content');

  try {
    assert.throws(() => evaluation.sha256RuntimeSources([]), /at least one source/i);
    assert.throws(
      () =>
        evaluation.sha256RuntimeSources([
          { name: 'references/a.md', path: sourcePath },
          { name: 'references/a.md', path: sourcePath },
        ]),
      /duplicate runtime source name/i,
    );
    for (const name of [
      '',
      '/absolute.md',
      'C:/absolute.md',
      'references\\windows.md',
      'references/../escape.md',
      'references/\u0065\u0301.md',
      'references/bad\0name.md',
    ]) {
      assert.throws(
        () => evaluation.sha256RuntimeSources([{ name, path: sourcePath }]),
        /invalid runtime source name/i,
      );
    }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('runtime source hash is self-delimiting for NUL content', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-nul-manifest-'));
  const combinedPath = path.join(tempRoot, 'combined');
  const aPath = path.join(tempRoot, 'a');
  const bPath = path.join(tempRoot, 'b');
  fs.writeFileSync(combinedPath, 'x\0b\0y');
  fs.writeFileSync(aPath, 'x');
  fs.writeFileSync(bPath, 'y');

  try {
    assert.notEqual(
      evaluation.sha256RuntimeSources([{ name: 'a', path: combinedPath }]),
      evaluation.sha256RuntimeSources([
        { name: 'a', path: aPath },
        { name: 'b', path: bPath },
      ]),
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('runtime source discovery includes only regular Markdown files', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-discovery-'));
  const skillPath = path.join(tempRoot, 'SKILL.md');
  const referencesDir = path.join(tempRoot, 'references');
  fs.mkdirSync(referencesDir);
  fs.writeFileSync(skillPath, 'skill');
  fs.writeFileSync(path.join(referencesDir, 'b.md'), 'b');
  fs.writeFileSync(path.join(referencesDir, 'a.md'), 'a');
  fs.writeFileSync(path.join(referencesDir, 'ignored.txt'), 'ignored');
  fs.mkdirSync(path.join(referencesDir, 'nested.md'));

  try {
    assert.deepEqual(
      evaluation.buildRuntimeSources(skillPath, referencesDir).map(({ name }) => name),
      ['SKILL.md', 'references/a.md', 'references/b.md'],
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('runtime source hash is checkout-path independent and reports read failures', () => {
  const firstRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-runtime-a-'));
  const secondRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-runtime-b-'));
  const firstPath = path.join(firstRoot, 'source');
  const secondPath = path.join(secondRoot, 'source');
  fs.writeFileSync(firstPath, 'same\r\ncontent');
  fs.writeFileSync(secondPath, 'same\ncontent');

  try {
    assert.equal(
      evaluation.sha256RuntimeSources([{ name: 'references/source.md', path: firstPath }]),
      evaluation.sha256RuntimeSources([{ name: 'references/source.md', path: secondPath }]),
    );
    const missingPath = path.join(firstRoot, 'missing');
    assert.throws(
      () =>
        evaluation.sha256RuntimeSources([
          { name: 'references/missing.md', path: missingPath },
        ]),
      (error) =>
        /references\/missing\.md/.test(error.message) &&
        error.message.includes(missingPath),
    );
  } finally {
    fs.rmSync(firstRoot, { recursive: true, force: true });
    fs.rmSync(secondRoot, { recursive: true, force: true });
  }
});

for (const arm of ['skill-only', 'hybrid']) {
  test(`${arm} historical evidence is complete and stale against current runtime`, () => {
    const root = path.join(__dirname, '..');
    const casesPath = path.join(root, 'evals', 'cases.jsonl');
    const skillPath = path.join(root, 'skills', 'signal-prose', 'SKILL.md');
    const referencesDir = path.join(root, 'skills', 'signal-prose', 'references');
    const policyPath = path.join(referencesDir, 'core-policy.md');
    const runtimeSources = evaluation.buildRuntimeSources(skillPath, referencesDir);
    const currentHashes = evaluation.buildCaptureHashes({
      casesPath,
      skillPath,
      policyPath,
      runtimeSources,
    });
    const caseIds = fs
      .readFileSync(casesPath, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line).id);
    const records = fs
      .readFileSync(path.join(root, 'evals', `${arm}.jsonl`), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    assert.deepEqual(
      records.map(({ id }) => id),
      caseIds,
    );
    for (const record of records) {
      assert.equal(typeof record.rawOutput, 'string');
      assert.ok(record.rawOutput.length > 0);
      assert.equal(record.metadata.arm, arm);
      assert.equal(record.metadata.model, 'gpt-5.4');
      assert.equal(record.metadata.effort, 'medium');
      assert.equal(record.metadata.casesSha256, currentHashes.casesSha256);
      assert.equal(record.metadata.skillSha256, records[0].metadata.skillSha256);
      assert.equal(record.metadata.policySha256, records[0].metadata.policySha256);
      assert.match(
        record.metadata.commandProfile,
        new RegExp(
          `--plugin-dir ${arm === 'skill-only' ? '<skill-only-plugin-dir>' : '\\.'}`,
        ),
      );
      assert.ok(Number.isFinite(Date.parse(record.metadata.capturedAt)));
    }

    const freshness = evaluation.assessEvidenceFreshness(
      { [arm]: records },
      currentHashes,
      caseIds,
      {
        [arm]: [
          'casesSha256',
          'skillSha256',
          'policySha256',
          'runtimeSha256',
        ],
      },
    );
    assert.equal(freshness.fresh, false);
    assert.equal(freshness.coverage.complete, true);
    assert.equal(freshness.mismatches.length, records.length * 3);
    assert.deepEqual(
      new Set(freshness.mismatches.map(({ field }) => field)),
      new Set(['skillSha256', 'policySha256', 'runtimeSha256']),
    );
    for (const mismatch of freshness.mismatches) {
      const record = records.find(({ id }) => id === mismatch.id);
      assert.equal(mismatch.expected, currentHashes[mismatch.field]);
      assert.equal(mismatch.actual, record.metadata[mismatch.field] ?? null);
    }
  });
}
