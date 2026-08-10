#!/usr/bin/env node

const { createHash } = require('node:crypto');
const { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const root = join(__dirname, '..');

function sha256(file) {
  const content = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(content).digest('hex');
}

function buildPrompt(scenario, arm) {
  const prefix = arm === 'skill-only' ? 'Use the /signal-prose skill. ' : '';
  return `${prefix}Return only the requested output; do not explain your work.\n\n${scenario.prompt}\n\n${scenario.input}`;
}

function buildCopilotArgs(scenario, arm, pluginDir) {
  return [
    '--plugin-dir',
    pluginDir,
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
    buildPrompt(scenario, arm),
  ];
}

function buildCommandProfile(arm) {
  const pluginDir = arm === 'skill-only' ? '<skill-only-plugin-dir>' : '.';
  return `copilot --plugin-dir ${pluginDir} --model gpt-5.4 --effort medium --no-custom-instructions --disable-builtin-mcps --no-remote --no-remote-export --no-auto-update --available-tools "" --no-color --silent --prompt "<wrapper containing the scenario prompt and input verbatim>"`;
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
  if (!['skill-only', 'hybrid'].includes(arm)) {
    throw new Error('Usage: node scripts/run-evals.js <skill-only|hybrid> [output.jsonl]');
  }

  const outputPath = resolve(root, process.argv[3] ?? `evals/${arm}.jsonl`);
  const casesPath = join(root, 'evals', 'cases.jsonl');
  const skillPath = join(root, 'skills', 'signal-prose', 'SKILL.md');
  const policyPath = join(root, 'skills', 'signal-prose', 'references', 'core-policy.md');
  const cases = readFileSync(casesPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const pluginDir = arm === 'skill-only' ? createSkillOnlyPlugin() : root;

  try {
    const version = spawnSync('copilot', ['--version'], { encoding: 'utf8' });
    if (version.error || version.status !== 0) {
      throw version.error ?? new Error(version.stderr);
    }

    const records = cases.map((scenario, index) => {
      process.stderr.write(`[${index + 1}/${cases.length}] ${scenario.id}\n`);
      const result = spawnSync('copilot', buildCopilotArgs(scenario, arm, pluginDir), {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        timeout: 180_000,
      });
      if (result.error || result.status !== 0) {
        throw result.error ?? new Error(`${scenario.id}: ${result.stderr}`);
      }

      return {
        id: scenario.id,
        rawOutput: result.stdout,
        metadata: {
          capturedAt: new Date().toISOString(),
          cliVersion: version.stdout.trim(),
          model: 'gpt-5.4',
          effort: 'medium',
          arm,
          casesSha256: sha256(casesPath),
          skillSha256: sha256(skillPath),
          policySha256: sha256(policyPath),
          commandProfile: buildCommandProfile(arm),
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

module.exports = { buildCommandProfile, buildCopilotArgs, buildPrompt, sha256 };
