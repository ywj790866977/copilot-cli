# 自动同步、构建和 npm 发布配置

本项目采用每天检查官方稳定版、自动创建更新 PR、自动构建 Windows、维护者确认后发布的流程。自动同步不会直接合并到 main，也不会自动发布 npm。

## 仓库中的配置

| 文件 | 功能 |
| --- | --- |
| `.github/workflows/copilot-upstream.yml` | 每天北京时间 12:17 检查官方稳定版，可创建同步分支和 PR，并触发验证构建 |
| `.github/workflows/copilot-ci.yml` | Linux、Windows、Intel macOS 上的维护脚本测试 |
| `.github/workflows/copilot-windows.yml` | main 的相关代码变更后自动构建 Windows x64，也支持手动构建和确认发布 |
| `.github/workflows/copilot-native.yml` | 手动构建六个平台，支持确认发布七个 npm 包 |

GitHub 的定时任务可能延迟。配置须先提交并推送到默认分支 main。只修改本地文件不会启用远端自动化。

维护脚本测试使用 Intel macOS runner，避免本次验证中 ARM runner 多次容量不足的问题。六平台原生发行构建仍保留 macOS ARM 目标。只修改 fork 目录下的 Markdown 文档不会触发 Windows 完整编译。

## 1. 允许自动创建 PR

在 GitHub 仓库的 Settings → Actions → General → Workflow permissions 中，启用 **Allow GitHub Actions to create and approve pull requests**，然后保存。

保留默认只读权限即可。同步任务在自己的 job 中申请 contents、pull-requests 和 actions 的写入权限，构建任务保持只读。上述 GitHub 开关同时包含创建和批准能力，本项目只使用创建 PR 的能力，不会自动批准或合并 PR。

如果组织策略禁止修改这个选项，需要仓库或组织管理员处理。

## 2. 启用每天自动同步

在 Settings → Secrets and variables → Actions → Variables 中创建 Repository variable。

| 字段 | 值 |
| --- | --- |
| Name | `COPILOT_AUTO_SYNC` |
| Value | `true` |

未配置该变量时，定时任务只检查更新。手动执行 Actions → Copilot sync upstream → Run workflow 并勾选 sync，也可以运行一次完整同步，不依赖这个变量。

发现新版本时，工作流会执行以下操作。

1. 核对官方 GitHub 稳定版与 npm latest 是否一致，并解析真实提交。
2. 创建 `upstream/codex-版本号` 分支，合并官方代码，重新应用改名规则并运行维护测试。
3. 创建以 main 为目标的更新 PR。
4. 显式触发 Windows 原生构建和三平台维护测试，发布选项始终关闭。

已有的同步分支会被保留，不会强制覆盖。已有同一提交的手动验证构建也不会重复触发。失败的验证构建需要在对应运行页面选择 Re-run jobs，或者手动运行构建工作流并选择该同步分支。

合并冲突、改名锚点不匹配或测试失败会使任务停止，日志保留在 Actions 页面。官方结构变化可能需要维护代码。不能保证每个官方版本都能无人干预合并。

同步任务使用仓库自动提供的 GITHUB_TOKEN，无需新增个人 GitHub Token。它显式 dispatch 验证工作流，避免依赖机器人推送事件继续触发构建。机器人 PR 页面如果出现其他检查的 Approve workflows to run 提示，可以批准这些检查后查看结果。

## 3. 创建 npm 发布环境

在 Settings → Environments 中创建名为 `npm` 的环境。环境名称需与工作流和 npm 设置一致。

如果账户支持且你希望每次发布前再确认，可以添加 Required reviewers。也可以只使用手动运行工作流时的 publish 选项确认发布。

## 4. 设置 npm Trusted Publisher

使用有发布权限的 npm 账号打开 `@ywj790866977/copilot-cli` 包的 Settings，在 Trusted Publisher 区域选择 GitHub Actions，填写以下值。

| 字段 | 值 |
| --- | --- |
| Organization or user | `ywj790866977` |
| Repository | `copilot-cli` |
| Workflow filename | `copilot-windows.yml` |
| Environment name | `npm` |
| Allowed actions | 启用 `Allow npm publish` |

Workflow filename 只填写文件名，包含 `.yml`，无需填写 `.github/workflows/`。各字段区分大小写。保存后无需提供 npm 密码、验证码或长期 npm Token 给工作流。

也可以使用已登录的 npm CLI 创建绑定。以下命令使用 npm 12.2.3，不会修改全局 npm 版本，npm 可能要求在浏览器完成一次双重验证。

```powershell
npm exec --yes --package=npm@12.2.3 -- npm trust github @ywj790866977/copilot-cli --repository=ywj790866977/copilot-cli --file=copilot-windows.yml --environment=npm --allow-publish --yes
```

如果该包已有 Trusted Publisher，先检查现有绑定，不要直接删除或替换仍在使用的配置。

发布 job 已配置 `id-token: write`，使用 GitHub 托管 runner、Node.js 24 和 npm 11.21.0。包的 repository 元数据指向本派生仓库。原有 `NPM_TOKEN` 环境变量仍作为兼容方式保留，Trusted Publisher 配置正确时无需创建这个 secret。

如果使用 `copilot-native.yml` 发布六平台格式，还需要为主包及六个平台包分别绑定该工作流，并启用 **Allow npm dist-tag operations**，供中断后的幂等重试更新 latest。主包可另外添加这个工作流的 Trusted Publisher。新包需要先完成首次发布，才能在该包的设置页面绑定 Trusted Publisher。

Windows 单包与六平台格式使用同一个主包名称。同一个版本只能选择一种格式发布，不能同时运行两个发布工作流来发布同版本的主包。

## 5. 第一次验证

1. 在 Actions → Copilot sync upstream 中手动执行一次，不勾选 sync，确认能够检查官方版本。
2. 在 Actions → Copilot Windows npm package 中选择 main，不勾选 publish，确认完整编译和安装测试成功。
3. 下载 `copilot-windows-x64-npm` 构建产物，查看 validation.json 并试用包。

这两次验证不会发布 npm。没有官方更新时，同步任务正常结束，也不会产生 PR。

## 6. 正式发布

检查更新 PR 对应的 Actions 结果。确认 Windows 构建成功后合并 PR，main 的相关代码变更会自动启动一次 Windows 构建，供检查最终合并结果。

发布时进入 Actions → Copilot Windows npm package → Run workflow，选择 main 并勾选 publish。工作流会重新构建、执行安装检查，然后进入 npm 发布 job。若配置了环境审核，还需要在 GitHub 上批准该次发布。

同一上游版本的修复，需要先增加 `fork/config.json` 的 revision，执行下面的命令，再将改动提交并推送到 main。

```powershell
npm --prefix fork run brand
npm --prefix fork test
```

例如 `0.180.0-fork.2` 已发布，再次发布同一上游版本的修复应使用更大的 revision。npm 已发布的同版本内容无法覆盖。切换到新官方版本时，同步脚本会将 revision 重置为 1。

用户升级命令保持不变。

```powershell
npm install --global @ywj790866977/copilot-cli@latest
```

本配置将构建包保存为 Actions artifacts，目前不会自动创建 GitHub Release。完整原生构建、npm OIDC 发布和实际 daemon 升级还需分别验证，维护脚本测试通过不能替代这些验证。

## 官方参考

- [GitHub 工作流触发规则](https://docs.github.com/en/actions/how-tos/writing-workflows/choosing-when-your-workflow-runs/triggering-a-workflow)
- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
