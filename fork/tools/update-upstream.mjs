import { existsSync, readFileSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, settings, githubJson, run, readJson, writeJson } from './common.mjs';
const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false }, continue: { type: 'boolean', default: false }, commit: { type: 'boolean', default: false }, json: { type: 'boolean', default: false } } });
if (values.apply && values.continue) throw Error('Use either --apply or --continue.');
if (values.commit && !values.apply && !values.continue) throw Error('--commit requires --apply or --continue.');
const { upstream: current } = settings();
const statePath = resolve(ROOT, run('git', ['rev-parse', '--git-path', 'COPILOT_PENDING_UPSTREAM.json']));
function assertResolved() {
  if (run('git', ['diff', '--name-only', '--diff-filter=U'])) throw Error('Resolve and git add all merge conflicts before using --continue.');
}
async function latestStable() {
  const release = await githubJson('/repos/openai/codex/releases/latest');
  if (release.draft || release.prerelease || !/^rust-v\d+\.\d+\.\d+$/.test(release.tag_name)) throw Error('GitHub latest release is not a stable Rust release.');
  const version = release.tag_name.slice(6);
  const response = await fetch('https://registry.npmjs.org/@openai%2fcodex/latest', { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error('Cannot verify upstream npm latest, HTTP ' + response.status);
  const registry = await response.json();
  if (registry.version !== version) throw Error('GitHub and npm latest differ. Retry after the upstream release completes.');
  let object = (await githubJson('/repos/openai/codex/git/ref/tags/' + release.tag_name)).object;
  for (let depth = 0; object.type === 'tag' && depth < 5; depth++) object = (await githubJson('/repos/openai/codex/git/tags/' + object.sha)).object;
  if (object.type !== 'commit' || !/^[a-f0-9]{40}$/.test(object.sha)) throw Error('Cannot resolve upstream release to a commit.');
  return { repository: current.repository, tag: release.tag_name, version, commit: object.sha, releasedAt: release.published_at, checkedOn: new Date().toISOString().slice(0, 10) };
}
const latest = values.continue ? readJson(statePath) : await latestStable();
const compare = (a, b) => {
  const aa = a.split('.').map(BigInt), bb = b.split('.').map(BigInt);
  for (let i = 0; i < 3; i++) if (aa[i] !== bb[i]) return aa[i] > bb[i] ? 1 : -1;
  return 0;
};
if (!values.apply && !values.continue) {
  const report = { current, latest, updateAvailable: compare(latest.version, current.version) > 0, sameVersionCommitChanged: latest.version === current.version && latest.commit !== current.commit };
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}
if (latest.version === current.version && latest.commit !== current.commit) throw Error('The same upstream release now points to a different commit. Review it manually.');
if (!values.continue) {
  if (compare(latest.version, current.version) < 0) throw Error('Refusing to downgrade the upstream baseline.');
  if (latest.commit === current.commit) { console.log('Already on the latest stable upstream release ' + current.tag); process.exit(0); }
  if (run('git', ['status', '--porcelain'])) throw Error('Commit or stash local changes before syncing upstream.');
  if (existsSync(resolve(ROOT, run('git', ['rev-parse', '--git-path', 'MERGE_HEAD'])))) throw Error('A merge is already in progress.');
  if (!run('git', ['branch', '--show-current'])) throw Error('Check out a fork branch before syncing.');
  if (run('git', ['remote', 'get-url', 'upstream']).replace(/\.git$/, '') !== current.repository.replace(/\.git$/, '')) throw Error('The upstream remote does not match the pinned official repository.');
  run('git', ['fetch', '--no-tags', 'upstream', 'refs/tags/' + latest.tag + ':refs/tags/' + latest.tag]);
  if (run('git', ['rev-parse', latest.tag + '^{commit}']) !== latest.commit) throw Error('Fetched release commit differs from GitHub metadata.');
  writeJson(statePath, latest);
  try { run('git', ['merge', '--no-commit', '--no-ff', latest.tag]); }
  catch (error) { console.error(error.message); throw Error('Merge needs attention. Resolve the conflicts and run node fork/tools/update-upstream.mjs --continue, or use git merge --abort.'); }
} else {
  assertResolved();
  const mergeHead = resolve(ROOT, run('git', ['rev-parse', '--git-path', 'MERGE_HEAD']));
  if (!existsSync(mergeHead) || readFileSync(mergeHead, 'utf8').trim() !== latest.commit) throw Error('Pending sync metadata does not match the active merge.');
}
assertResolved();
writeJson(join(ROOT, 'fork/upstream.json'), latest);
const config = readJson(join(ROOT, 'fork/config.json'));
if (latest.version !== current.version) config.revision = 1;
writeJson(join(ROOT, 'fork/config.json'), config);
console.log(run(process.execPath, ['fork/tools/apply-branding.mjs']));
const tests = readdirSync(join(ROOT, 'fork/tests')).filter(file => file.endsWith('.test.mjs')).map(file => 'fork/tests/' + file);
console.log(run(process.execPath, ['--test', ...tests], { maxBuffer: 16 * 1024 * 1024 }));
if (values.commit) {
  run('git', ['add', '--all']);
  run('git', ['commit', '-m', 'Sync OpenAI Codex CLI ' + latest.tag]);
  unlinkSync(statePath);
  console.log('Upstream sync committed. Run the native build workflow before publishing.');
} else {
  console.log('Upstream sync prepared. Review git diff and git diff --cached, run native builds, then git add --all and git commit.');
}
