import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}
export function settings() {
  const config = readJson(join(ROOT, 'fork/config.json'));
  const upstream = readJson(join(ROOT, 'fork/upstream.json'));
  if (!/^@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/.test(config.packageName)) throw Error('packageName must be a scoped npm package name.');
  if (!/^[a-z][a-z0-9-]*$/.test(config.command)) throw Error('Invalid command name.');
  if (!/^[A-Za-z][A-Za-z0-9 -]*$/.test(config.displayName)) throw Error('Invalid displayName.');
  if (!/^\.[a-z0-9][a-z0-9-]*$/.test(config.homeDirectory)) throw Error('Invalid homeDirectory.');
  if (!Number.isSafeInteger(config.revision) || config.revision < 1) throw Error('revision must be a positive integer.');
  if (!/^\d+\.\d+\.\d+$/.test(upstream.version)) throw Error('Only stable upstream versions are supported.');
  if (upstream.tag !== 'rust-v' + upstream.version || !/^[a-f0-9]{40}$/.test(upstream.commit)) throw Error('Invalid pinned upstream metadata.');
  if (config.repositoryUrl && !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/.test(config.repositoryUrl)) throw Error('repositoryUrl must be your GitHub repository URL.');
  return { config, upstream, version: upstream.version + '-fork.' + config.revision };
}
export const PLATFORMS = [
  { id: 'linux-x64', os: 'linux', cpu: 'x64', target: 'x86_64-unknown-linux-musl', runner: 'ubuntu-24.04' },
  { id: 'linux-arm64', os: 'linux', cpu: 'arm64', target: 'aarch64-unknown-linux-musl', runner: 'ubuntu-24.04-arm' },
  { id: 'darwin-x64', os: 'darwin', cpu: 'x64', target: 'x86_64-apple-darwin', runner: 'macos-15-intel' },
  { id: 'darwin-arm64', os: 'darwin', cpu: 'arm64', target: 'aarch64-apple-darwin', runner: 'macos-15' },
  { id: 'win32-x64', os: 'win32', cpu: 'x64', target: 'x86_64-pc-windows-msvc', runner: 'windows-2025' },
  { id: 'win32-arm64', os: 'win32', cpu: 'arm64', target: 'aarch64-pc-windows-msvc', runner: 'windows-11-arm' },
];
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', stdio: 'pipe', ...options });
  if (result.error || result.status !== 0) throw Error([command + ' ' + args.join(' '), result.error?.message, result.stdout, result.stderr].filter(Boolean).join('\n'));
  return result.stdout?.trim() ?? '';
}
export function npm(args, options = {}) {
  // npm's JavaScript entry point avoids cmd.exe quoting and .cmd spawning issues on Windows.
  const npmPath = process.env.npm_execpath;
  if (npmPath) return run(process.execPath, [npmPath, ...args], options);
  if (process.platform === 'win32') {
    const output = run('where.exe', ['npm.cmd']).split(/\r?\n/)[0];
    return run(process.execPath, [join(dirname(output), 'node_modules/npm/bin/npm-cli.js'), ...args], options);
  }
  return run('npm', args, options);
}
export async function githubJson(endpoint) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'copilot-cli-fork-tools' };
  if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
  const response = await fetch('https://api.github.com' + endpoint, { headers, signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error('GitHub request failed with HTTP ' + response.status);
  return response.json();
}
