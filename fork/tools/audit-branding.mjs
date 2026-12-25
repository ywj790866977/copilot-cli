import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, settings } from './common.mjs';
import { UI_PHRASES, UI_REPLACEMENTS, walkFiles } from './presentation.mjs';
export function auditBranding() {
  const { config } = settings();
  const issues = [];
  const files = [...walkFiles('codex-rs/cli/src', ['.rs']), ...walkFiles('codex-rs/tui/src', ['.rs']), ...walkFiles('codex-rs/exec/src', ['.rs']), ...walkFiles('codex-rs/utils/cli/src', ['.rs'])];
  const retained = { sourceFiles: 0, matchingLines: 0, examples: [] };
  for (const file of files) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    if (/(?:override_usage|bin_name)\s*=\s*"codex(?: |")/.test(text)) issues.push({ file, reason: 'Hardcoded upstream name in command help' });
    if (!file.includes('/ui_tree/')) for (const phrase of [...UI_PHRASES, ...UI_REPLACEMENTS.map(([before]) => before)]) if (text.includes(phrase)) issues.push({ file, reason: 'Reviewed UI phrase still uses upstream name', phrase });
    if (new RegExp(config.displayName + ' (?:Cloud|Web|Desktop|extension)\\b', 'i').test(text)) issues.push({ file, reason: 'A real upstream service may have been rebranded' });
    const lines = text.split(/\r?\n/).filter(line => /codex/i.test(line));
    if (lines.length) {
      retained.sourceFiles++;
      retained.matchingLines += lines.length;
      if (retained.examples.length < 8) retained.examples.push(file);
    }
  }
  for (const file of ['README.md', 'docs/install.md', 'docs/getting-started.md', 'codex-rs/tui/src/update_action.rs']) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    if (/npm install -g @openai\/codex|brew (?:install|upgrade)[^\n]*codex|chatgpt\.com\/codex\/install\.(?:sh|ps1)/.test(text)) issues.push({ file, reason: 'Official install or update instruction in fork entry point' });
  }
  const updates = readFileSync(join(ROOT, 'codex-rs/tui/src/update_action.rs'), 'utf8');
  if (!updates.includes(config.packageName + '@latest')) issues.push({ file: 'codex-rs/tui/src/update_action.rs', reason: 'Fork npm update target missing' });
  return {
    scope: 'Rust source under codex-rs/{cli,tui,exec}/src and codex-rs/utils/cli/src, plus fork README and installation entry points. Counts include identifiers, protocols, tests and retained service names.',
    issues,
    retained,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const report = auditBranding();
  console.log(JSON.stringify(report, null, 2));
  if (report.issues.length) process.exitCode = 1;
}
