import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, settings, run } from '../tools/common.mjs';
import { brandUiText, rootReadme } from '../tools/presentation.mjs';
import { auditBranding } from '../tools/audit-branding.mjs';
const { config, upstream, version } = settings();
const read = file => readFileSync(join(ROOT, file), 'utf8');
test('generated README files keep LF line endings on Windows checkouts', () => {
  const attributes = run('git', ['check-attr', 'eol', '--', 'README.md', 'README.fork.md', 'fork/upstream/README.md']);
  for (const file of ['README.md', 'README.fork.md', 'fork/upstream/README.md']) {
    assert.ok(attributes.includes(file + ': eol: lf'));
    assert.ok(!read(file).includes('\r\n'), file);
  }
});

test('public installation entry points use this distribution and preserve original attribution', () => {
  assert.equal(read('README.md'), rootReadme(config, upstream, version));
  assert.ok(read('README.md').includes('npm install -g ' + config.packageName + '@latest'));
  assert.ok(read('README.md').includes('copilot app') === false);
  assert.equal(read('fork/upstream/README.md').trimEnd(), run('git', ['show', upstream.commit + ':README.md'], { maxBuffer: 16 * 1024 * 1024 }).trimEnd());
  assert.equal(JSON.parse(read('package.json')).name, config.packageName.split('/')[1] + '-workspace');
});
test('reviewed UI text changes leave model IDs, auth and real services intact', () => {
  const protectedText = 'gpt-5-codex CODEX_HOME codex_core::Codex OAuth https://chatgpt.com/codex Codex Web Sign in with ChatGPT to use Codex as part of your paid plan';
  assert.equal(brandUiText(protectedText, config), protectedText);
  assert.ok(read('codex-rs/utils/cli/src/cloud_options.rs').includes('Open the session on Codex Cloud.'));
  assert.ok(read('codex-rs/tui/src/session_start.rs').includes('message.contains(" is archived. Run `codex unarchive ")'));
  assert.ok(read('codex-rs/tui/src/session_start.rs').includes('message.contains(" is archived. Run `' + config.command + ' unarchive ")'));
  const gatewayFixture = read('codex-rs/tui/src/history_cell/tests.rs').match(/fn error_event_gateway_device_login_snapshot\(\) \{[\s\S]*?\n\}/)[0];
  assert.ok(gatewayFixture.includes('`codex --no-daemon`'));
  assert.ok(read('codex-rs/tui/src/onboarding/bedrock_tests.rs').includes('.starts_with("Using ' + config.displayName + '")'));
  assert.ok(read('codex-rs/tui/src/app/tests/active_reconnect_tests.rs').includes('line.contains("background service")'));
  assert.ok(!read('codex-rs/tui/src/version.rs').includes(config.displayName + ' CLI version'));
  assert.ok(read('codex-rs/tui/src/startup_draft_tests.rs').includes('"Ask ' + config.displayName + '"'));
  assert.ok(read('codex-rs/tui/src/markdown_render_tests.rs').includes('Span::styled("' + config.command + '", MarkdownStyles::default().code)'));

  assert.equal(brandUiText('Ask Codex to do anything. Run `codex login`.', config), 'Ask ' + config.displayName + ' to do anything. Run `' + config.command + ' login`.');
  assert.equal(brandUiText(brandUiText('Ask Codex to do anything', config), config), 'Ask ' + config.displayName + ' to do anything');
});
test('fallback update channels cannot execute official installers', () => {
  const source = read('codex-rs/tui/src/update_action.rs');
  assert.ok(!source.includes('@openai/codex'));
  assert.ok(!source.includes('chatgpt.com/codex/install'));
  assert.ok(!source.includes('("brew",'));
  assert.ok(source.includes('Self::PublicStable => &["update"]'));
  assert.ok(source.includes(config.packageName + '@latest'));
  const doctor = read('codex-rs/cli/src/doctor/updates.rs');
  assert.ok(doctor.indexOf('if !COPILOT_ENABLE_UPSTREAM_UPDATE_PROBES') < doctor.indexOf('match fetch_latest_version('));
  const main = read('codex-rs/cli/src/main.rs');
  assert.ok(!main.includes('${config.command}'));
  const guard = main.indexOf('if !COPILOT_ENABLE_UPSTREAM_DAEMON_UPDATES');
  assert.ok(guard > 0);
  assert.ok(guard < main.indexOf('let result = codex_app_server_daemon::update(http_client_factory)'));
});
test('maintained branding audit has no outstanding issues', () => {
  assert.deepEqual(auditBranding().issues, []);
});

// Exercise generation from untouched upstream sources independently of the worktree.
test('all update-channel rules apply to the pinned source and are repeatable', async () => {
  const { applyUpdateChannels } = await import('../tools/update-channels.mjs');
  const files = new Map();
  const inputConfig = { ...config, command: 'example-agent', packageName: '@example/agent-cli' };
  const previous = { ...config, command: 'codex', packageName: '@openai/codex' };
  const edit = (file, transform) => {
    const original = files.get(file) ?? run('git', ['show', upstream.commit + ':' + file], { maxBuffer: 16 * 1024 * 1024 }) + '\n';
    files.set(file, transform(original));
  };
  applyUpdateChannels({ config: inputConfig, previous, edit });
  const generated = new Map(files);
  for (const source of files.values()) assert.ok(!source.includes('${config.'));
  assert.ok(files.get('codex-rs/cli/src/main.rs').includes('Run `example-agent update`'));
  assert.ok(files.get('codex-rs/tui/src/update_action.rs').includes('@example/agent-cli@latest'));
  applyUpdateChannels({ config: inputConfig, previous: inputConfig, edit });
  assert.deepEqual(files, generated);
});

test('CI can fetch only the pinned upstream tag in a shallow checkout', async () => {
  const { baselineFetchArgs } = await import('../tools/ensure-baseline.mjs');
  const shallow = baselineFetchArgs(upstream, true);
  assert.ok(shallow.includes('--depth=1'));
  assert.ok(shallow.includes('refs/tags/' + upstream.tag + ':refs/tags/' + upstream.tag));
  assert.ok(!baselineFetchArgs(upstream, false).includes('--depth=1'));
  assert.throws(() => baselineFetchArgs({ ...upstream, repository: 'https://example.invalid/repo' }, true), /Unexpected baseline/);
});

test('baseline preparation works in a real clone while preserving shallow history', async () => {
  const { mkdirSync, mkdtempSync, writeFileSync, cpSync, rmSync } = await import('node:fs');
  const { resolve, sep } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const work = join(ROOT, 'work');
  mkdirSync(work, { recursive: true });
  const temporary = mkdtempSync(join(work, 'baseline-test-'));
  try {
    const source = join(temporary, 'source');
    const clone = join(temporary, 'clone');
    mkdirSync(source);
    const git = (...args) => run('git', args, { cwd: source, maxBuffer: 16 * 1024 * 1024 });
    git('init', '-b', 'main');
    git('config', 'user.name', 'Baseline fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'core.autocrlf', 'false');
    writeFileSync(join(source, 'README.md'), 'Pinned baseline\n');
    git('add', '--all');
    git('commit', '-m', 'baseline');
    const commit = git('rev-parse', 'HEAD');
    git('tag', upstream.tag);
    cpSync(join(ROOT, 'fork/tools'), join(source, 'fork/tools'), { recursive: true });
    writeFileSync(join(source, 'fork/config.json'), JSON.stringify(config));
    writeFileSync(join(source, 'fork/upstream.json'), JSON.stringify({ ...upstream, commit }));
    git('add', '--all');
    git('commit', '-m', 'fork tools');
    git('-c', 'core.longpaths=true', 'clone', '--depth=1', '--no-tags', pathToFileURL(source).href, clone);
    run('git', ['config', 'url.' + pathToFileURL(source).href + '.insteadOf', upstream.repository], { cwd: clone });
    const output = run(process.execPath, ['fork/tools/ensure-baseline.mjs'], { cwd: clone });
    assert.ok(output.includes('Pinned upstream source is available'));
    assert.equal(run('git', ['rev-parse', upstream.tag + '^{commit}'], { cwd: clone }), commit);
    assert.equal(run('git', ['rev-parse', '--is-shallow-repository'], { cwd: clone }), 'true');
    assert.equal(run('git', ['show', upstream.tag + ':README.md'], { cwd: clone }), 'Pinned baseline');
  } finally {
    assert.ok(resolve(temporary).startsWith(resolve(work) + sep));
    rmSync(temporary, { recursive: true, force: true });
  }
});

test('exec and nested plugin help use the configured command', () => {
  for (const file of ['codex-rs/exec/src/cli.rs', 'codex-rs/cli/src/plugin_cmd.rs', 'codex-rs/cli/src/marketplace_cmd.rs', 'codex-rs/cli/src/mcp_cmd.rs']) {
    const text = read(file);
    assert.ok(!/(?:override_usage|bin_name)\s*=\s*"codex(?: |")/.test(text), file);
    assert.ok(text.includes('"' + config.command + ' '), file);
  }
});
