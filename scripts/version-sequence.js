#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const STABLE_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function readDocument(root, relativePath) {
  const file = path.join(root, relativePath);
  const source = fs.readFileSync(file, 'utf8');

  return {
    file,
    relativePath,
    source,
    data: JSON.parse(source),
  };
}

function readVersionState(root) {
  const packageDocument = readDocument(root, 'package.json');
  const pluginDocument = readDocument(root, 'plugin.json');
  const marketplaceDocument = readDocument(
    root,
    path.join('.github', 'plugin', 'marketplace.json'),
  );
  const marketplaceEntries = marketplaceDocument.data.plugins?.filter(
    ({ name }) => name === pluginDocument.data.name,
  );

  if (marketplaceEntries?.length !== 1) {
    throw new Error(
      `Expected one marketplace entry for ${pluginDocument.data.name}, found ${
        marketplaceEntries?.length ?? 0
      }`,
    );
  }

  const versions = [
    ['package.json', packageDocument.data.version],
    ['plugin.json', pluginDocument.data.version],
    ['marketplace metadata', marketplaceDocument.data.metadata?.version],
    ['marketplace plugin', marketplaceEntries[0].version],
  ];

  if (versions.some(([, version]) => typeof version !== 'string')) {
    throw new Error('Every published manifest must contain a string version');
  }

  const uniqueVersions = new Set(versions.map(([, version]) => version));
  if (uniqueVersions.size !== 1) {
    throw new Error(
      `Version mismatch: ${versions.map(([name, version]) => `${name}=${version}`).join(', ')}`,
    );
  }

  const version = versions[0][1];
  if (!STABLE_SEMVER.test(version)) {
    throw new Error(`Version must use stable Semantic Version format: ${version}`);
  }

  return {
    version,
    documents: [
      { ...packageDocument, expectedVersionFields: 1 },
      { ...pluginDocument, expectedVersionFields: 1 },
      { ...marketplaceDocument, expectedVersionFields: 2 },
    ],
  };
}

function nextPatchVersion(version) {
  const [, major, minor, patch] = STABLE_SEMVER.exec(version);
  const nextPatch = Number(patch) + 1;

  if (!Number.isSafeInteger(nextPatch)) {
    throw new Error(`Patch version exceeds the safe integer range: ${patch}`);
  }

  return `${major}.${minor}.${nextPatch}`;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceVersionFields(document, currentVersion, nextVersion) {
  const pattern = new RegExp(
    `("version"\\s*:\\s*)"${escapeRegExp(currentVersion)}"`,
    'g',
  );
  const matches = document.source.match(pattern) ?? [];

  if (matches.length !== document.expectedVersionFields) {
    throw new Error(
      `${document.relativePath} contains ${matches.length} matching version fields; expected ${document.expectedVersionFields}`,
    );
  }

  return document.source.replace(pattern, `$1"${nextVersion}"`);
}

function run(command, root = process.cwd()) {
  if (!['bump', 'check'].includes(command)) {
    throw new Error('Usage: version-sequence.js <bump|check>');
  }

  const state = readVersionState(root);
  if (command === 'check') {
    return state.version;
  }

  const nextVersion = nextPatchVersion(state.version);
  const writes = state.documents.map((document) => ({
    file: document.file,
    source: replaceVersionFields(document, state.version, nextVersion),
  }));

  for (const write of writes) {
    fs.writeFileSync(write.file, write.source);
  }

  return nextVersion;
}

if (require.main === module) {
  try {
    const version = run(process.argv[2]);
    process.stdout.write(`${version}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  nextPatchVersion,
  readVersionState,
  replaceVersionFields,
  run,
};
