import { join } from 'node:path';
import { ROOT, run } from './common.mjs';
const cwd = join(ROOT, 'codex-rs');
const metadata = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--no-deps'], { cwd, maxBuffer: 16 * 1024 * 1024 }));
const members = new Set(metadata.workspace_members);
const packages = metadata.packages.filter(p => members.has(p.id)).map(p => p.name).sort();
for (let index = 0; index < packages.length; index += 8) {
  const batch = packages.slice(index, index + 8);
  run('cargo', ['fmt', ...batch.flatMap(name => ['--package', name]), '--', '--check'], { cwd, maxBuffer: 16 * 1024 * 1024 });
}
console.log('Rust formatting passed for ' + packages.length + ' workspace packages.');
