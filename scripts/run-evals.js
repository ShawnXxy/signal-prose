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
const { dirname, extname, isAbsolute, join, relative, resolve, sep } = require('node:path');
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
const EVALUATION_ARMS = new Set(['baseline', 'skill-only', 'hybrid']);
const PROTECTED_EVAL_INPUTS = new Set(['cases.jsonl', 'generalization-cases.jsonl']);
const RUNTIME_MANIFEST_VERSION = 'signal-prose-runtime-sources-v1';

function validateProfile(profile) {
  if (
    !profile ||
    typeof profile !== 'object' ||
    typeof profile.model !== 'string' ||
    typeof profile.effort !== 'string' ||
    profile.model.trim().length === 0 ||
    profile.effort.trim().length === 0
  ) {
    throw new Error('Evaluation profile must contain non-empty model and effort strings.');
  }
  return {
    model: profile.model.trim(),
    effort: profile.effort.trim(),
  };
}

function resolveProfile(env = process.env, defaults = defaultProfile) {
  const normalizedDefaults = validateProfile(defaults);
  const valueOrDefault = (value, fallback) => {
    if (typeof value !== 'string') {
      return fallback;
    }
    return value.trim() || fallback;
  };

  return {
    model: valueOrDefault(env?.SIGNAL_PROSE_EVAL_MODEL, normalizedDefaults.model),
    effort: valueOrDefault(env?.SIGNAL_PROSE_EVAL_EFFORT, normalizedDefaults.effort),
  };
}

function sha256(file) {
  const content = normalizeSourceText(readFileSync(file, 'utf8'));
  return createHash('sha256').update(content).digest('hex');
}

function normalizeSourceText(content) {
  return content.replace(/\r\n?/g, '\n');
}

function compareUtf8(left, right) {
  return Buffer.compare(Buffer.from(left, 'utf8'), Buffer.from(right, 'utf8'));
}

function buildRuntimeSources(skillPath, referencesDir) {
  return [
    { name: 'SKILL.md', path: skillPath },
    ...readdirSync(referencesDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .sort((left, right) => compareUtf8(left.name, right.name))
      .map((entry) => ({
        name: `references/${entry.name}`,
        path: join(referencesDir, entry.name),
      })),
  ];
}

function validateRuntimeSourceName(name) {
  if (
    typeof name !== 'string' ||
    name.length === 0 ||
    name !== name.normalize('NFC') ||
    name.includes('\0') ||
    name.includes('\\') ||
    name.startsWith('/') ||
    /^[A-Za-z]:/.test(name)
  ) {
    throw new Error(`Invalid runtime source name: ${JSON.stringify(name)}`);
  }
  const segments = name.split('/');
  if (segments.some((segment) => segment.length === 0 || segment === '.' || segment === '..')) {
    throw new Error(`Invalid runtime source name: ${JSON.stringify(name)}`);
  }
}

function sha256RuntimeSources(sources) {
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error('Runtime source manifest requires at least one source.');
  }

  const names = new Set();
  const entries = sources.map((source) => {
    validateRuntimeSourceName(source?.name);
    if (names.has(source.name)) {
      throw new Error(`Duplicate runtime source name: ${source.name}`);
    }
    names.add(source.name);
    if (typeof source.path !== 'string' || source.path.length === 0) {
      throw new Error(`Invalid runtime source path for ${source.name}.`);
    }

    let content;
    try {
      content = normalizeSourceText(readFileSync(source.path, 'utf8'));
    } catch (error) {
      const wrapped = new Error(
        `Failed to read runtime source ${source.name} at ${source.path}: ${error.message}`,
      );
      wrapped.cause = error;
      throw wrapped;
    }
    return [source.name, content];
  });
  entries.sort((left, right) => compareUtf8(left[0], right[0]));

  const manifest = JSON.stringify([RUNTIME_MANIFEST_VERSION, entries]);
  return createHash('sha256').update(manifest, 'utf8').digest('hex');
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

function validateEvaluationArm(arm) {
  if (!EVALUATION_ARMS.has(arm)) {
    throw new Error(`Invalid evaluation arm: ${arm}`);
  }
  return arm;
}

function validateScenario(scenario) {
  if (
    !scenario ||
    typeof scenario !== 'object' ||
    ['id', 'prompt', 'input'].some(
      (field) =>
        typeof scenario[field] !== 'string' || scenario[field].trim().length === 0,
    )
  ) {
    throw new Error(
      'Evaluation scenario must contain non-empty id, prompt, and input strings.',
    );
  }
  return {
    ...scenario,
    id: scenario.id.trim(),
  };
}

function validatePluginDir(arm, pluginDir) {
  if (arm === 'baseline') {
    if (pluginDir !== undefined && pluginDir !== null) {
      throw new Error('Baseline evaluation must not use a plugin directory.');
    }
    return undefined;
  }
  if (typeof pluginDir !== 'string' || pluginDir.trim().length === 0) {
    throw new Error(`${arm} evaluation requires a non-empty plugin directory.`);
  }
  return pluginDir.trim();
}

function formatPrompt(scenario, arm) {
  const prefix = arm === 'skill-only' ? 'Use the /signal-prose skill. ' : '';
  return `${prefix}Return only the requested output; do not explain your work.\n\n${scenario.prompt}\n\n${scenario.input}`;
}

function formatCommandProfile(arm, profile) {
  const pluginArg =
    arm === 'baseline'
      ? ''
      : ` --plugin-dir <${arm === 'skill-only' ? 'skill-only' : 'hybrid'}-plugin-dir>`;
  return `copilot${pluginArg} --model ${profile.model} --effort ${profile.effort} --no-custom-instructions --disable-builtin-mcps --no-remote --no-remote-export --no-auto-update --available-tools "" --no-color --silent --prompt "<wrapper containing the scenario prompt and input verbatim>"`;
}

function buildCommandSpec({
  scenario,
  arm,
  pluginDir,
  profile = defaultProfile,
}) {
  const validatedArm = validateEvaluationArm(arm);
  const validatedScenario = validateScenario(scenario);
  const validatedProfile = validateProfile(profile);
  const validatedPluginDir = validatePluginDir(validatedArm, pluginDir);
  const prompt = formatPrompt(validatedScenario, validatedArm);
  const args = [];
  if (validatedPluginDir) {
    args.push('--plugin-dir', validatedPluginDir);
  }
  args.push(
    '--model',
    validatedProfile.model,
    '--effort',
    validatedProfile.effort,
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
    prompt,
  );
  return {
    arm: validatedArm,
    scenario: validatedScenario,
    profile: validatedProfile,
    pluginDir: validatedPluginDir,
    args,
    commandProfile: formatCommandProfile(validatedArm, validatedProfile),
  };
}

function buildPrompt(scenario, arm) {
  const validatedArm = validateEvaluationArm(arm);
  return formatPrompt(validateScenario(scenario), validatedArm);
}

function buildCopilotArgs(scenario, arm, pluginDir, profile = defaultProfile) {
  return buildCommandSpec({ scenario, arm, pluginDir, profile }).args;
}

function buildCommandProfile(arm, profile = defaultProfile) {
  return formatCommandProfile(validateEvaluationArm(arm), validateProfile(profile));
}

function assertCleanBaselinePlugins(pluginListOutput) {
  if (/\bsignal-prose(?:@|\s|$)/i.test(pluginListOutput)) {
    throw new Error(
      'Baseline capture aborted because an ambient Signal Prose plugin is installed.',
    );
  }
}

function createSkillOnlyPlugin(sourceRoot = root, tempParent = tmpdir()) {
  let pluginDir;
  try {
    pluginDir = mkdtempSync(join(tempParent, 'signal-prose-skill-only-'));
    cpSync(join(sourceRoot, 'skills'), join(pluginDir, 'skills'), { recursive: true });
    writeFileSync(
      join(pluginDir, 'plugin.json'),
      JSON.stringify({ name: 'signal-prose-skill-only', skills: 'skills/' }),
    );
    return pluginDir;
  } catch (error) {
    if (pluginDir) {
      rmSync(pluginDir, { recursive: true, force: true });
    }
    const wrapped = new Error(`Failed to create skill-only plugin: ${error.message}`);
    wrapped.cause = error;
    throw wrapped;
  }
}

function resolveEvalOutputPath(repoRoot, arm, outputArg) {
  validateEvaluationArm(arm);
  if (typeof repoRoot !== 'string' || repoRoot.trim().length === 0) {
    throw new Error('Repository root must be a non-empty path.');
  }
  const evalsRoot = resolve(repoRoot, 'evals');
  const outputPath =
    outputArg === undefined
      ? join(evalsRoot, `${arm}.jsonl`)
      : typeof outputArg === 'string' && outputArg.trim().length > 0
        ? resolve(repoRoot, outputArg)
        : '';
  const relativePath = outputPath ? relative(evalsRoot, outputPath) : '';
  if (
    !relativePath ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath) ||
    extname(outputPath).toLowerCase() !== '.jsonl' ||
    PROTECTED_EVAL_INPUTS.has(relativePath.toLowerCase())
  ) {
    throw new Error(
      'Evaluation output must be a non-source .jsonl file inside the evals directory.',
    );
  }
  return outputPath;
}

function run() {
  const arm = process.argv[2];
  if (!EVALUATION_ARMS.has(arm)) {
    throw new Error(
      'Usage: node scripts/run-evals.js <baseline|skill-only|hybrid> [output.jsonl]',
    );
  }

  const outputPath = resolveEvalOutputPath(root, arm, process.argv[3]);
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
    .map((line) => validateScenario(JSON.parse(line)));
  const pluginDir =
    arm === 'skill-only' ? createSkillOnlyPlugin() : arm === 'hybrid' ? root : undefined;
  const commandSpecs = cases.map((scenario) =>
    buildCommandSpec({ scenario, arm, pluginDir, profile }),
  );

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

    const records = commandSpecs.map((commandSpec, index) => {
      process.stderr.write(
        `[${index + 1}/${commandSpecs.length}] ${commandSpec.scenario.id}\n`,
      );
      const result = spawnSync(
        'copilot',
        commandSpec.args,
        {
          cwd: root,
          encoding: 'utf8',
          maxBuffer: 1024 * 1024,
          timeout: 180_000,
        },
      );
      if (result.error || result.status !== 0) {
        throw (
          result.error ??
          new Error(`${commandSpec.scenario.id}: ${result.stderr}`)
        );
      }

      return {
        id: commandSpec.scenario.id,
        rawOutput: result.stdout,
        metadata: {
          capturedAt: new Date().toISOString(),
          cliVersion: version.stdout.trim(),
          model: commandSpec.profile.model,
          effort: commandSpec.profile.effort,
          arm: commandSpec.arm,
          ...captureHashes,
          commandProfile: commandSpec.commandProfile,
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
  buildCommandSpec,
  buildCaptureHashes,
  buildCommandProfile,
  buildCopilotArgs,
  buildPrompt,
  buildRuntimeSources,
  createSkillOnlyPlugin,
  findEmbeddedOutputs,
  findEmbeddedOutputsBySource,
  resolveEvalOutputPath,
  resolveProfile,
  sha256,
  sha256RuntimeSources,
};
