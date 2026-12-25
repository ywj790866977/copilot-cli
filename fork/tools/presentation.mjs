import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, run } from './common.mjs';
import { rustNotice } from './branding.mjs';

// Only reviewed product-facing phrases belong here. Model names, service names,
// auth identifiers, environment variables and Rust symbols remain unchanged.
export const UI_PHRASES = [
  "Codex CLI v",
  "your Codex CLI",
  "Run the Codex CLI to manage the daemon from this menu.",
  "reopen Codex.",
  "Restart Codex",
  "restart Codex",
  "Exit Codex",
  "exit Codex",
  "Stay in Codex",
  "stay in Codex",
  "Codex could not refresh the effective config",
  "Codex hasn't verified it manages this server.",
  "Codex can now safely edit files and execute commands in your computer",
  "its Codex home directory",
  "the Codex server to save a feedback ZIP",
  "before starting Codex.",
  "The local Codex service cannot check background terminals.",
  "run Codex there.",
  "Reopen Codex to reconnect the cloud backend.",
  "Codex could not verify that it manages the local background server.",
  "# Codex conversation",
  "the local Codex binary",
  "The local Codex binary",
  "Codex cannot display this form from",
  "tell Codex what to do differently",
  "after restarting the Codex server.",
  " - create an AGENTS.md file with instructions for Codex",
  " - choose what Codex is allowed to do",
  " Codex network access to ",
  "Codex may add files to your current project folder.",
  "Add Codex files alongside your existing project files",
  "Codex will keep trying on future messages.",
  "Codex could not request IDE context.",
  "Codex could not read IDE context.",
  "Codex timed out waiting for IDE context.",
  "The IDE connection changed while Codex was requesting context.",
  "Codex lost the IDE connection while requesting context.",
  "Codex received an unexpected IDE context response.",
  "quit Codex.",
  "Codex can only inspect keys your terminal sends.",
  "your terminal is not sending that key to Codex.",
  "see what Codex receives.",
  "See the key Codex detects",
  "started this login in Codex.",
  "Using Codex with AWS GovCloud",
  "You are using Codex with AWS GovCloud.",
  "Update daemon and exit Codex?",
  'Ask Codex to do anything',
  'Ask Codex',
  'Choose how you want to use Codex.',
  'Codex can make mistakes',
  'Codex will use usage-based billing with your API key.',
  'Enter an absolute file path on the host running Codex,',
  'Codex will reconnect automatically.',
  "Codex's background server is shutting down",
  'Sign in again and reopen Codex.',
  'Reopen Codex to continue.',
  'Codex notification test',
  'Update Codex, then try opening the shared plugin again',
  'Enable plugin sharing for this Codex session to load shared plugins',
  'Cannot locate the launching Codex CLI',
  'Relaunch Codex to reconnect.',
  'Updating Codex via',
  'Please restart Codex.',
  'Install a release build of Codex to use this command.',
  'Could not detect the Codex installation method.',
];
export const UI_REPLACEMENTS = [
  ['Updating the local background server...', 'Running background server maintenance...'],
  ['Update daemon and exit Codex?', 'Continue and exit the CLI?'],
  ['Update daemon and exit Copilot CLI?', 'Continue and exit the CLI?'],
  ['A background Codex service is running', 'A background service is running'],
  ['background Codex service', 'background service'],
  ['Install latest public stable', 'Show update instructions'],
  ['Install the latest public stable release. Restore production updates; keep your automatic-update setting.', 'Show independent distribution update instructions. No package will be downloaded automatically.'],
  ['Codex exits to update in this terminal. Relaunch it afterward.', 'The CLI exits to run this action in the terminal. Relaunch it afterward.'],
];
export function brandUiText(text, config, previous = config) {
  for (const [before, after] of UI_REPLACEMENTS) text = text.replaceAll(before, after);
  for (const phrase of UI_PHRASES) {
    const replacement = phrase.replaceAll('Codex CLI', config.displayName).replaceAll('Codex', config.displayName);
    text = text.replaceAll(phrase, replacement);
    if (previous.displayName !== config.displayName) {
      text = text.replaceAll(phrase.replaceAll('Codex CLI', previous.displayName).replaceAll('Codex', previous.displayName), replacement);
    }
  }
  // Backticked shell examples can be changed without changing binary paths or URLs.
  text = text.replace(/`codex(?=[ `])/g, '`' + config.command);
  if (previous.command !== config.command) text = text.replaceAll('`' + previous.command + ' ', '`' + config.command + ' ');
  return text;
}
export function walkFiles(directory, suffixes = ['.rs']) {
  if (!existsSync(join(ROOT, directory))) return [];
  return readdirSync(join(ROOT, directory), { withFileTypes: true }).flatMap(entry => {
    const file = directory + '/' + entry.name;
    return entry.isDirectory() ? walkFiles(file, suffixes) : suffixes.some(suffix => file.endsWith(suffix)) ? [file] : [];
  });
}
export function rootReadme(config, upstream, version) {
  return `<!-- Generated by fork/tools/apply-branding.mjs. -->
# ${config.displayName}

基于 [OpenAI Codex CLI](https://github.com/openai/codex) 的独立派生发行版，命令名为 \`${config.command}\`。本项目与 OpenAI、GitHub 无隶属关系。

## 安装和启动

npm 包发布后，使用以下命令安装。

\`\`\`sh
npm install -g ${config.packageName}@latest
${config.command} --version
${config.command} --help
${config.command}
\`\`\`

本仓库配置的包名为 \`${config.packageName}\`。源码配置不表示该包已在 npm 发布，也不表示已验证该作用域的发布权限。

已经拿到构建完成的 npm 安装包时，可从本地安装。

\`\`\`sh
npm install -g ./PATH-TO-PACKAGE.tgz
${config.command}
\`\`\`

Windows x64 单包包含运行所需的原生程序。六平台发行使用主包与对应平台包，离线安装时需同时提供两个 tarball。构建和安装细节见 [派生版维护指南](README.fork.md)。

## 配置与升级

默认配置目录为 \`~/${config.homeDirectory}\`。\`COPILOT_HOME\` 可以覆盖该路径，\`CODEX_HOME\` 保留兼容能力。独立配置不自动迁移原有登录状态。

\`\`\`sh
${config.command} login
${config.command} exec "explain this repository"
${config.command} update
\`\`\`

\`${config.command} update\` 显示本发行版的升级说明。内置的上游更新提示已关闭。npm 包发布后，用 \`npm install -g ${config.packageName}@latest\` 升级。

## 维护源码

当前基线为上游 \`${upstream.tag}\`，派生包版本为 \`${version}\`。版本固定信息见 [fork/upstream.json](fork/upstream.json)。

\`\`\`sh
npm --prefix fork test
npm --prefix fork run brand
npm --prefix fork run check
npm --prefix fork run sync
\`\`\`

\`check\` 核对上游稳定版。\`sync\` 在干净的 Git 工作区合并已核实的上游标签，再执行改名与维护测试。发生合并冲突或结构变动时，需要审核处理。原生构建和发布见维护指南。

## 名称与来源

用户入口使用本发行版名称。Rust crate、内部程序、协议字段、\`CODEX_*\` 环境变量、真实服务地址和模型名称仍可能保留上游名称。详细边界见 [品牌维护说明](fork/BRANDING.md)。

更名不会改变所连接的服务、数据处理路径或组织审批要求。使用前应核对实际配置与公司要求。

[上游原始说明](fork/upstream/README.md) 为来源参考，其中的安装命令属于上游。许可证见 [LICENSE](LICENSE)，归属说明见 [NOTICE](NOTICE)。
`;
}
export function applyPresentation({ config, previous, upstream, version, edit, pending }) {
  const generate = (file, content) => existsSync(join(ROOT, file)) ? edit(file, () => content) : pending.set(file, content);
  for (const root of ['codex-rs/cli/src', 'codex-rs/tui/src', 'codex-rs/exec/src', 'codex-rs/utils/cli/src']) {
    for (const file of walkFiles(root, ['.rs', '.snap'])) {
      // UI tree fixtures describe renderer contracts and are deliberately left intact.
      if (file.includes('/ui_tree/')) continue;
      edit(file, original => {
        let text = brandUiText(original, config, previous);
        if (file.endsWith('.rs')) {
          text = text.replace(/((?:override_usage|bin_name)\s*=\s*")((?:\\.|[^"\\])*)"/g, (all, prefix, usage) => {
            for (const command of ['codex', previous.command]) usage = usage.replace(new RegExp('\\b' + command + '(?= |$)', 'g'), config.command);
            return prefix + usage + '"';
          });
          text = text.replace(/^(\s*\/\/\/ )(.*)$/gm, (line, prefix, body) => {
            if (/https?:|ChatGPT|OpenAI|Desktop|API|model|Codex (?:Cloud|Web|App|extension)/i.test(body)) return line;
            return prefix + body.replace(/\bCodex CLI\b/g, config.displayName).replace(/\bCodex\b/g, config.displayName).replaceAll(previous.displayName, config.displayName).replaceAll(config.displayName + ' CLI version', config.displayName + ' version');
          });
        }
        if (file === 'codex-rs/tui/src/session_start.rs') {
          // Accept upstream and fork command guidance without changing server compatibility.
          text = text.replace(/if !message\.contains\(" is archived\. Run `[^`\n]+ unarchive "\)(?:\s*&& !message\.contains\(" is archived\. Run `[^`\n]+ unarchive "\))?\s*\{/g,
            'if !message.contains(" is archived. Run `' + config.command + ' unarchive ")\n        && !message.contains(" is archived. Run `codex unarchive ")\n    {');
        }
        if (file === 'codex-rs/tui/src/history_cell/tests.rs') {
          // This test renders a raw error from codex_login, whose service message remains unchanged.
          text = text.replace(/(fn error_event_gateway_device_login_snapshot\(\) \{[\s\S]*?)(\n\})/, (all, body, end) => body.replaceAll('`' + config.command, '`codex') + end);
        }
        if (file === 'codex-rs/tui/src/onboarding/bedrock_tests.rs') {
          // The product heading wraps at 24 columns, so match its complete first line.
          for (const heading of ['Using Codex with AWS', 'Using ' + config.displayName + ' with AWS']) {
            text = text.replaceAll('.contains("' + heading + '")', '.contains("Using ' + config.displayName + '")').replaceAll('.starts_with("' + heading + '")', '.starts_with("Using ' + config.displayName + '")');
          }
        }
        if (file === 'codex-rs/tui/src/app/tests/active_reconnect_tests.rs') {
          text = text.replace('older than your ' + config.displayName + '\n', 'older than your ' + config.displayName + ' v2.1.0.\n');
        }
        if (file === 'codex-rs/tui/src/markdown_render_tests.rs') {
          text = text.replace('Span::styled("codex", MarkdownStyles::default().code)', 'Span::styled(' + JSON.stringify(config.command) + ', MarkdownStyles::default().code)');
        }
        if (text !== original && file.endsWith('.rs')) return rustNotice(text);
        if (file.endsWith('.snap') && (text !== original || text.includes(config.displayName) || text.includes('Show update instructions')) && !text.includes('# Modified for the independent Copilot CLI distribution.')) {
          return text.replace(/^---\n/, '---\n# Modified for the independent Copilot CLI distribution.\n');
        }
        return text;
      });
    }
  }
  if (existsSync(join(ROOT, 'codex-rs/utils/cli/src/cloud_options.rs'))) edit('codex-rs/utils/cli/src/cloud_options.rs', text => text.replace('Open the session on ' + config.displayName + ' Cloud.', 'Open the session on Codex Cloud.'));
  edit('codex-rs/cli/src/main.rs', text => text.replace('/// Launch the Desktop app (opens the app installer if missing).', '/// Launch the upstream Codex Desktop app (opens its installer if missing).'));
  generate('README.md', rootReadme(config, upstream, version));
  generate('fork/upstream/README.md', run('git', ['show', upstream.commit + ':README.md'], { maxBuffer: 16 * 1024 * 1024 }) + '\n');
  edit('package.json', text => {
    const pkg = JSON.parse(text);
    pkg.name = config.packageName.split('/')[1] + '-workspace';
    return JSON.stringify(pkg, null, 2) + '\n';
  });
  for (const file of ['docs/install.md', 'docs/getting-started.md']) {
    generate(file, `# ${config.displayName}\n\n安装、启动与升级请参阅 [项目首页](../README.md) 和 [维护指南](../README.fork.md)。\n\n本项目保留上游内部构建名称，源码直接运行可能仍需 \`cargo run --bin codex\`。可分发安装包由本项目的构建工作流生成。\n`);
  }
  const owner = config.repositoryUrl?.match(/^https:\/\/github.com\/([^/]+)\//)?.[1];
  if (owner) generate('.github/CODEOWNERS', '# Independent distribution maintainers.\n* @' + owner + '\n');
  for (const file of walkFiles('.github/ISSUE_TEMPLATE', ['.yml', '.yaml'])) {
    edit(file, text => {
      // Keep upstream product reports distinct from this CLI distribution.
      text = text.replaceAll('@openai/codex', config.packageName).replaceAll('`codex ', '`' + config.command + ' ');
      text = text.replaceAll('Codex CLI', config.displayName).replaceAll('Codex doctor', config.displayName + ' doctor');
      return text;
    });
  }
}
