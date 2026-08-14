const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'version-sequence.js');

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function createFixture(versions = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-prose-version-'));
  const packageVersion = versions.package ?? '1.2.3';
  const pluginVersion = versions.plugin ?? packageVersion;
  const marketplaceVersion = versions.marketplace ?? packageVersion;
  const marketplacePluginVersion = versions.marketplacePlugin ?? packageVersion;

  writeJson(path.join(root, 'package.json'), {
    name: 'signal-prose',
    version: packageVersion,
    private: true,
  });
  writeJson(path.join(root, 'plugin.json'), {
    name: 'signal-prose',
    version: pluginVersion,
  });
  writeJson(path.join(root, '.github', 'plugin', 'marketplace.json'), {
    name: 'signal-prose',
    owner: { name: 'Signal Prose contributors' },
    metadata: { version: marketplaceVersion },
    plugins: [
      {
        name: 'signal-prose',
        version: marketplacePluginVersion,
        source: './',
      },
    ],
  });

  return root;
}

function readJson(root, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

test('bump increments the patch version in every published manifest', () => {
  const root = createFixture();

  try {
    const result = spawnSync(process.execPath, [script, 'bump'], {
      cwd: root,
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '1.2.4\n');
    assert.equal(readJson(root, 'package.json').version, '1.2.4');
    assert.equal(readJson(root, 'plugin.json').version, '1.2.4');

    const marketplace = readJson(root, path.join('.github', 'plugin', 'marketplace.json'));
    assert.equal(marketplace.metadata.version, '1.2.4');
    assert.equal(marketplace.plugins[0].version, '1.2.4');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('check reports the shared manifest version without changing files', () => {
  const root = createFixture();
  const before = fs.readFileSync(path.join(root, 'package.json'), 'utf8');

  try {
    const result = spawnSync(process.execPath, [script, 'check'], {
      cwd: root,
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '1.2.3\n');
    assert.equal(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), before);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('bump rejects manifest drift before changing any version', () => {
  const root = createFixture({ plugin: '1.2.2' });
  const files = [
    'package.json',
    'plugin.json',
    path.join('.github', 'plugin', 'marketplace.json'),
  ];
  const before = new Map(
    files.map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]),
  );

  try {
    const result = spawnSync(process.execPath, [script, 'bump'], {
      cwd: root,
      encoding: 'utf8',
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Version mismatch/);
    for (const file of files) {
      assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), before.get(file));
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
