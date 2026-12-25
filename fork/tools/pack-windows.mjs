import { mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, PLATFORMS, npm, run, settings, writeJson } from './common.mjs';
import { prepareWindowsStandalone } from './packaging.mjs';
const { values } = parseArgs({ options: {
  target: { type: 'string', default: 'x86_64-pc-windows-msvc' },
  'runtime-dir': { type: 'string' },
  destination: { type: 'string', default: 'dist/copilot-windows' },
} });
const platform = PLATFORMS.find(p => p.target === values.target && p.os === 'win32');
if (!platform || process.platform !== platform.os || process.arch !== platform.cpu) throw Error('Build and verify this package on matching Windows hardware.');
if (!values['runtime-dir']) throw Error('--runtime-dir is required.');
const runtime = resolve(values['runtime-dir']);
const { config, upstream, version } = settings();
const actual = run(join(runtime, 'bin/codex.exe'), ['--version']);
if (actual !== config.command + ' ' + upstream.version) throw Error('The runtime version or branding does not match this fork.');
const destination = resolve(ROOT, values.destination);
mkdirSync(destination, { recursive: true });
const stagingRoot = join(ROOT, 'dist/windows-staging');
mkdirSync(stagingRoot, { recursive: true });
const staging = join(mkdtempSync(join(stagingRoot, 'package-')), 'package');
prepareWindowsStandalone(platform.target, runtime, staging);
const reports = JSON.parse(npm(['pack', staging, '--json', '--ignore-scripts', '--pack-destination', destination], { maxBuffer: 16 * 1024 * 1024 }));
const report = reports[0];
if (report.name !== config.packageName || report.version !== version) throw Error('Packed package metadata mismatch.');
const paths = new Set(report.files.map(file => file.path));
for (const name of ['bin/' + config.command + '.exe', 'bin/codex-code-mode-host.exe', 'codex-path/rg.exe', 'codex-resources/codex-command-runner.exe', 'codex-resources/codex-windows-sandbox-setup.exe', 'COPILOT-BUILD.json', 'codex-package.json']) {
  if (!paths.has('vendor/' + platform.target + '/' + name)) throw Error('Packed runtime is incomplete. Missing ' + name);
}
if (paths.has('vendor/' + platform.target + '/bin/codex-exec-server.exe')) throw Error('npm package includes the standalone executor.');
writeJson(join(destination, 'pack-results.json'), reports);
console.log(JSON.stringify({ filename: join(destination, report.filename), name: report.name, version: report.version, size: report.size, integrity: report.integrity, platform: platform.id }, null, 2));
