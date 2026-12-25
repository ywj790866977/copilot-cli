# Copilot CLI 交付验证记录

## 本次源码提交

本次合并提交品牌清理、独立更新渠道和此前的 Windows 打包维护改动。下面的 Windows 交付记录属于较早的打包验证，现有 npm tarball、便携包和源码压缩包没有随本次品牌清理重新生成，不能代表本次提交的完整源码状态。

提交前重新执行并通过以下检查。

- 28 项 Node.js 维护测试全部通过，包含本地 npm 离线安装验证。
- 品牌脚本再次执行为零文件变更。
- 品牌审计没有未解决问题。
- git diff --check 通过。

此前针对本次品牌清理源码的验证还包括以下结果，本次提交阶段没有重复进行这些耗时构建。

- 144 项品牌相关 Rust 回归逐项独立执行通过。
- 123 个 TUI 文件快照按真实渲染结果校准，ui_tree 合同快照保持不变。
- 135 个修改过的 Rust 文件通过 rustfmt 检查。
- 四个生效的 GitHub Actions 工作流通过 actionlint 检查，未启用 shellcheck。
- 最终源码的 Windows x64 原生 CLI 编译通过，16 项真实命令检查通过。

完整 TUI 批量执行记录为 6,893 项通过、13 项失败、3 项忽略，另有 139 项 ui_tree 测试未执行。失败项中 8 项独立进程重跑通过，1 项 Markdown 快照修复后独立重跑通过，3 项使用较短临时目录后重跑通过。

仍有 1 项在 release 测试配置中失败，为 `bottom_pane::chat_composer::reconnect::tests::unavailable_thread_dispatches_recovery_and_local_commands`。测试要求 `/rollout` 可分发，源码中该命令仅在 `debug_assertions` 下可见。没有修改该实现或放宽断言。完整测试套件尚未全部通过。

未执行真实账号登录、模型 API 调用或纯上游完整对照。本次操作只创建本地源码提交，不推送远程，不发布 npm 包，也不触发远程构建。npm 作用域的发布权限尚未验证。

源码继续保留内部 crate、协议、模型 ID、真实服务名称及兼容环境变量。`copilot app` 仍打开上游 Codex Desktop。品牌范围见 [BRANDING.md](BRANDING.md)。

## 较早的 Windows 打包验证

以下保留 2026 年 12 月 24 日的交付记录，其中测试数量、产物路径和未提交状态描述对应当时的打包批次。最新源码的验证范围及限制以上一节为准。

验证日期为 2026 年 12 月 24 日。本次已完成 Windows x64 原生编译、完整 npm 单包打包和真实离线安装验证。npm 包名已按用户要求设为 `@ywj790866977/copilot-cli`，安装后的命令仍为 `copilot`。

下列交付路径相对本次工作区的 outputs 目录。

## 交付文件

- `windows-x64/ywj790866977-copilot-cli-0.180.0-fork.1.tgz` 为完整 Windows x64 npm 安装包，包含全部必需原生程序。
- 根目录同名 tgz 已替换为相同的完整 Windows 包，先前的启动器包已被替换。
- `windows-x64/README.md` 提供安装、启动和升级说明。
- `windows-x64/validation.json` 为真实安装和启动验证记录。
- `windows-x64/build-details.json` 为编译参数、源码一致性和原生文件检查记录。
- `windows-x64/SHA256SUMS.txt` 为安装包校验和。
- `copilot-cli/` 为最新源码仓库。
- `copilot-cli-source.zip` 已更新为包含最新改动和 Git 元数据的源码快照。
- `copilot-cli-fork.patch` 为相对官方 rust-v0.180.0 的完整修改补丁，已通过 git apply --check。

- `windows-x64/copilot-cli-0.180.0-fork.1-windows-x64-portable.zip` 为无需 Node.js 的便携目录压缩包。
- `windows-x64/PUBLISH-NPM.zh-CN.md` 为针对真实作用域的发布说明。

## 固定基线

- 官方稳定版为 0.180.0，标签为 rust-v0.180.0。
- 上游提交为 cc8ab2ea5654c15673ca3095fee461c88429a0c3。
- 官方发布时间为 2026-12-23T01:47:07Z。
- 2026 年 12 月 24 日重新查询官方 GitHub 与 npm latest，结果一致且无新版本。
- 派生 npm 版本为 0.180.0-fork.1，命令版本输出为 copilot 0.180.0。

## 已执行并通过

- Windows x64 Release 编译完成，包含 codex、codex-code-mode-host、codex-exec-server、codex-command-runner 和 codex-windows-sandbox-setup 五个原生程序。
- 已包含通过上游清单校验和验证的 ripgrep 16.0.0。
- 真实 npm tarball 在隔离前缀中使用 offline 和 ignore-scripts 完成全局安装。
- CMD 与 PowerShell 入口、含空格路径、版本、主帮助、exec 帮助、PowerShell 补全和无效参数退出码测试通过。
- 显式 update 命令只显示派生包更新说明，不进入官方发行版自动安装流程。
- 在隔离配置目录中启动交互界面，出现登录方式选择页，使用 Ctrl+C 正常退出。
- 20 项 Node.js 维护测试通过。
- 4 项 Rust 配置目录单元测试通过。
- 182 个 Rust 工作区包格式检查通过。
- 4 个工作流通过 actionlint 1.7.12 检查，外部 shellcheck 与 pyflakes 集成未运行。
- 改名脚本重复执行无源码变化，维护脚本语法检查及 git diff --check 通过。
- 6882 个 Rust 和 TOML 文件与隔离构建副本逐文件一致。
- 1350 个外部 Cargo 锁定依赖完整保持一致。
- 六个随包 exe 的 DLL 依赖已检查，无动态 Visual C++ redistributable 依赖。
- 最新完整修改补丁可应用于固定官方基线，源码压缩包 CRC 检查通过。

- 更换 npm 作用域后已重新编译主程序，显式更新提示使用 @ywj790866977/copilot-cli@latest。
- npm publish --dry-run 已检查待发布包，不执行上传。

## 构建选择

本机使用隔离安装的 Rust 1.99.1、MSVC 14.44 和 Windows SDK 10.0.26100。构建工具位于工作目录中，没有将这些工具加入系统全局 PATH。下载过程使用用户提供的本地 7897 代理，未修改系统代理设置。

本次本地 Release 参数为 opt-level 2、LTO off、codegen units 16、debug 0。尚未进行性能基准测试。GitHub 工作流仍使用上游 Release 构建配置。

V8 源码固定为 90a65f887a0c0f048f3784afbcb320b373c8a2e0，使用其对应的上游预编译库与绑定，下载后均验证固定 SHA256。隔离构建通过 Cargo directory source 使用同一提交的原始 V8 源码，以避免无关 Chromium 子模块下载。

官方 Cargo.lock 的工作区本地包版本为 0.0.0，而清单版本为 0.180.0。只在隔离构建副本中刷新这些本地版本，然后使用 locked 构建，交付源码 Cargo.lock 保持原样。全部外部依赖条目未改变。

## 尚未验证或发布

- 未执行账号登录、模型请求、完整上游 Rust 测试或 TUI 快照套件。
- 未执行 Windows ARM64、Linux 或 macOS 的原生构建验证。
- 当前原生程序没有 Authenticode 签名。
- GitHub 工作流已经实现并静态检查，本次未触发远端运行。
- npm 包名已配置为 @ywj790866977/copilot-cli，没有公开发布本次 npm 包。
- 本次新增源码修改保留在本地工作区，没有提交、推送或创建远端发布。

## 命名与维护

默认配置目录为 ~/.copilot-cli，支持 COPILOT_HOME，并保留 CODEX_HOME 显式兼容项。不会自动迁移原有凭据。

内部 crate、内部 exe 文件名、协议、模型及部分原有文案继续沿用上游名称。登录页保留 Codex 和 OpenAI 来源信息。保留 Apache-2.0 许可证、NOTICE 和来源说明。

自动更新提示与检查已关闭，显式 update 命令改为派生包更新说明。上游合并工具和 Windows 单包工作流均已提供，后续升级应先提交本地修改，再检查、合并、构建、验证和发布。

copilot 命令可能与 GitHub Copilot CLI 冲突。安装前应确认同名工具的使用安排。公司使用许可仍需按组织要求确认，改名不会改变上游服务、数据流向或认证要求。
