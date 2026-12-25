import { readFileSync, writeFileSync, mkdirSync, cpSync, statSync, existsSync, rmSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, PLATFORMS, settings, readJson, writeJson } from './common.mjs';
import { brandLauncher } from './branding.mjs';
export const DIST = join(ROOT, 'dist/copilot-npm');
function attribution(directory) {
  for (const file of ['LICENSE', 'NOTICE']) writeFileSync(join(directory, file), readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n')); 
  const notice = '\nIndependent Copilot CLI derivative distribution.\nModified packaging, command name, display branding and configuration defaults.\nBased on OpenAI Codex CLI. Not affiliated with OpenAI or GitHub.\nSee UPSTREAM.json for the original source revision.\n';
  writeFileSync(join(directory, 'NOTICE'), readFileSync(join(ROOT, 'NOTICE'), 'utf8').replaceAll('\r\n', '\n') + notice);
  writeJson(join(directory, 'UPSTREAM.json'), settings().upstream);
  writeFileSync(join(directory, 'README.md'), readFileSync(join(ROOT, 'README.fork.md'), 'utf8').replaceAll('\r\n', '\n')); 
}
function metadata(name, description) {
  const { config, upstream, version } = settings();
  return { name, version, description, license: 'Apache-2.0', type: 'module',
    ...(config.repositoryUrl ? { repository: { type: 'git', url: 'git+' + config.repositoryUrl, directory: 'fork/npm' } } : {}),
    codexUpstream: { version: upstream.version, commit: upstream.commit },
    publishConfig: { access: 'public' } };
}
export function prepareMain(destination = join(ROOT, 'fork/npm')) {
  const { config, version } = settings();
  mkdirSync(join(destination, 'bin'), { recursive: true });
  const source = readFileSync(join(ROOT, 'codex-cli/bin/codex.js'), 'utf8');
  writeFileSync(join(destination, 'bin', config.command + '.js'), brandLauncher(source, config), { mode: 0o755 });
  writeJson(join(destination, 'package.json'), { ...metadata(config.packageName, config.displayName + ' — independent derivative of OpenAI Codex CLI'),
    bin: { [config.command]: 'bin/' + config.command + '.js' }, engines: { node: '>=22' },
    files: ['bin/' + config.command + '.js', 'LICENSE', 'NOTICE', 'README.md', 'UPSTREAM.json'],
    optionalDependencies: Object.fromEntries(PLATFORMS.map(p => [config.packageName + '-' + p.id, version])) });
  attribution(destination);
  return destination;
}
export function validateRuntime(platform, directory) {
  const { upstream, version, config } = settings();
  const manifest = readJson(join(directory, 'codex-package.json'));
  const suffix = platform.os === 'win32' ? '.exe' : '';
  if (manifest.layoutVersion !== 1 || manifest.target !== platform.target || manifest.version !== upstream.version || manifest.variant !== 'codex') throw Error('Runtime manifest does not match the pinned upstream release and target.');
  const build = readJson(join(directory, 'COPILOT-BUILD.json'));
  if (build.upstreamCommit !== upstream.commit || build.packageVersion !== version || build.packageName !== config.packageName) throw Error('Runtime build metadata does not match this fork. Rebuild it.');
  const required = ['bin/codex' + suffix, 'bin/codex-code-mode-host' + suffix, 'bin/codex-exec-server' + suffix, 'codex-path/rg' + suffix];
  if (platform.os === 'linux') required.push('codex-resources/bwrap');
  if (platform.os === 'win32') required.push('codex-resources/codex-command-runner.exe', 'codex-resources/codex-windows-sandbox-setup.exe');
  for (const file of required) {
    if (!statSync(join(directory, file)).isFile() || statSync(join(directory, file)).size === 0) throw Error('Missing runtime file: ' + file);
  }
  return manifest;
}
function copyNpmRuntime(platform, source, destination) {
  cpSync(source, destination, { recursive: true, dereference: true });
  // Match upstream npm staging while preserving the canonical runtime archive.
  // The main CLI retains the exec-server command.
  const suffix = platform.os === 'win32' ? '.exe' : '';
  const { config } = settings();
  const upstreamEntrypoint = join(destination, 'bin', 'codex' + suffix);
  const brandedEntrypoint = join(destination, 'bin', config.command + suffix);
  renameSync(upstreamEntrypoint, brandedEntrypoint);
  rmSync(join(destination, 'bin', 'codex-exec-server' + suffix));
  const manifest = readJson(join(destination, 'codex-package.json'));
  manifest.entrypoint = 'bin/' + config.command + suffix;
  delete manifest.execServer;
  writeJson(join(destination, 'codex-package.json'), manifest);
}
export function preparePlatform(target, runtimeDirectory, destinationRoot = DIST) {
  const platform = PLATFORMS.find(p => p.target === target);
  if (!platform) throw Error('Unsupported Rust target: ' + target);
  const source = resolve(runtimeDirectory);
  validateRuntime(platform, source);
  const { config } = settings();
  const directory = join(destinationRoot, 'platform-' + platform.id);
  if (existsSync(directory)) throw Error('Platform package directory already exists. Use a fresh output directory: ' + directory);
  mkdirSync(directory, { recursive: true });
  copyNpmRuntime(platform, source, join(directory, 'vendor', target));
  writeJson(join(directory, 'package.json'), { ...metadata(config.packageName + '-' + platform.id, config.displayName + ' native runtime for ' + platform.id),
    os: [platform.os], cpu: [platform.cpu], files: ['vendor', 'LICENSE', 'NOTICE', 'README.md', 'UPSTREAM.json'] });
  attribution(directory);
  return directory;
}

export function prepareWindowsStandalone(target, runtimeDirectory, destination) {
  const platform = PLATFORMS.find(p => p.target === target && p.os === 'win32');
  if (!platform) throw Error('Standalone Windows packaging requires a supported Windows target.');
  const source = resolve(runtimeDirectory);
  validateRuntime(platform, source);
  const directory = resolve(destination);
  if (existsSync(directory)) throw Error('Standalone output directory already exists. Use a fresh directory.');
  prepareMain(directory);
  const file = join(directory, 'package.json');
  const metadata = readJson(file);
  delete metadata.optionalDependencies;
  metadata.os = [platform.os];
  metadata.cpu = [platform.cpu];
  metadata.files.push('vendor');
  writeJson(file, metadata);
  copyNpmRuntime(platform, source, join(directory, 'vendor', target));
  return directory;
}
