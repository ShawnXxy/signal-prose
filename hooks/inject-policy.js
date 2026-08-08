#!/usr/bin/env node

const { readFileSync } = require('node:fs');
const { join } = require('node:path');

try {
  const policy = readFileSync(
    join(__dirname, '..', 'skills', 'signal-prose', 'references', 'core-policy.md'),
    'utf8',
  ).trim();
  process.stdout.write(JSON.stringify(policy ? { additionalContext: policy } : {}));
} catch {
  process.stdout.write('{}');
}
