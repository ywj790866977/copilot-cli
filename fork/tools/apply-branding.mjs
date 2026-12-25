import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, settings, readJson, writeJson } from './common.mjs';
import { replaceChecked, rustNotice, rebrandSnapshot } from './branding.mjs';
import { prepareMain } from './packaging.mjs';
import { applyPresentation } from './presentation.mjs';
import { applyUpdateChannels } from './update-channels.mjs';
const { config, upstream, version } = settings();
const statePath = join(ROOT, 'fork/branding-state.json');
const previous = existsSync(statePath) ? readJson(statePath) : { displayName: 'OpenAI Codex', command: 'codex', homeDirectory: '.codex', packageName: '@your-company/copilot-cli' };
const pending = new Map();
function edit(file, transform) {
  const text = pending.get(file) ?? readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
  const updated = transform(text);
  if (text !== updated) pending.set(file, updated);
}
edit('codex-rs/cli/src/main.rs', text => {
  text = replaceChecked(text, text.includes('/// Codex CLI\n') ? '/// Codex CLI\n' : '/// ' + previous.displayName + '\n', '/// ' + config.displayName + '\n');
  text = replaceChecked(text, '    bin_name = "' + (text.includes('    bin_name = "codex",') ? 'codex' : previous.command) + '",', '    bin_name = "' + config.command + '",');
  text = replaceChecked(text, '    override_usage = "' + previous.command + ' [OPTIONS] [PROMPT]\\n       ' + previous.command + ' [OPTIONS] <COMMAND> [ARGS]"', '    override_usage = "' + config.command + ' [OPTIONS] [PROMPT]\\n       ' + config.command + ' [OPTIONS] <COMMAND> [ARGS]"');
  if (text.includes('    name = "' + previous.command + '",')) text = replaceChecked(text, '    name = "' + previous.command + '",', '    name = "' + config.command + '",');
  if (!text.includes('    name = "' + config.command + '",')) text = replaceChecked(text, '    author,\n    version,', '    author,\n    name = "' + config.command + '",\n    version,');
  const updateSignature = 'async fn run_update_command(root_config_overrides: &CliConfigOverrides) -> anyhow::Result<()> {';
  const updateMessage = display => 'Update ' + display + ' with npm install -g ';
  const message = updateMessage(config.displayName) + config.packageName + '@latest, or install a newer local npm tarball.';
  const oldMessage = updateMessage(previous.displayName) + previous.packageName + '@latest, or install a newer local npm tarball.';
  if (!text.includes('// Use the independent distribution update channel.')) {
    text = replaceChecked(text, updateSignature, updateSignature + '\n    // Use the independent distribution update channel.\n    const COPILOT_ENABLE_UPSTREAM_UPDATES: bool = false;\n    if !COPILOT_ENABLE_UPSTREAM_UPDATES {\n        println!(\n            "' + message + '"\n        );\n        return Ok(());\n    }\n');
  } else {
    text = replaceChecked(text, oldMessage, message);
  }
  text = replaceChecked(text, '    /// Update Codex to the latest version.\n    ///\n    /// If automatic updates are enabled, this also updates the managed background\n    /// server. Restarting the server may interrupt active or queued work.', '    /// Show update instructions for this independent distribution.');
  text = text.replaceAll('the generic \u0060codex\u0060 command name', 'the generic \u0060' + config.command + '\u0060 command name');
  text = replaceChecked(text, '    let name = "' + (text.includes('    let name = "codex";') ? 'codex' : previous.command) + '";', '    let name = "' + config.command + '";');
  return rustNotice(text);
});
edit('codex-rs/utils/home-dir/src/lib.rs', text => {
  text = replaceChecked(text, '    let codex_home_env = std::env::var("CODEX_HOME")\n        .ok()\n        .filter(|val| !val.is_empty());', '    // Preserve CODEX_HOME as a compatibility override.\n    let codex_home_env = ["COPILOT_HOME", "CODEX_HOME"]\n        .into_iter()\n        .filter_map(|name| std::env::var(name).ok())\n        .find(|val| !val.is_empty());');
  const oldHome = text.includes('p.push(".codex")') ? '.codex' : previous.homeDirectory;
  text = replaceChecked(text, '.push("' + oldHome + '")', '.push("' + config.homeDirectory + '")', 2);
  text = text.replaceAll('~/.codex', '~/' + config.homeDirectory);
  text = text.replace('/// specified by the \u0060CODEX_HOME\u0060 environment variable.', '/// specified by COPILOT_HOME or the compatible CODEX_HOME environment variable.');
  return rustNotice(text);
});
const daemonFiles = [
  'codex-rs/app-server-daemon/src/managed_install.rs',
  'codex-rs/app-server-daemon/src/prepare_install.rs',
  'codex-rs/app-server-daemon/src/migration.rs',
  'codex-rs/app-server-daemon/src/release_pruning.rs',
];
for (const file of daemonFiles) edit(file, text => {
  text = text.replaceAll('"bin/codex.exe"', '"bin/' + config.command + '.exe"');
  text = text.replaceAll('"bin/codex"', '"bin/' + config.command + '"');
  text = text.replaceAll('if cfg!(windows) { "codex.exe" } else { "codex" }', 'if cfg!(windows) { "' + config.command + '.exe" } else { "' + config.command + '" }');
  text = text.replaceAll('"bin/codex" | "bin/codex.exe"', '"bin/' + config.command + '" | "bin/' + config.command + '.exe"');
  return rustNotice(text);
});
edit('codex-rs/tui/src/updates.rs', text => {
  if (!text.includes('const COPILOT_ENABLE_UPSTREAM_UPDATES')) text = replaceChecked(text, 'pub fn get_upgrade_version(config: &Config)', '// Update this independent distribution with npm install -g ' + config.packageName + '@latest.\nconst COPILOT_ENABLE_UPSTREAM_UPDATES: bool = false;\n\npub fn get_upgrade_version(config: &Config)');
  text = text.replaceAll('// Update this independent distribution with npm install -g ' + previous.packageName + '@latest.', '// Update this independent distribution with npm install -g ' + config.packageName + '@latest.');
  text = replaceChecked(text, 'if !config.check_for_update_on_startup || is_source_build_version(CODEX_CLI_VERSION) {', 'if !COPILOT_ENABLE_UPSTREAM_UPDATES\n        || !config.check_for_update_on_startup\n        || is_source_build_version(CODEX_CLI_VERSION)\n    {', 2);
  return rustNotice(text);
});
function visit(dir) {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) visit(file);
    else if (/\.(rs|snap)$/.test(file)) {
      const text = readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
      const before = text.includes('OpenAI Codex') ? 'OpenAI Codex' : previous.displayName;
      if (before === config.displayName || !text.includes(before)) continue;
      let result = file.endsWith('.snap') ? rebrandSnapshot(text, before, config.displayName) : text.replaceAll(before, config.displayName);
      if (file.endsWith('.rs')) result = rustNotice(result);
      else result = result.replace(/^---\r?\n/, '---\n# Modified for the independent Copilot CLI distribution.\n');
      pending.set(file, result);
    }
  }
}
visit('codex-rs/tui');
edit('codex-rs/exec/src/event_processor_with_human_output.rs', text => rustNotice(replaceChecked(text, 'OpenAI Codex v{VERSION}', config.displayName + ' v{VERSION}')));
edit('README.fork.md', text => {
  const rows = {
    '上游稳定版': upstream.version, '上游标签': upstream.tag, '上游提交': upstream.commit,
    '上游发布时间': upstream.releasedAt.slice(0, 10), '核实日期': upstream.checkedOn,
    'npm 主包': config.packageName, '命令': config.command,
    'npm 派生版本': version, '默认配置目录': '~/' + config.homeDirectory,
  };
  for (const [label, value] of Object.entries(rows)) text = text.replace(new RegExp('\\| ' + label + ' \\| [^\\n]+ \\|'), '| ' + label + ' | ' + value + ' |');
  const oldPackage = previous.packageName || '@your-company/copilot-cli';
  if (oldPackage !== config.packageName) {
    text = text.replaceAll(oldPackage, config.packageName);
    const tarballPrefix = name => name.replace(/^@/, '').replaceAll('/', '-');
    text = text.replaceAll(tarballPrefix(oldPackage) + '-', tarballPrefix(config.packageName) + '-');
  }
  return text;
});
applyUpdateChannels({ config, previous, edit });
applyPresentation({ config, previous, upstream, version, edit, pending });
// Verify every source anchor before writing anything.
for (const [file, content] of pending) {
  mkdirSync(join(ROOT, file, '..'), { recursive: true });
  writeFileSync(join(ROOT, file), content);
}
// Keep OpenAI-specific release and automation jobs out of the fork's active workflows.
const workflows = join(ROOT, '.github/workflows');
mkdirSync(join(ROOT, '.github/upstream-workflows'), { recursive: true });
for (const file of readdirSync(workflows)) {
  if (/\.ya?ml$/.test(file) && !file.startsWith('copilot-')) {
    const destination = join(ROOT, '.github/upstream-workflows', file);
    if (existsSync(destination)) throw Error('Workflow archive conflict: ' + file);
    renameSync(join(workflows, file), destination);
  }
}
writeJson(statePath, { displayName: config.displayName, command: config.command, homeDirectory: config.homeDirectory, packageName: config.packageName });
prepareMain();
console.log('Branding applied. Changed source files: ' + pending.size);
