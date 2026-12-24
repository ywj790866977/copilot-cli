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
| npm 主包 | @your-company/copilot-cli |
| 命令 | copilot |
| npm 派生版本 | 0.180.0-fork.1 |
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

先编辑 `fork/config.json`，将 `packageName` 改为你有发布权限的真实 npm 作用域。当前 `@your-company` 是预留示例。需要发布到 GitHub 仓库时，再设置自己的 `repositoryUrl`。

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

最方便的方式是在自己的 GitHub 仓库手动运行 `Copilot native packages` 工作流。它配置了 Linux、macOS、Windows 的 x64 和 ARM64 六个目标，沿用上游 Cargo 构建动作，并通过上游规范化打包脚本一起打包代码执行辅助程序、ripgrep 和平台沙箱资源。

工作流先构建、运行版本与帮助检查，然后生成每个平台的 npm tarball，最后汇总主包与六个平台包。下载工作流产物后可本地检查。首次运行需要核实 GitHub 账户的 runner 可用性、构建时长、磁盘空间和所有目标结果。

默认只生成构建产物。确实要发布 npm 时，手动运行工作流并勾选 `publish`，同时为 `npm` GitHub Environment 配置 `NPM_TOKEN`。可为该 Environment 设置人工审核。账号必须有主包和六个平台包的发布权限。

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
npm install -g @your-company/copilot-cli@latest
copilot --version
copilot --help
copilot
```

如果修改了 npm 作用域，应同步使用修改后的安装命令。

`copilot` 与 GitHub Copilot CLI 的命令名相同。两者同时全局安装可能发生 npm 可执行文件冲突或 PATH 优先级问题。可使用 `npm exec --package=@your-company/copilot-cli@latest -- copilot` 明确指定包，或分别配置安装前缀。项目命名与潜在品牌混淆仍应由发布方审核。

不会自动迁移 `~/.codex` 中的令牌、会话或配置。使用 `COPILOT_HOME` 或 `CODEX_HOME` 显式指定目录时，该目录需预先存在。保留上游认证和模型连接方式，不包含新的服务授权、模型订阅或密钥。

## 跟进上游更新

先检查最新稳定版。脚本会同时核对 GitHub 最新稳定发布与 npm 的 `latest`，并记录其真实 commit。发布信息不一致时停止升级，以免使用尚未发布完整的平台版本。

```bash
npm --prefix fork run check
```

需要升级时，在自己的派生分支提交或暂存已有本地工作，然后执行以下命令。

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

本地源码交付不等同于已通过所有平台的原生编译。应以自己的工作流运行记录为准。TUI 品牌相关测试和快照已随标题更新，完整上游测试与平台交互测试仍应在升级审核时执行。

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
| fork/tools/publish-npm.mjs | 校验并按顺序发布七个包 |
| fork/npm | 可打包的 npm 主包源码 |
| .github/workflows/copilot-native.yml | 六平台构建和可选 npm 发布 |
| .github/workflows/copilot-ci.yml | 维护脚本和 npm 内容检查 |
| .github/workflows/copilot-upstream.yml | 每周检查上游版本 |
