const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('pull requests automatically request a Copilot review', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '..', '.github', 'workflows', 'copilot-review.yml'),
    'utf8',
  );

  assert.match(
    workflow,
    /pull_request_target:\s+types: \[opened, ready_for_review, synchronize\]/,
  );
  assert.match(workflow, /if: github\.event\.pull_request\.draft == false/);
  assert.match(workflow, /pull-requests: write/);
  assert.match(workflow, /reviewers\[\]=copilot-pull-request-reviewer\[bot\]/);
  assert.doesNotMatch(workflow, /actions\/checkout/);
});
