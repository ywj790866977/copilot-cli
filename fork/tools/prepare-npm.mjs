import { parseArgs } from 'node:util';
import { prepareMain, preparePlatform } from './packaging.mjs';
const { values } = parseArgs({ options: { target: { type: 'string' }, 'runtime-dir': { type: 'string' }, output: { type: 'string' } } });
if (Boolean(values.target) !== Boolean(values['runtime-dir'])) throw Error('--target and --runtime-dir must be used together.');
console.log('Main package: ' + prepareMain());
if (values.target) console.log('Platform package: ' + preparePlatform(values.target, values['runtime-dir'], values.output));
