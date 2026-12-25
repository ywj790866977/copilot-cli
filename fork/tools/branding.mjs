export const NOTICE = '// Modified for the independent Copilot CLI distribution. See README.fork.md.\n';
export function replaceChecked(text, before, after, expected = 1) {
  if (before === after) return text;
  const beforeCount = text.split(before).length - 1;
  const afterCount = text.split(after).length - 1;
  if (beforeCount === 0 && afterCount === expected) return text;
  if (beforeCount !== expected) throw Error('Upstream branding anchor changed: ' + JSON.stringify(before) + ' (expected ' + expected + ', found ' + beforeCount + ')');
  return text.replaceAll(before, after);
}
export function rustNotice(text) { return text.startsWith(NOTICE) ? text : NOTICE + text; }
export function brandDaemonEntrypoints(text, command) {
  text = text.replaceAll('"bin/codex.exe"', '"bin/' + command + '.exe"');
  text = text.replaceAll('"bin/codex"', '"bin/' + command + '"');
  for (const name of new Set(['codex', command])) {
    text = text.replaceAll('if cfg!(windows) { "' + name + '.exe" } else { "' + name + '" }',
      'if cfg!(windows) {\n        "' + command + '.exe"\n    } else {\n        "' + command + '"\n    }');
  }
  text = text.replaceAll('!matches!(manifest.entrypoint.as_str(), "bin/' + command + '" | "bin/' + command + '.exe")',
    '!matches!(\n                manifest.entrypoint.as_str(),\n                "bin/' + command + '" | "bin/' + command + '.exe"\n            )');
  return rustNotice(text);
}
export function rebrandSnapshot(text, before, after) {
  const lines = text.split('\n');
  const difference = before.length - after.length;
  const headerRows = new Map();
  let row = 0, inContent = false;
  for (const line of lines) {
    if (line.includes('content: [')) { inContent = true; continue; }
    if (inContent && line.trim() === '],') inContent = false;
    if (inContent && /^\s*"/.test(line)) {
      if (line.includes(before)) headerRows.set(row, line.indexOf(before) - line.indexOf('"') - 1);
      row++;
    }
  }
  return lines.map(line => {
    if (line.includes(before)) {
      line = line.replaceAll(before, after);
      if (difference > 0) {
        line = line.replace(/( {2,})([│┃])/g, (_, spaces, border) => spaces + ' '.repeat(difference) + border);
        if (!/[│┃]/.test(line.slice(line.indexOf(after) + after.length))) line = line.replace(/( {2,})(["'],?|)$/, (_, spaces, end) => spaces + ' '.repeat(difference) + end);
      }
    }
    if (difference !== 0 && /^\s*x: \d+, y: \d+,/.test(line)) {
      line = line.replace(/x: (\d+), y: (\d+),/, (match, xText, yText) => {
        const x = Number(xText), y = Number(yText), position = headerRows.get(y);
        return position !== undefined && x >= position + before.length ? 'x: ' + (x - difference) + ', y: ' + y + ',' : match;
      });
    }
    return line;
  }).join('\n');
}
export function brandLauncher(source, config) {
  source = source.replaceAll('\r\n', '\n');
  const [scope, name] = config.packageName.split('/');
  source = replaceChecked(source, '// Unified entry point for the Codex CLI.', '// Modified for the independent ' + config.displayName + ' distribution.\n// Derived from OpenAI Codex CLI under Apache-2.0.');
  if ((source.match(/"@openai\/codex-(?:linux|darwin|win32)-(?:x64|arm64)"/g) || []).length !== 6) throw Error('The upstream platform map changed. Review the launcher.');
  source = source.replaceAll('@openai/codex', config.packageName);
  source = source.replaceAll('"@openai", "codex"', JSON.stringify(scope) + ', ' + JSON.stringify(name));
  source = source.replaceAll('"@openai", "codex.json"', JSON.stringify(scope) + ', ' + JSON.stringify(name + '.json'));
  source = source.replaceAll('Reinstall Codex:', 'Reinstall ' + config.displayName + ':');
  const executableExpression = 'process.platform === "win32" ? "codex.exe" : "codex"';
  const brandedExecutableExpression = 'process.platform === "win32" ? "' + config.command + '.exe" : "' + config.command + '"';
  if (!source.includes(executableExpression)) throw Error('Upstream executable path anchor changed in launcher.');
  source = source.replace(executableExpression, brandedExecutableExpression);
  if (source.includes('@openai')) throw Error('Unconverted upstream npm scope in launcher.');
  return source;
}
