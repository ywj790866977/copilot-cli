import { readdirSync, readFileSync, createReadStream } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { ROOT, settings, PLATFORMS, npm, run } from './common.mjs';
const { values } = parseArgs({ options: { directory: { type: 'string', default: 'dist/copilot-artifacts' }, publish: { type: 'boolean', default: false } } });
const { config, version } = settings();
const directory = resolve(ROOT, values.directory);
const expected = PLATFORMS.map(p => config.packageName + '-' + p.id).concat(config.packageName);
const packages = new Map();
for (const file of readdirSync(directory).filter(file => file.endsWith('.tgz'))) {
  const tarball = join(directory, file);
  const metadata = JSON.parse(run('tar', ['-xOf', tarball, 'package/package.json']));
  if (!expected.includes(metadata.name) || metadata.version !== version || packages.has(metadata.name)) throw Error('Unexpected, duplicate or stale tarball: ' + file);
  const hash = createHash('sha512');
  for await (const chunk of createReadStream(tarball)) hash.update(chunk);
  packages.set(metadata.name, { tarball, integrity: 'sha512-' + hash.digest('base64') });
}
if (packages.size !== expected.length) throw Error('All six platform packages and the main package are required.');
for (const name of expected) {
  const { tarball, integrity } = packages.get(name);
  if (!values.publish) { console.log('Would publish ' + name + '@' + version + ' from ' + tarball); continue; }
  let existing;
  try { existing = JSON.parse(npm(['view', name + '@' + version, 'dist.integrity', '--json'])); }
  catch (error) { if (!error.message.includes('E404')) throw error; }
  if (existing) {
    if (existing !== integrity) throw Error('Registry already contains different bytes for ' + name + '@' + version + '. Increase revision.');
    console.log('Existing identical package verified: ' + name + '@' + version);
    console.log(npm(['dist-tag', 'add', name + '@' + version, 'latest']));
  } else console.log(npm(['publish', tarball, '--access', 'public', '--tag', 'latest'], { maxBuffer: 16 * 1024 * 1024 }));
}
