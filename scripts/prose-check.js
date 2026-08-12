#!/usr/bin/env node

const {
  analyzeProse,
  validateAnalysisOptions,
  validatePreservation,
} = require('../lib/prose-analysis');

function parseOptions(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--artifact') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing value for --artifact.');
      }
      options.artifact = value;
      index += 1;
    } else if (args[index] === '--language') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing value for --language.');
      }
      options.language = value;
      index += 1;
    } else {
      throw new Error(`Unknown option: ${args[index]}`);
    }
  }
  validateAnalysisOptions(options);
  return options;
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      input += chunk;
    });
    process.stdin.on('end', () => resolve(input));
    process.stdin.on('error', reject);
  });
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  let report;

  if (command === 'lint') {
    const options = parseOptions(args);
    report = analyzeProse(await readStdin(), options);
  } else if (command === 'preserve') {
    if (args.length > 0) {
      throw new Error('The preserve command does not accept options.');
    }
    const input = await readStdin();
    const request = JSON.parse(input);
    if (typeof request.source !== 'string' || typeof request.output !== 'string') {
      throw new Error('Preservation input must contain string source and output fields.');
    }
    report = validatePreservation(request.source, request.output, {
      protected: request.protected,
    });
  } else {
    throw new Error('Usage: prose-check.js <lint|preserve>');
  }

  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exitCode = report.issues.length > 0 ? 1 : 0;
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  });
}

module.exports = { main, parseOptions };
