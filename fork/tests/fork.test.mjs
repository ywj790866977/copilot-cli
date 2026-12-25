import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, statSync, copyFileSync, cpSync, symlinkSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, settings, PLATFORMS, writeJson, readJson, npm, run } from '../tools/common.mjs';
import { replaceChecked, brandLauncher, rebrandSnapshot, brandDaemonEntrypoints } from '../tools/branding.mjs';
import { prepareMain, preparePlatform, prepareWindowsStandalone, validateRuntime } from '../tools/packaging.mjs';
const { config, upstream, version } = settings();
const scratch = join(ROOT, 'work');
mkdirSync(scratch, { recursive: true });
const temp = mkdtempSync(join(scratch, 'fork-test-'));
after(() => {
  const absolute = resolve(temp);
  assert.ok(absolute.startsWith(resolve(scratch) + sep));
  rmSync(absolute, { recursive: true, force: true });
});
const read = file => readFileSync(join(ROOT, file), 'utf8');
const sourceLauncher = read('codex-cli/bin/codex.js');
test('pinned source matches the official release commit', () => {
  assert.equal(run('git', ['rev-parse', upstream.tag + '^{commit}']), upstream.commit);
  assert.match(version, /^\d+\.\d+\.\d+-fork\.[1-9]\d*$/);
});
test('branding anchor checks are repeatable and reject upstream drift', () => {
  const changed = replaceChecked('before before', 'before', 'after', 2);
  assert.equal(changed, 'after after');
  assert.equal(replaceChecked(changed, 'before', 'after', 2), changed);
  assert.throws(() => replaceChecked('unknown', 'before', 'after'), /anchor changed/);
  assert.throws(() => replaceChecked('before before', 'before', 'after'), /anchor changed/);
});
test('launcher and package names agree on every platform', () => {
  const launcher = brandLauncher(sourceLauncher, config);
  const pkg = readJson(join(ROOT, 'fork/npm/package.json'));
  assert.equal(pkg.name, config.packageName);
  assert.equal(pkg.version, version);
  assert.equal(pkg.bin[config.command], 'bin/' + config.command + '.js');
  assert.equal(Object.keys(pkg.optionalDependencies).length, 6);
  for (const platform of PLATFORMS) {
    assert.ok(launcher.includes('"' + platform.target + '": "' + config.packageName + '-' + platform.id + '"'));
    assert.equal(pkg.optionalDependencies[config.packageName + '-' + platform.id], version);
  }
  assert.ok(!launcher.includes('@openai'));
  assert.ok(launcher.includes('CODEX_MANAGED_PACKAGE_ROOT'));
});
test('launcher normalizes CRLF input and rejects a changed platform map', () => {
  assert.equal(brandLauncher(sourceLauncher.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'), config), brandLauncher(sourceLauncher, config));
  assert.throws(() => brandLauncher(sourceLauncher.replace('@openai/codex-linux-x64', '@openai/new-package'), config), /platform map changed/);
});
test('snapshot branding preserves aligned right-hand columns', () => {
  const original = '  >_ OpenAI Codex (vtest)    │ next';
  const updated = rebrandSnapshot(original, 'OpenAI Codex', 'Copilot CLI');
  assert.equal(updated.indexOf('│'), original.indexOf('│'));
  assert.equal(rebrandSnapshot('OpenAI Codex (vtest)', 'OpenAI Codex', 'Copilot CLI'), 'Copilot CLI (vtest)');
});

test('daemon executable branding preserves Rust formatting and is repeatable', () => {
  for (const file of ['managed_install.rs', 'release_pruning.rs']) {
    const path = 'codex-rs/app-server-daemon/src/' + file;
    const original = run('git', ['show', upstream.commit + ':' + path]) + '\n';
    const branded = brandDaemonEntrypoints(original, config.command);
    assert.equal(branded, read(path).replaceAll('\r\n', '\n'));
    assert.equal(brandDaemonEntrypoints(branded, config.command), branded);
    assert.ok(!branded.includes('"bin/codex.exe"'));
  }
});

test('native workflows check Rust formatting before compiling binaries', () => {
  for (const file of ['copilot-native.yml', 'copilot-windows.yml']) {
    const workflow = read('.github/workflows/' + file);
    const format = workflow.indexOf('node fork/tools/check-rust-format.mjs');
    const build = workflow.indexOf('uses: ./.github/actions/build-cargo-package-binaries');
    assert.ok(format >= 0 && format < build, file);
  }
});
test('public CLI branding and isolated default configuration are in source', () => {
  const main = read('codex-rs/cli/src/main.rs');
  assert.ok(main.includes('name = "' + config.command + '"'));
  assert.ok(main.includes('bin_name = "' + config.command + '"'));
  const home = read('codex-rs/utils/home-dir/src/lib.rs');
  assert.ok(home.includes('["COPILOT_HOME", "CODEX_HOME"]'));
  assert.equal(home.split('.push("' + config.homeDirectory + '")').length - 1, 2);
  assert.ok(read('codex-rs/tui/src/history_cell/session.rs').includes('"' + config.displayName + '".bold()'));
});
test('both upstream update prompt entry points are disabled', () => {
  const updates = read('codex-rs/tui/src/updates.rs');
  assert.ok(updates.includes('const COPILOT_ENABLE_UPSTREAM_UPDATES: bool = false;'));
  assert.equal(updates.split('if !COPILOT_ENABLE_UPSTREAM_UPDATES').length - 1, 2);
});
test('explicit update command uses the independent distribution channel', () => {
  const main = read('codex-rs/cli/src/main.rs');
  const body = main.slice(main.indexOf('async fn run_update_command('));
  assert.ok(body.includes('npm install -g ' + config.packageName + '@latest'));
  assert.ok(body.indexOf('if !COPILOT_ENABLE_UPSTREAM_UPDATES') < body.indexOf('codex_tui::get_update_action()'));
  assert.ok(body.indexOf('return Ok(());') < body.indexOf('codex_tui::get_update_action()'));
  assert.ok(main.includes('Show update instructions for this independent distribution.'));
});
test('main package includes license, notices and source attribution', () => {
  const directory = prepareMain(join(temp, 'main'));
  const pkg = readJson(join(directory, 'package.json'));
  assert.ok(!pkg.dependencies);
  assert.ok(!pkg.scripts?.postinstall);
  assert.match(readFileSync(join(directory, 'LICENSE'), 'utf8'), /Apache License/);
  assert.match(readFileSync(join(directory, 'NOTICE'), 'utf8'), /Copyright.*2025.*OpenAI/);
  assert.equal(readJson(join(directory, 'UPSTREAM.json')).commit, upstream.commit);
});
function fixture(platform, name = platform.id) {
  const directory = join(temp, 'runtimes', name);
  mkdirSync(directory, { recursive: true });
  const suffix = platform.os === 'win32' ? '.exe' : '';
  const files = ['bin/codex' + suffix, 'bin/codex-code-mode-host' + suffix, 'bin/codex-exec-server' + suffix, 'codex-path/rg' + suffix];
  if (platform.os === 'linux') files.push('codex-resources/bwrap');
  if (platform.os === 'win32') files.push('codex-resources/codex-command-runner.exe', 'codex-resources/codex-windows-sandbox-setup.exe');
  for (const file of files) { mkdirSync(join(directory, file, '..'), { recursive: true }); writeFileSync(join(directory, file), 'fixture only'); }
  writeJson(join(directory, 'codex-package.json'), { layoutVersion: 1, target: platform.target, version: upstream.version, variant: 'codex', execServer: 'bin/codex-exec-server' + suffix });
  writeJson(join(directory, 'COPILOT-BUILD.json'), { upstreamCommit: upstream.commit, packageVersion: version, packageName: config.packageName });
  return directory;
}
test('all six native packages contain the required runtime and attribution', () => {
  for (const platform of PLATFORMS) {
    const directory = preparePlatform(platform.target, fixture(platform), join(temp, 'packages'));
    const pkg = readJson(join(directory, 'package.json'));
    assert.equal(pkg.name, config.packageName + '-' + platform.id);
    assert.equal(pkg.version, version);
    assert.deepEqual(pkg.os, [platform.os]);
    assert.deepEqual(pkg.cpu, [platform.cpu]);
    assert.ok(existsSync(join(directory, 'vendor', platform.target, 'codex-package.json')));
    assert.ok(existsSync(join(directory, 'vendor', platform.target, 'bin', config.command + (platform.os === 'win32' ? '.exe' : ''))));
    assert.ok(existsSync(join(directory, 'LICENSE')));
    assert.throws(() => preparePlatform(platform.target, join(temp, 'runtimes', platform.id), join(temp, 'packages')), /already exists/);
  }
});
test('stale and incomplete runtime inputs fail before packaging', () => {
  const platform = PLATFORMS[0];
  const runtime = fixture(platform, 'stale');
  const file = join(runtime, 'COPILOT-BUILD.json');
  const metadata = readJson(file);
  writeJson(file, { ...metadata, upstreamCommit: '0'.repeat(40) });
  assert.throws(() => validateRuntime(platform, runtime), /metadata does not match/);
  writeJson(file, metadata);
  writeFileSync(join(runtime, 'codex-resources/bwrap'), '');
  assert.throws(() => validateRuntime(platform, runtime), /Missing runtime/);
});
test('npm dry-run contains only the launcher, metadata and legal documentation', () => {
  const report = JSON.parse(npm(['pack', join(ROOT, 'fork/npm'), '--dry-run', '--json', '--ignore-scripts']));
  const files = report[0].files.map(file => file.path).sort();
  assert.deepEqual(files, ['LICENSE', 'NOTICE', 'README.md', 'UPSTREAM.json', 'bin/' + config.command + '.js', 'package.json'].sort());
});
test('missing native dependency reports the fork install command', () => {
  const isolated = prepareMain(join(temp, 'missing-native'));
  const result = spawnSync(process.execPath, [join(isolated, 'bin', config.command + '.js'), '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(config.packageName + '@latest'));
  assert.ok(!result.stderr.includes('install -g @openai/codex'));
});
test('real process launch preserves arguments, managed install root and exit status', () => {
  const platform = PLATFORMS.find(p => p.os === process.platform && p.cpu === process.arch);
  assert.ok(platform);
  const directory = prepareMain(join(temp, 'process-fixture'));
  const executable = join(directory, 'vendor', platform.target, 'bin', platform.os === 'win32' ? config.command + '.exe' : config.command);
  mkdirSync(join(executable, '..'), { recursive: true });
  if (process.platform === 'win32') copyFileSync(process.execPath, executable);
  else symlinkSync(process.execPath, executable);
  const launcher = join(directory, 'bin', config.command + '.js');
  const result = spawnSync(process.execPath, [launcher, '--eval', 'console.log(JSON.stringify({ args: process.argv.slice(1), root: process.env.CODEX_MANAGED_PACKAGE_ROOT, marker: process.env.FORK_TEST_MARKER })); process.exit(7)', '--', 'argument with spaces', '中文参数'], { encoding: 'utf8', env: { ...process.env, FORK_TEST_MARKER: 'retained' } });
  assert.equal(result.status, 7, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.args, ['argument with spaces', '中文参数']);
  assert.equal(resolve(actual.root), resolve(directory));
  assert.equal(actual.marker, 'retained');
});
test('only fork workflows are active and all six targets are configured', () => {
  const active = readdirSync(join(ROOT, '.github/workflows')).filter(file => /\.ya?ml$/.test(file));
  assert.equal(active.length, 4);
  assert.ok(active.every(file => file.startsWith('copilot-')));
  const workflow = read('.github/workflows/copilot-native.yml');
  for (const platform of PLATFORMS) assert.ok(workflow.includes('target: ' + platform.target));
  assert.ok(workflow.includes('default: false'));
  assert.ok(workflow.includes('environment: npm'));
  assert.ok(readdirSync(join(ROOT, '.github/upstream-workflows')).length > 0);
});
test('reapplying branding leaves every tracked source file unchanged', () => {
  const before = run('git', ['diff', '--no-ext-diff', '--', 'codex-rs', 'README.md'], { maxBuffer: 16 * 1024 * 1024 });
  run(process.execPath, ['fork/tools/apply-branding.mjs']);
  const after = run('git', ['diff', '--no-ext-diff', '--', 'codex-rs', 'README.md'], { maxBuffer: 16 * 1024 * 1024 });
  assert.equal(after, before);
});

test('upstream merge can resume, preserve fork changes and refresh packages', { timeout: 30000 }, () => {
  const repository = join(temp, 'sync-fixture');
  mkdirSync(repository, { recursive: true });
  const git = (...args) => run('git', args, { cwd: repository, maxBuffer: 16 * 1024 * 1024 });
  const save = (file, text) => { mkdirSync(join(repository, file, '..'), { recursive: true }); writeFileSync(join(repository, file), text); };
  git('init', '-b', 'synthetic-upstream');
  git('config', 'core.longpaths', 'true');
  git('config', 'core.autocrlf', 'false');
  git('config', 'user.name', 'Copilot fixture test');
  git('config', 'user.email', 'fixture@example.invalid');
  const originals = ['codex-rs/exec/src/cli.rs', 'codex-rs/cli/src/daemon_update_tests.rs', 'codex-rs/app-server-daemon/src/managed_install.rs', 'codex-rs/app-server-daemon/src/prepare_install.rs', 'codex-rs/app-server-daemon/src/migration.rs', 'codex-rs/app-server-daemon/src/release_pruning.rs', 'package.json', 'codex-rs/tui/src/update_action.rs', 'codex-rs/cli/src/doctor/updates.rs', 'README.md', 'LICENSE', 'NOTICE', 'codex-cli/bin/codex.js', 'codex-rs/cli/src/main.rs', 'codex-rs/tui/src/updates.rs', 'codex-rs/tui/src/history_cell/session.rs', 'codex-rs/exec/src/event_processor_with_human_output.rs', 'codex-rs/utils/home-dir/src/lib.rs'];
  for (const file of originals) save(file, run('git', ['show', upstream.commit + ':' + file], { maxBuffer: 16 * 1024 * 1024 }) + '\n');
  save('.github/workflows/upstream.yml', 'name: Synthetic upstream\non: push\n');
  save('.gitignore', '/work/\n/dist/\n');
  git('add', '--all');
  git('commit', '-m', 'Synthetic upstream baseline');
  const base = git('rev-parse', 'HEAD');
  git('tag', 'rust-v0.180.0');
  git('switch', '-c', 'synthetic-latest');
  save('upstream-new-feature.txt', 'New upstream feature must survive the merge.\n');
  save('.github/workflows/new-upstream.yml', 'name: New synthetic upstream job\non: push\n');
  git('add', '--all');
  git('commit', '-m', 'Synthetic next release');
  const latest = git('rev-parse', 'HEAD');
  git('tag', 'rust-v0.181.0');
  git('switch', '-c', 'fork/copilot-cli', base);
  cpSync(join(ROOT, 'fork/tools'), join(repository, 'fork/tools'), { recursive: true });
  for (const file of ['README.fork.md', 'fork/config.json', '.github/workflows/copilot-ci.yml', '.github/workflows/copilot-native.yml', '.github/workflows/copilot-upstream.yml']) save(file, read(file));
  writeJson(join(repository, 'fork/upstream.json'), { ...upstream, version: '0.180.0', tag: 'rust-v0.180.0', commit: base });
  const fixtureConfig = readJson(join(repository, 'fork/config.json'));
  fixtureConfig.revision = 4;
  writeJson(join(repository, 'fork/config.json'), fixtureConfig);
  save('fork/own-feature.txt', 'Independent downstream modification.\n');
  mkdirSync(join(repository, 'fork/tests'), { recursive: true });
  save('fork/tests/update.test.mjs', 'import test from "node:test"; import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; test("new runtime package version", () => assert.equal(JSON.parse(readFileSync("fork/npm/package.json", "utf8")).version, "0.181.0-fork.1"));\n');
  run(process.execPath, ['fork/tools/apply-branding.mjs'], { cwd: repository });
  git('add', '--all');
  git('commit', '-m', 'Synthetic downstream branding');
  git('merge', '--no-commit', '--no-ff', 'rust-v0.181.0');
  writeJson(join(repository, '.git/COPILOT_PENDING_UPSTREAM.json'), { ...upstream, version: '0.181.0', tag: 'rust-v0.181.0', commit: latest });
  const output = run(process.execPath, ['fork/tools/update-upstream.mjs', '--continue', '--commit'], { cwd: repository, maxBuffer: 16 * 1024 * 1024 });
  assert.ok(output.includes('Upstream sync committed'));
  assert.equal(readJson(join(repository, 'fork/upstream.json')).commit, latest);
  assert.equal(readJson(join(repository, 'fork/config.json')).revision, 1);
  assert.equal(readJson(join(repository, 'fork/npm/package.json')).version, '0.181.0-fork.1');
  assert.ok(readFileSync(join(repository, 'README.fork.md'), 'utf8').includes('| 上游稳定版 | 0.181.0 |'));
  assert.ok(existsSync(join(repository, 'upstream-new-feature.txt')));
  assert.ok(existsSync(join(repository, 'fork/own-feature.txt')));
  assert.ok(existsSync(join(repository, '.github/upstream-workflows/new-upstream.yml')));
  assert.ok(!existsSync(join(repository, '.github/workflows/new-upstream.yml')));
  git('merge-base', '--is-ancestor', latest, 'HEAD');
  assert.equal(git('status', '--porcelain'), '');
});

test('packed main and platform tarballs install together without network access', { timeout: 60000 }, () => {
  const platform = PLATFORMS.find(p => p.os === process.platform && p.cpu === process.arch);
  const runtime = fixture(platform, 'npm-install-host');
  copyFileSync(process.execPath, join(runtime, 'bin', platform.os === 'win32' ? 'codex.exe' : 'codex'));
  const platformDirectory = preparePlatform(platform.target, runtime, join(temp, 'install-packages'));
  const mainDirectory = prepareMain(join(temp, 'install-main'));
  const tarballs = join(temp, 'tarballs');
  mkdirSync(tarballs, { recursive: true });
  const packed = [];
  for (const directory of [platformDirectory, mainDirectory]) {
    const result = JSON.parse(npm(['pack', directory, '--json', '--ignore-scripts', '--pack-destination', tarballs]));
    packed.push(join(tarballs, result[0].filename));
  }
  const destination = join(temp, 'npm-installed');
  npm(['install', '--prefix', destination, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', ...packed], { maxBuffer: 16 * 1024 * 1024 });
  const launcher = join(destination, 'node_modules', ...config.packageName.split('/'), 'bin', config.command + '.js');
  const result = run(process.execPath, [launcher, '--eval', 'console.log("platform-package-loaded")']);
  assert.equal(result, 'platform-package-loaded');
});

test('standalone Windows npm package matches upstream executor staging without registry dependencies', () => {
  const platform = PLATFORMS.find(p => p.id === 'win32-x64');
  const runtime = fixture(platform, 'windows-standalone');
  const destination = join(temp, 'standalone-windows');
  prepareWindowsStandalone(platform.target, runtime, destination);
  const manifest = readJson(join(destination, 'package.json'));
  assert.equal(manifest.name, config.packageName);
  assert.equal(manifest.version, version);
  assert.deepEqual(manifest.os, ['win32']);
  assert.deepEqual(manifest.cpu, ['x64']);
  assert.equal(manifest.optionalDependencies, undefined);
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.scripts, undefined);
  const report = JSON.parse(npm(['pack', destination, '--dry-run', '--json', '--ignore-scripts']));
  const files = new Set(report[0].files.map(file => file.path));
  for (const file of ['bin/' + config.command + '.exe', 'bin/codex-code-mode-host.exe', 'codex-path/rg.exe', 'codex-resources/codex-command-runner.exe', 'codex-resources/codex-windows-sandbox-setup.exe']) {
    assert.ok(files.has('vendor/' + platform.target + '/' + file), file);
  }
  assert.ok(!files.has('vendor/' + platform.target + '/bin/codex-exec-server.exe'));
  assert.equal(readJson(join(destination, 'vendor', platform.target, 'codex-package.json')).execServer, undefined);
  assert.ok(existsSync(join(runtime, 'bin/codex-exec-server.exe')));
  assert.equal(readJson(join(runtime, 'codex-package.json')).execServer, 'bin/codex-exec-server.exe');
  assert.throws(() => prepareWindowsStandalone(platform.target, runtime, destination), /already exists/);
  assert.throws(() => prepareWindowsStandalone(PLATFORMS[0].target, runtime, join(temp, 'wrong-platform')), /Windows target/);
});

test('single Windows tarball installs offline and creates a global command shim', { skip: process.platform !== 'win32' || process.arch !== 'x64', timeout: 60000 }, () => {
  const platform = PLATFORMS.find(p => p.id === 'win32-x64');
  const runtime = fixture(platform, 'standalone-offline');
  copyFileSync(process.execPath, join(runtime, 'bin/codex.exe'));
  const directory = prepareWindowsStandalone(platform.target, runtime, join(temp, 'standalone-offline-package'));
  const tarballs = join(temp, 'standalone-tarballs');
  mkdirSync(tarballs, { recursive: true });
  const report = JSON.parse(npm(['pack', directory, '--json', '--ignore-scripts', '--pack-destination', tarballs]));
  const prefix = join(temp, 'global install with spaces');
  npm(['install', '--global', '--prefix', prefix, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', join(tarballs, report[0].filename)], { maxBuffer: 16 * 1024 * 1024 });
  assert.ok(existsSync(join(prefix, config.command + '.cmd')));
  assert.ok(existsSync(join(prefix, config.command + '.ps1')));
  const shim = join(prefix, config.command + '.cmd');
  const shimResult = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '""' + shim + '" --version"'], { encoding: 'utf8', windowsVerbatimArguments: true });
  assert.equal(shimResult.status, 0, shimResult.stderr);
  assert.equal(shimResult.stdout.trim(), process.version);
  const launcher = join(prefix, 'node_modules', ...config.packageName.split('/'), 'bin', config.command + '.js');
  assert.equal(run(process.execPath, [launcher, '--eval', 'console.log("standalone-offline-loaded")']), 'standalone-offline-loaded');
});
