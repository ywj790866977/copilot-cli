import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../tools/common.mjs';

const read = file => readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');

test('daily upstream synchronization is opt-in and checks out complete main history', () => {
  const workflow = read('.github/workflows/copilot-upstream.yml');
  assert.ok(workflow.includes('cron: "17 4 * * *"'));
  assert.ok(workflow.includes("vars.COPILOT_AUTO_SYNC == 'true'"));
  assert.match(workflow, /sync:\n[\s\S]*?default: false/);
  assert.ok(workflow.includes('ref: main'));
  assert.ok(workflow.includes('fetch-depth: 0'));
  assert.ok(workflow.includes('persist-credentials: false'));
  assert.ok(workflow.includes('sameVersionCommitChanged'));
});

test('upstream synchronization preserves existing branches and never merges or publishes automatically', () => {
  const workflow = read('.github/workflows/copilot-upstream.yml');
  assert.ok(workflow.includes('git remote add upstream https://github.com/openai/codex.git'));
  assert.ok(workflow.includes('node fork/tools/update-upstream.mjs --apply --commit'));
  assert.ok(workflow.includes('gh pr create --base main --head "$SYNC_BRANCH"'));
  assert.ok(workflow.includes('actual.commit !== latest.commit'));
  assert.ok(!workflow.includes('--force'));
  assert.ok(!workflow.includes('gh pr merge'));
  assert.ok(!workflow.includes('gh pr review'));
  assert.ok(!workflow.includes('npm publish'));
});

test('upstream PRs explicitly dispatch both validation workflows without publishing or duplicate builds', () => {
  const workflow = read('.github/workflows/copilot-upstream.yml');
  assert.ok(workflow.includes('actions: write'));
  assert.ok(workflow.includes('for workflow in copilot-ci.yml copilot-windows.yml'));
  assert.ok(workflow.includes('--commit "$head_sha" --event workflow_dispatch'));
  assert.ok(workflow.includes('gh workflow run "$workflow" --ref "$SYNC_BRANCH" -f publish=false'));
  assert.ok(workflow.includes('if test "$count" -eq 0; then'));
});

test('Windows main changes build automatically with no automatic npm publication', () => {
  const workflow = read('.github/workflows/copilot-windows.yml');
  assert.match(workflow, /push:\n\s+branches: \[main\]/);
  assert.ok(workflow.includes('"codex-rs/**"'));
  assert.ok(workflow.includes('"fork/**"'));
  assert.ok(workflow.includes('"!fork/**/*.md"'));
  assert.match(workflow, /publish:\n[\s\S]*?default: false/);
  assert.ok(!workflow.includes('workflow_run:'));
});

test('maintenance checks use Intel macOS runners without changing native ARM release builds', () => {
  const checks = read('.github/workflows/copilot-ci.yml');
  assert.ok(checks.includes('os: [ubuntu-24.04, windows-2025, macos-15-intel]'));
  const native = read('.github/workflows/copilot-native.yml');
  assert.match(native, /target: aarch64-apple-darwin\n\s+runner: macos-15\n\s+id: darwin-arm64/);
});

test('npm publication uses OIDC-capable npm and only accepts reviewed main', () => {
  for (const file of ['copilot-windows.yml', 'copilot-native.yml']) {
    const workflow = read('.github/workflows/' + file);
    const publish = workflow.slice(workflow.lastIndexOf('\n  publish:'));
    assert.ok(publish.includes("if: inputs.publish && github.ref == 'refs/heads/main'"), file);
    assert.ok(publish.includes('environment: npm'), file);
    assert.ok(publish.includes('id-token: write'), file);
    assert.ok(publish.includes('npm install --global npm@11.21.0'), file);
    assert.ok(workflow.includes("if: inputs.publish && github.ref != 'refs/heads/main'"), file);
    assert.ok(workflow.indexOf('Require main for npm publication') < workflow.indexOf('uses: actions/checkout@'), file);
  }
});
