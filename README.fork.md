# Copilot CLI 派生发行版

基于 OpenAI Codex CLI 的独立派生项目，保留 Apache-2.0 许可证和上游归属信息。与 OpenAI、GitHub 均无官方隶属或背书关系。

> 此发行版沿用上游的模型、认证、联网和数据处理机制。改名不会改变代码可能发送给外部服务的事实，也不会自动满足公司的工具审批与数据要求。

## 当前基线

| 项目 | 当前设置 |
| --- | --- |
| 上游稳定版 | 0.180.0 |
| 上游标签 | rust-v0.180.0 |
| 上游提交 | cc8ab2ea5654c15673ca3095fee461c88429a0c3 |
| 上游发布时间 | 2026-12-23 |
| 核实日期 | 2026-12-24 |
| npm 主包 | @ywj790866977/copilot-cli |
| 命令 | copilot |
| npm 派生版本 | 0.180.0-fork.2 |
| 默认配置目录 | ~/.copilot-cli |

后续基线以 `fork/upstream.json` 为准。派生包的版本规则为 `上游版本-fork.修订号`，同一上游版本的修改通过增加 `fork/config.json` 的 `revision` 发布。这里的 npm 预发布格式用于区分独立发行版，上游基线使用稳定版。

## 已包含的改造

- npm 主包和六个平台包使用公司作用域。
- npm 安装后提供 `copilot` 命令。
- 修改根命令帮助、版本命令名称、TUI 会话标题和非交互输出标题。
- 默认使用 `~/.copilot-cli`。优先读取 `COPILOT_HOME`，并兼容已有 `CODEX_HOME` 显式设置。
- 保留 Rust crate、内部可执行文件、模型名、协议字段和大部分内部 `CODEX_*` 标识，以降低升级冲突并保持上游辅助程序分发兼容。
- 关闭 TUI 的上游版本弹窗与启动检查，避免该入口安装回官方发行包。升级派生版本使用 npm。
- 保留原始 LICENSE、NOTICE 和上游 README，并附加派生修改说明。
- 上游的 GitHub 工作流原样保存在 `.github/upstream-workflows/`，派生版启用 `copilot-*` 工作流。

部分服务说明、登录文案、内部日志、文档和子命令示例仍保留 Codex 名称。这些标识涉及上游功能或服务归属，未做全仓库无差别替换。

## 首次配置

本项目的维护脚本需要 Node.js 22 或更新版本。原生构建依赖 `codex-rs/rust-toolchain.toml` 指定的 Rust 工具链，并需要相应平台的 C/C++ 构建工具。

当前 npm 包名见上表，已配置为本次交付使用的真实作用域。需要更换包名时，编辑 `fork/config.json` 中的 `packageName` 并重新运行改名、构建和打包。`repositoryUrl` 已配置为派生仓库地址。公开发布需要对应 npm 作用域的权限。

配置完成后，在仓库根目录执行以下命令。

```bash
npm --prefix fork run brand
npm --prefix fork test
npm --prefix fork run prepare
node fork/tools/pack-npm.mjs
```

最后一条只生成 npm 主包，不包含原生运行时。主包依赖本发行版的六个平台包，其中 npm 会为当前系统选装对应平台。需要先构建并发布平台包，才能通过公开 registry 正常安装。

原始仓库已配置为 `upstream` 远端。把当前改造提交到自己的 Git 仓库，并将自己的仓库配置为 `origin`。Windows 用户建议保留本仓库已设置的 `core.longpaths=true`。

## 原生构建与发布

自动同步、Windows 自动构建和 npm Trusted Publisher 的配置步骤见 [自动化配置指南](fork/AUTOMATION.zh-CN.md)。同步默认先生成检查报告，启用 `COPILOT_AUTO_SYNC=true` 后会每天创建更新 PR 并触发构建，发布仍需手动确认。

最方便的方式是在自己的 GitHub 仓库手动运行 `Copilot native packages` 工作流。它配置了 Linux、macOS、Windows 的 x64 和 ARM64 六个目标，沿用上游 Cargo 构建动作，并通过上游规范化打包脚本一起打包代码执行辅助程序、ripgrep 和平台沙箱资源。

工作流先构建、运行版本与帮助检查，然后生成每个平台的 npm tarball，最后汇总主包与六个平台包。下载工作流产物后可本地检查。首次运行需要核实 GitHub 账户的 runner 可用性、构建时长、磁盘空间和所有目标结果。

默认只生成构建产物。确实要发布 npm 时，手动选择 main 并勾选 `publish`。推荐按自动化配置指南为包绑定 npm Trusted Publisher，也兼容 `npm` GitHub Environment 中的 `NPM_TOKEN`。可为该 Environment 设置人工审核。账号必须有主包和六个平台包的发布权限。

发布脚本会校验七个包的名称和版本，先发布平台包，最后发布主包，并显式设置 `latest` dist-tag。已经存在的同版本包会校验 registry 中的完整性值，内容一致时跳过，便于中断后重试。发布后的 npm 版本不能覆盖，修复时应递增修订号。

本地已有原生构建环境时，也可以在符合目标系统和 CPU 架构的机器上执行以下流程。先通过上游构建步骤生成二进制，然后使用本项目脚本组装。

```bash
node fork/tools/build-runtime.mjs --target x86_64-pc-windows-msvc --bin-dir /absolute/path/to/release
node fork/tools/prepare-npm.mjs --target x86_64-pc-windows-msvc --runtime-dir dist/copilot-runtime/x86_64-pc-windows-msvc
node fork/tools/pack-npm.mjs --directory dist/copilot-npm/platform-win32-x64
```

这些命令本身不安装 Rust，也不编译缺失的主程序。详细依赖与编译步骤见保留的上游构建动作 `.github/actions/build-cargo-package-binaries/action.yml`。构建和辅助资源下载会访问上游基础设施。

## 安装与使用

以下命令在主包和对应平台包已经发布后可用。

```bash
npm install -g @ywj790866977/copilot-cli@latest
copilot --version
copilot --help
copilot
```

如果修改了 npm 作用域，应同步使用修改后的安装命令。

`copilot` 与 GitHub Copilot CLI 的命令名相同。两者同时全局安装可能发生 npm 可执行文件冲突或 PATH 优先级问题。可使用 `npm exec --package=@ywj790866977/copilot-cli@latest -- copilot` 明确指定包，或分别配置安装前缀。项目命名与潜在品牌混淆仍应由发布方审核。

不会自动迁移 `~/.codex` 中的令牌、会话或配置。使用 `COPILOT_HOME` 或 `CODEX_HOME` 显式指定目录时，该目录需预先存在。保留上游认证和模型连接方式，不包含新的服务授权、模型订阅或密钥。

## Windows 单包安装

Windows x64 可以使用内置原生运行程序的单个 npm tarball。安装目标机器需要 Node.js 22 或更新版本，无需安装 Rust、Visual Studio 或 Python。

在安装包所在目录执行以下命令。

```powershell
npm install -g --offline --no-audit --no-fund .\ywj790866977-copilot-cli-0.180.0-fork.1.tgz
copilot --version
copilot --help
copilot
```

这里的文件名以当前配置和上游基线为例，后续以实际产物名称为准。copilot update 会显示派生包的更新说明，不执行上游官方发行版的自动安装。公开 npm 发布前，可用同样的本地 tarball 安装命令升级。Windows 单包包含主程序、代码执行辅助程序、Windows 沙箱辅助程序和 ripgrep。安装过程不需要下载平台依赖，也不执行安装脚本。首次模型使用仍需要完成认证，运行期间的模型调用仍需要访问相应服务。

Windows 专用构建可运行 `Copilot Windows npm package` 工作流，默认只构建并上传 `copilot-windows-x64-npm` 产物，main 的相关代码变更也会自动触发构建。发布到公开 npm 前，创建名为 `npm` 的 GitHub Environment，并绑定 npm Trusted Publisher 或配置 `NPM_TOKEN`，再在 main 上手动勾选 publish。该单包只支持 Windows x64。它与六平台发行主包使用相同包名，应选择一种格式发布，同一个 npm 版本无法同时发布两种内容，切换时增加 revision。

本地已有完整原生运行目录时可以重新打包并验证。

```powershell
node fork/tools/pack-windows.mjs --runtime-dir dist/copilot-runtime/x86_64-pc-windows-msvc --destination dist/windows-standalone
node fork/tools/smoke-windows.mjs --tarball dist/windows-standalone/ywj790866977-copilot-cli-0.180.0-fork.1.tgz --report dist/windows-standalone/validation.json
```

## 跟进上游更新

先检查最新稳定版。脚本会同时核对 GitHub 最新稳定发布与 npm 的 `latest`，并记录其真实 commit。发布信息不一致时停止升级，以免使用尚未发布完整的平台版本。

```bash
npm --prefix fork run check
```

需要升级时，在自己的派生分支提交已有工作，或用 `git stash` 保存工作区改动，然后执行以下命令。

```bash
npm --prefix fork run sync
```

升级脚本要求工作区干净。它抓取已核实的上游标签，通过标准 Git merge 保留派生提交，再应用带锚点检查的改名规则、归档新增的上游工作流、刷新 npm 清单并运行维护脚本测试。源代码结构变化或合并冲突时会明确报错。

若发生合并冲突，处理并 `git add` 后继续。

```bash
node fork/tools/update-upstream.mjs --continue
```

若上游重构导致品牌锚点报错，应先更新 `fork/tools/apply-branding.mjs` 的相应规则，再继续。可使用 `git merge --abort` 放弃尚未提交的合并，必要时按 Git 提示处理合并后产生的本地修改。

升级成功后，审查 `git diff` 和 `git diff --cached`，运行完整的原生构建与必要的上游测试，然后提交并发布新版本。脚本默认不提交、不推送、不发布。自动化环境可显式添加 `--commit`，在测试成功后完成本地合并提交。

`Copilot check upstream` 工作流每周检查一次，也支持手动运行。它输出检查报告，不会自动合并源码或发布 npm。需要允许 GitHub Actions 运行定时工作流，且文件应在仓库默认分支。

## 验证范围

维护脚本测试覆盖改名规则、重复执行、平台映射、配置隔离、更新入口、许可证打包、运行时清单以及 npm 包内容。原生工作流还包含 Rust 格式检查、配置目录单元测试和实际打包安装后的版本与帮助测试。

Windows 单包的实际安装验证结果见该次产物附带的 validation.json。其他平台的原生编译应以相应工作流运行记录为准。TUI 品牌相关测试和快照已随标题更新，完整上游测试与平台交互测试仍应在升级审核时执行。

## 主要文件

| 路径 | 用途 |
| --- | --- |
| fork/config.json | 公司包名、命令名、配置目录、修订号 |
| fork/upstream.json | 固定上游版本、标签和提交 |
| fork/tools/apply-branding.mjs | 重复应用品牌改造并检查上游结构 |
| fork/tools/update-upstream.mjs | 检查、合并和恢复上游升级 |
| fork/tools/build-runtime.mjs | 规范化组装原生运行时 |
| fork/tools/prepare-npm.mjs | 生成主包和平台包 |
| fork/tools/pack-npm.mjs | 生成本地 npm tarball |
| fork/tools/pack-windows.mjs | 生成内置 Windows 原生程序的单个 npm 安装包 |
| fork/tools/smoke-windows.mjs | 离线安装单包并验证 Windows 命令及运行时 |
| fork/tools/check-rust-format.mjs | 分批检查工作区 Rust 格式，兼容 Windows 命令行长度限制 |
| fork/tools/publish-npm.mjs | 校验并按顺序发布七个包 |
| fork/npm | 可打包的 npm 主包源码 |
| .github/workflows/copilot-native.yml | 六平台构建和可选 npm 发布 |
| .github/workflows/copilot-windows.yml | Windows x64 单包构建、安装验证和可选 npm 发布 |
| .github/workflows/copilot-ci.yml | 维护脚本和 npm 内容检查 |
| .github/workflows/copilot-upstream.yml | 每周检查上游版本 |

## 品牌维护范围

首页和安装说明已经独立维护，上游原始 README 保存于 `fork/upstream/README.md`。顶层命令帮助、主要交互提示和更新入口由 `presentation.mjs` 与 `update-channels.mjs` 持续应用。品牌边界与保留名称说明见 `fork/BRANDING.md`。

```sh
npm --prefix fork run audit
```

更新指令显示本发行版的升级方式，后台上游更新与 doctor 的上游 CLI 版本探测已关闭。守护进程可通过 `copilot app-server daemon update --from-cli` 从当前安装更新。`copilot app` 仍然启动上游 Codex Desktop。


### 当前 Windows 发行内容

Windows npm 包保留 `copilot exec-server` 命令。沿用上游 npm 打包策略，npm 包省略独立的 `codex-exec-server.exe` 及其 `execServer` 清单字段，规范运行时和便携版继续保留独立文件。

此发行版尚未捆绑官方 Windows 包附带的语音宿主、音频 DLL 及相关许可证，语音功能未验证。当前支持范围以安装验证报告为准。主程序和辅助 EXE 尚未进行 Authenticode 签名，Windows 可能显示安全提示。

Windows 单包构建使用 release 配置、opt-level z、ThinLTO、4 个 codegen units、关闭调试信息并去除符号。此设置优先减小发行体积，尚未进行性能基准测试。
