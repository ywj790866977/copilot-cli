import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, PLATFORMS, npm, readJson, settings, writeJson } from './common.mjs';
import { DIST, prepareMain } from './packaging.mjs';
const { values } = parseArgs({ options: { all: { type: 'boolean', default: false }, directory: { type: 'string' }, destination: { type: 'string' } } });
const destination = resolve(values.destination || join(DIST, 'tarballs'));
mkdirSync(destination, { recursive: true });
const directories = values.directory ? [resolve(values.directory)] : values.all ? PLATFORMS.map(p => join(DIST, 'platform-' + p.id)).concat(prepareMain()) : [prepareMain()];
const { version } = settings();
const results = [];
for (const directory of directories) {
  if (!existsSync(directory) || readJson(join(directory, 'package.json')).version !== version) throw Error('Missing or stale package: ' + directory);
  const result = JSON.parse(npm(['pack', directory, '--json', '--ignore-scripts', '--pack-destination', destination]));
  results.push(...result);
}
writeJson(join(destination, 'pack-results.json'), results);
console.log(JSON.stringify(results.map(({ filename, name, version, integrity }) => ({ filename, name, version, integrity })), null, 2));
