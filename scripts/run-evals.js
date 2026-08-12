#!/usr/bin/env node

const { createHash } = require('node:crypto');
const {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');
const {
  assessEvidenceFreshness,
  assessHumanReview,
  assessReviewEvidence,
  assessRelease,
  findEmbeddedOutputs,
  findEmbeddedOutputsBySource,
} = require('./evaluation-gates');

const root = join(__dirname, '..');
const defaultProfile = {
  model: 'gpt-5.4',
  effort: 'medium',
};

function resolveProfile(env = process.env, defaults = defaultProfile) {
  const valueOrDefault = (value, fallback) => {
    if (typeof value !== 'string') {
      return fallback;
    }
    return value.trim() || fallback;
  };

  return {
    model: valueOrDefault(env.SIGNAL_PROSE_EVAL_MODEL, defaults.model),
    effort: valueOrDefault(env.SIGNAL_PROSE_EVAL_EFFORT, defaults.effort),
  };
}

function sha256(file) {
  const content = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(content).digest('hex');
}

function buildRuntimeSources(skillPath, referencesDir) {
  return [
    { name: 'SKILL.md', path: skillPath },
    ...readdirSync(referencesDir)
      .filter((file) => file.endsWith('.md'))
      .sort()
      .map((file) => ({
        name: `references/${file}`,
        path: join(referencesDir, file),
      })),
  ];
}

function sha256RuntimeSources(sources) {
  const hash = createHash('sha256');
  for (const source of [...sources].sort((left, right) => left.name.localeCompare(right.name))) {
    const content = readFileSync(source.path, 'utf8').replace(/\r\n/g, '\n');
    hash.update(source.name);
    hash.update('\0');
    hash.update(content);
    hash.update('\0');
  }
  return hash.digest('hex');
}

function buildCaptureHashes({ casesPath, skillPath, policyPath, runtimeSources }) {
  const hashes = {
    casesSha256: sha256(casesPath),
    skillSha256: sha256(skillPath),
    policySha256: sha256(policyPath),
  };
  if (runtimeSources) {
    hashes.runtimeSha256 = sha256RuntimeSources(runtimeSources);
  }
  return hashes;
}

function buildPrompt(scenario, arm) {
  const prefix = arm === 'skill-only' ? 'Use the /signal-prose skill. ' : '';
  return `${prefix}Return only the requested output; do not explain your work.\n\n${scenario.prompt}\n\n${scenario.input}`;
}

function buildCopilotArgs(scenario, arm, pluginDir, profile = defaultProfile) {
  const args = [];
  if (arm !== 'baseline') {
    args.push('--plugin-dir', pluginDir);
  }
  args.push(
    '--model',
    profile.model,
    '--effort',
    profile.effort,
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
    buildPrompt(scenario, arm),
  );
  return args;
}

function buildCommandProfile(arm, profile = defaultProfile) {
  const pluginArg =
    arm === 'baseline'
      ? ''
      : ` --plugin-dir ${arm === 'skill-only' ? '<skill-only-plugin-dir>' : '.'}`;
  return `copilot${pluginArg} --model ${profile.model} --effort ${profile.effort} --no-custom-instructions --disable-builtin-mcps --no-remote --no-remote-export --no-auto-update --available-tools "" --no-color --silent --prompt "<wrapper containing the scenario prompt and input verbatim>"`;
}

function assertCleanBaselinePlugins(pluginListOutput) {
  if (/\bsignal-prose(?:@|\s|$)/i.test(pluginListOutput)) {
    throw new Error(
      'Baseline capture aborted because an ambient Signal Prose plugin is installed.',
    );
  }
}

function createSkillOnlyPlugin() {
  const pluginDir = mkdtempSync(join(tmpdir(), 'signal-prose-skill-only-'));
  cpSync(join(root, 'skills'), join(pluginDir, 'skills'), { recursive: true });
  writeFileSync(
    join(pluginDir, 'plugin.json'),
    JSON.stringify({ name: 'signal-prose-skill-only', skills: 'skills/' }),
  );
  return pluginDir;
}

function run() {
  const arm = process.argv[2];
  if (!['baseline', 'skill-only', 'hybrid'].includes(arm)) {
    throw new Error(
      'Usage: node scripts/run-evals.js <baseline|skill-only|hybrid> [output.jsonl]',
    );
  }

  const outputPath = resolve(root, process.argv[3] ?? `evals/${arm}.jsonl`);
  const profile = resolveProfile();
  const casesPath = join(root, 'evals', 'cases.jsonl');
  const skillPath = join(root, 'skills', 'signal-prose', 'SKILL.md');
  const referencesDir = join(root, 'skills', 'signal-prose', 'references');
  const policyPath = join(referencesDir, 'core-policy.md');
  const runtimeSources = buildRuntimeSources(skillPath, referencesDir);
  const captureHashes = buildCaptureHashes({
    casesPath,
    skillPath,
    policyPath,
    runtimeSources,
  });
  const cases = readFileSync(casesPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const pluginDir =
    arm === 'skill-only' ? createSkillOnlyPlugin() : arm === 'hybrid' ? root : undefined;

  try {
    const version = spawnSync('copilot', ['--version'], { encoding: 'utf8' });
    if (version.error || version.status !== 0) {
      throw version.error ?? new Error(version.stderr);
    }
    if (arm === 'baseline') {
      const plugins = spawnSync('copilot', ['--no-color', 'plugin', 'list'], {
        encoding: 'utf8',
      });
      if (plugins.error || plugins.status !== 0) {
        throw plugins.error ?? new Error(plugins.stderr);
      }
      assertCleanBaselinePlugins(plugins.stdout);
    }

    const records = cases.map((scenario, index) => {
      process.stderr.write(`[${index + 1}/${cases.length}] ${scenario.id}\n`);
      const result = spawnSync(
        'copilot',
        buildCopilotArgs(scenario, arm, pluginDir, profile),
        {
          cwd: root,
          encoding: 'utf8',
          maxBuffer: 1024 * 1024,
          timeout: 180_000,
        },
      );
      if (result.error || result.status !== 0) {
        throw result.error ?? new Error(`${scenario.id}: ${result.stderr}`);
      }

      return {
        id: scenario.id,
        rawOutput: result.stdout,
        metadata: {
          capturedAt: new Date().toISOString(),
          cliVersion: version.stdout.trim(),
          model: profile.model,
          effort: profile.effort,
          arm,
          ...captureHashes,
          commandProfile: buildCommandProfile(arm, profile),
          ambientPluginCaveat:
            'Copilot CLI exposes no disable-all-plugins flag, so globally installed plugins remain available in every arm.',
        },
      };
    });

    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${records.map((record) => JSON.stringify(record)).join('\n')}\n`);
    process.stdout.write(`${records.length} ${arm} records written to ${outputPath}\n`);
  } finally {
    if (arm === 'skill-only') {
      rmSync(pluginDir, { recursive: true, force: true });
    }
  }
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  assessEvidenceFreshness,
  assessHumanReview,
  assessReviewEvidence,
  assessRelease,
  assertCleanBaselinePlugins,
  buildCaptureHashes,
  buildCommandProfile,
  buildCopilotArgs,
  buildPrompt,
  buildRuntimeSources,
  findEmbeddedOutputs,
  findEmbeddedOutputsBySource,
  resolveProfile,
  sha256,
  sha256RuntimeSources,
};
