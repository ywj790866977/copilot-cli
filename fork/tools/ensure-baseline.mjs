import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { settings, run } from './common.mjs';
export function baselineFetchArgs(upstream, shallow) {
  if (upstream.repository.replace(/\.git$/, '') !== 'https://github.com/openai/codex') throw Error('Unexpected baseline repository.');
  return ['fetch', '--no-tags', ...(shallow ? ['--depth=1'] : []), upstream.repository, 'refs/tags/' + upstream.tag + ':refs/tags/' + upstream.tag];
}
export function ensureBaseline() {
  const { upstream } = settings();
  let commit;
  try { commit = run('git', ['rev-parse', '--verify', upstream.tag + '^{commit}']); } catch {}
  if (commit && commit !== upstream.commit) throw Error('Local upstream tag differs from pinned commit.');
  if (!commit) {
    const shallow = run('git', ['rev-parse', '--is-shallow-repository']) === 'true';
    console.log(run('git', baselineFetchArgs(upstream, shallow), { maxBuffer: 16 * 1024 * 1024 }));
    commit = run('git', ['rev-parse', '--verify', upstream.tag + '^{commit}']);
  }
  if (commit !== upstream.commit) throw Error('Fetched upstream tag differs from pinned commit.');
  console.log('Pinned upstream source is available: ' + upstream.tag);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) ensureBaseline();
