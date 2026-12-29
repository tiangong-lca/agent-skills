---
docType: guide
scope: repo
status: active
authoritative: false
owner: skills
language: zh-CN
whenToUse:
  - when installing TianGong LCA skills with Chinese-language guidance
  - when checking wrapper execution expectations
whenToUpdate:
  - when skill installation guidance changes
  - when the unified CLI wrapper contract changes
checkPaths:
  - .claude-plugin/marketplace.json
  - README.md
  - README.zh-CN.md
  - scripts/lib/cli-launcher.mjs
  - scripts/inspect-local-cli.mjs
  - scripts/validate-skills.mjs
  - "*/SKILL.md"
  - "*/scripts/**"
lastReviewedAt: 2026-12-29
lastReviewedCommit: 9499c374b01bb545890698817e0e96799009f2e0
lastReviewedNote: "移除文档与提示词中过时的 CLI 0.1.24/0.2.0 与 Foundry 0.1.15 目标版本声明，明确区分历史 CI/bootstrap 固定夹具与已安装运行时能力发现（--help --json / runtime describe --json），并明确单任务托管 Foundry 与多 worker 批量/直接 CLI 的边界（#201，解决 #199）。"
---

# 天工 LCA Skills

仓库地址: https://github.com/tiangong-lca/agent-skills

请使用 https://github.com/vercel-labs/skills 提供的 `skills` CLI 来安装、更新和管理这些 skills。

## 安装 CLI

```bash
npm i skills@latest -g
```

## 安装

- 仅列出可用技能（不安装）:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills --list
  ```
- 安装全部技能（默认项目级）:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills
  ```
- 安装指定技能:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills --skill flow-hybrid-search --skill process-hybrid-search
  ```

## 目标 agent 与作用域

- 指定 agent:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills -a codex -a claude-code
  ```
- 全局安装（用户级）:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills -g
  ```
- 作用域说明:
  - 项目级安装到 `./<agent>/skills/`.
  - 全局安装到 `skills` CLI 在当前平台解析出的 agent 用户目录。可通过 `npx skills list` 查看 macOS / Linux / Windows 上的实际路径。

## 安装方式

- 交互式安装可选:
  - Symlink (recommended)
  - Copy

## 更新与确认

- 列出已安装技能:
  ```bash
  npx skills list
  ```
- 检查更新:
  ```bash
  npx skills check
  ```
- 更新全部技能:
  ```bash
  npx skills update
  ```

## 外部运行时 skills

本仓库只维护 checked-in 的 TianGong LCA workflow skills。变化较快的 Tiangong KB research skills 应在使用项目中运行时解析，不在本仓库镜像。

source-evidence 数据集开发如果需要 SCI 论文证据，使用 `tiangong-ai/skills` 的最新外部 skill：

```bash
npx skills use https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --full-depth
```

如确实需要本地项目级安装：

```bash
npx skills add https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --agent '*' --yes --full-depth
npx skills update --project --yes
```

消费项目应在任务 artifact 中记录解析到的 upstream ref 和命令。除非所有权边界被明确调整，不要把 `tiangong-kb-*` skill 目录复制到本仓库。

针对面向 LCA 的轻量 SCI 文献检索（仅使用 `--sources sci`，显式排除其余 KB 数据源），可使用 `$lca-sci-search`，它基于 `@tiangong-ai/cli` 原生 TypeScript 运行，并提供 DOI 去重与 SI 线索识别。

## TianGong Foundry

面向**单任务交互式生命周期**（外部数据包导入、源证据数据开发和继续已有 Foundry 任务），统一使用 `$foundry-tidas-import` 作为日常托管 Foundry 入口。它使用安装环境选择的托管运行时，将任务输出放在独立可写工作区。面向**多 worker 高并发批量编制、全库矩阵回归以及批量治理/发布**，应直接使用 `tiangong-lca` CLI（通过 `<cmd> --help --json` 检查实际能力）或外部批量编排器，而不要路由到单任务托管 Foundry 工作区。

```bash
npx skills add https://github.com/tiangong-lca/agent-skills --skill foundry-tidas-import
```

`lca-foundry-workflows` marketplace 包首先列出此入口。`foundry-tidas-authoring` 仅在当前语义工作项需要时加载，是内部角色；日常入口也能直接使用运行时提供的工作项说明，无须依赖另一个已安装技能目录。

日常入口通过 `scripts/run-foundry.mjs` 调用环境配置的托管 `tiangong-foundry`。安装、发行清单选择和只读能力查询见[运行环境配置](foundry-tidas-import/references/runtime-setup.md)。部署环境可以采用兼容后继版本，同一份 skill 继续使用。已有任务通过其返回命令按原运行组合恢复。保留的 bootstrap 资产用于历史固定版本的独立安装兼容路径，当前安装资产由 Foundry 发行维护。

### 专项工作流

原有技能保留各自用途：

- `$external-dataset-curated-import`：BAFU、USLCI 等结构化 LCA 数据包导入，走 CLI 转换、规范内容校验、证据审查和独立授权的 create/save/review。
- `$lca-evidence-harvest`：严格只读且与下游解耦的 5 阶段多渠道 LCA 证据采收编排（并行串联 `$lca-sci-search`、法规/网页检索、专利、SI/Figshare 与外部 `web-resource-acquire`）、Tier-2 PNG 表格视觉核验、Version of Record 门禁、商业库 `LOCAL_COMPARISON_ONLY` 隔离与原文口径忠实打包，输出 `evidence/{sources,chunks,conflicts}.jsonl` 与 `evidence-summary.md`。
- `$source-evidence-dataset-development`：从 PDF、Word、URL、API、报告、数据库引用或科学文献进行 evidence-driven 数据新增或更新。
- `$dataset-rls-maintenance`：在当前用户 RLS 可见范围内，对历史错误导入数据做清理、删除/退役、引用修复和 redo 计划；只编排 CLI maintenance plan 与 readback verification，不实现私有数据库访问。
- `$dataset-fusion`：端到端融合质量评估（`D1`–`D9`）、隔离本地 openLCA IPC 基准测试、离线写前准入与仿真、OAuth 安全的渐进式 CLI 写入/删除及 120 行位级回读校验；只读分析委托 Foundry 只读库（经由 `foundry/reports/run.sh` 调用 `foundry/reports/_fusion_lib`），所有写入仅走公开 CLI 命令。
- `$full-context-localization`：经授权的导入后多表批量全语境本地化编排（术语表与地理锁定、ISIC 家族聚类、整条记录上下文组装、可断点续传 SQLite 检查点、非目标语言字节级不可变门禁、双 Schema/内容卫生门禁、独立跨模型语义质检与外部模型数据处理登记）；单数据集本地 extract/apply 机制仍委托给 `$tidas-bilingual-transcreation`。

## 直接调用 CLI

按[官方说明](https://github.com/tiangong-lca/cli#readme)安装 CLI，确保 Agent 的 PATH 中有 `tiangong-lca`，即可开始：

```sh
tiangong-lca --help
tiangong-lca auth status --json
tiangong-lca dataset process validate --input /absolute/path/process.json --json
```

普通 Skill 不需要安装目录、运行时身份文件或 SHA-256 环境变量。使用所需命令的 `--help --json` 检查能力；缺少命令时按官方流程更新 CLI。安装完整性属于安装过程，CLI 自己检查运行环境兼容性。

保留的 Node wrapper 默认调用同一 PATH 命令。非标准安装位置可选用 `--cli-command <executable>` 或 `TIANGONG_LCA_CLI_COMMAND`，支持路径空格。wrapper 不自动安装、构建或重试业务请求，并保留原始输出和退出码。源码开发和严格运行时锁定见[开发与受控运行说明](docs/agents/repo-architecture.md#explicit-runtime-selection)。已有托管任务继续执行 owner 返回的命令。

## 远程认证

远程 skill 统一使用 CLI 管理的 Supabase OAuth session。官方 Production 不需要 public 环境变量、Dashboard 或额外索取 client ID；公开 URL/key/client/callback profile 由 CLI 唯一维护，Skills 不复制。先运行：

```bash
tiangong-lca auth status --json
```

若结果是 `login-required`，停止 agent workflow，把可信终端交给人类运行 `tiangong-lca auth login`。skill/agent 不得索取用户名、密码、authorization code、access token、refresh token 或旧编码 API key。账号敏感读取和 commit 前运行 `tiangong-lca auth doctor-auth --json`。

只有自定义环境才需要完整匹配的 `TIANGONG_LCA_API_BASE_URL`、`TIANGONG_LCA_SUPABASE_PUBLISHABLE_KEY`、已注册的 `TIANGONG_LCA_OAUTH_CLIENT_ID` 及精确 callback；不完整配置不能混补 Production。每个 account/project/client 使用独立私有 `TIANGONG_LCA_SESSION_FILE`。批准的 headless 自动化必须显式配置目标 URL/key 和 `TIANGONG_LCA_AUTH_MODE=access-token`，再由 orchestrator 注入短期 `TIANGONG_LCA_ACCESS_TOKEN`；仅 token 不会默认指向 Production，也不得进入 argv、prompt、日志或产物。CLI 不再存在 legacy API-key 模式。

三个 hybrid-search 技能目录可以独立安装：各自携带经过字节一致性校验的启动器和显式查询说明，不需要 Skills/CLI/Data Foundry checkout；认证仍完全由 CLI 负责。

## 校验

- 仓库校验固定使用 Node `24.19.0` 与 pnpm `11.24.0`；先从 `pnpm-lock.yaml` 安装校验包：
  ```bash
  pnpm install --frozen-lockfile
  ```
- 本地校验 CLI-backed wrapper 与迁移文档守卫:
  ```bash
  pnpm validate
  ```
- 验证已审查的本地 CLI 源码候选时，提供完整的三项配置:
  ```bash
  TIANGONG_LCA_CLI_DIR=/path/to/tiangong-lca-cli \
  TIANGONG_LCA_CLI_CANDIDATE_FILE=/path/to/reviewed-candidate.json \
  TIANGONG_LCA_CLI_CANDIDATE_SHA256='<approved-sha256>' \
  pnpm validate
  ```
- 只校验本次变更的 skill:
  ```bash
  pnpm validate lifecycleinventory-review process-hybrid-search
  ```
- CI 会在 `.github/workflows/validate-skills.yml` 中 checkout 固定的 CI 测试夹具（当前为 CLI 0.2.0 commit `955642482771a270fd49a199d1d7c86fcccc9ce2`，仅用于 CI 夹具验证，不代表目标用户 CLI 版本），用 frozen pnpm lockfile 安装两个仓库并构建 CLI，认证测试候选后运行同一套校验；保留的历史 Foundry 独立 bootstrap 兼容路径则按其固定的 0.1.15 发行锁与自带 CLI 0.1.24 夹具测试。日常用户与 Agent 应以实际安装运行时为准：独立 CLI 调用通过 `tiangong-lca --help --json` 发现能力；托管 Foundry 通过已安装公开入口的 `runtime describe --json`（CLI-only 部署则凭部署方已验证的发行/协议证据与托管 `doctor`）发现能力。
- 其他本地候选版本必须使用下述已评阅清单与独立摘要。验收还需要真实资格失败测试、独立安装包与嵌套 wrapper 传播测试，以及原调用方验证；生成清单或仅通过 fixture 测试不能完成验收。

## 执行说明

本仓库中的 skills 已经收敛到统一的 `tiangong-lca` CLI。

当前约定：

- 普通 Skill 直接调用 PATH 中的 `tiangong-lca`；未安装时提示官方安装方式，不自动下载或重试业务请求
- 源码开发执行通过 `--cli-dir` / `TIANGONG_LCA_CLI_DIR` 显式启用
- 直接调用和嵌套 wrapper 传播同一安装入口；已移除的 published 选择会明确报错
- 仅出于历史源码启动器兼容目的，单独使用 `--cli-dir` 的本地 checkout 仍受限于旧版 `@tiangong-lca/cli@0.1.24` 源码清单夹具（需具备精确 Node/pnpm engines、v9 `pnpm-lock.yaml` 和已发布 TIDAS source manifest）；其余或更新的本地 CLI 源码版本一律使用下述三项已评阅候选配置，日常使用直接调用 PATH 中的 `tiangong-lca`
- 其他本地包版本必须提供下述已评阅 candidate 文件与外部给定摘要；显式本地选择失败不会静默回退已发布包
- 本地 pre-push hook 先验证匹配发行版或候选证据；wrapper 在源码 mtime 要求时仍先执行 `pnpm install --frozen-lockfile` 再 `pnpm run build`，并在 dispatch 前复核候选身份
- launcher 只用 argv 数组并固定 `shell: false`，因此带空格路径保持为单个参数，并原样保留子进程 exit/stdout/stderr
- Process 审查通过 `dataset process list`/`get` 发现数据并读取精确的规范内容，再运行 `dataset process validate --input process.json`；语义审查由 Agent 完成
- 对新迁移和后续重构的 skill，wrapper 入口优先直接使用原生 Node `.mjs`，不再新增 shell 兼容壳
- skill wrapper 不应再打包业务 Python、MCP transport、私有 env parsing 或 shell shim
- 远程 skill 必须使用 CLI OAuth status/login/doctor handoff，不得新增 API-key flag 或 bearer 示例
- 若能力缺失，先在 `tiangong-lca-cli` 中新增原生 `tiangong-lca <noun> <verb>` 命令，再让 skill 调用它

### 已评阅的本地 CLI 候选

按获准 assignment 的 commit 与字面包版本，在可写隔离目录准备 canonical `tiangong-lca/cli` checkout，保留 Node `24.19.0` / pnpm `11.24.0` 下已验证的 frozen-install 与 build 证据。checkout 必须干净，且已经包含 `dist/src/main.js`、`node_modules/.modules.yaml` 和 `node_modules/.pnpm/lock.yaml`。

仓库检查工具用调用方提供的预期值观测此 checkout。将新清单写到 CLI checkout 外：

```bash
node scripts/inspect-local-cli.mjs \
  --cli-dir /path/to/prepared-cli \
  --expected-commit "$APPROVED_CLI_COMMIT" \
  --expected-version "$APPROVED_CLI_VERSION" \
  --out /path/to/new-cli-inventory.json
```

工具检查 canonical source/package repository 身份、完整干净 tracked source 内容、实际 18 个固定 TIDAS schema、package/lock/manifest，以及完整 `dist` 和 `node_modules` 内容树。输出清单与打印摘要都只是观测。调用方应按获准 assignment 和已验证 install/build 证据评阅，再独立绑定清单精确文件字节的 SHA-256。工具不能自行确认输出合格，也不授予执行或数据写入权限。

在同一次 wrapper 调用中传递完整三项选择：

```bash
node process-hybrid-search/scripts/run-process-hybrid-search.mjs \
  --cli-dir /path/to/prepared-cli \
  --cli-candidate-file /path/to/reviewed-cli-inventory.json \
  --cli-candidate-sha256 "$REVIEWED_CANDIDATE_SHA256" \
  --help
```

两个 candidate flag 同时支持 `--flag=value`。仓库校验与嵌套 wrapper 通过 `TIANGONG_LCA_CLI_DIR`、`TIANGONG_LCA_CLI_CANDIDATE_FILE`、`TIANGONG_LCA_CLI_CANDIDATE_SHA256` 在同次调用中传播同一目录、文件与摘要：

```bash
TIANGONG_LCA_CLI_DIR=/path/to/prepared-cli \
TIANGONG_LCA_CLI_CANDIDATE_FILE=/path/to/reviewed-cli-inventory.json \
TIANGONG_LCA_CLI_CANDIDATE_SHA256="$REVIEWED_CANDIDATE_SHA256" \
pnpm validate
```

资格产物缺失或漂移时，预检直接拒绝，不会自动 install/build 修补。预检通过后，原 mtime 准备路径仍在需要时运行 frozen-install/build；实际 CLI 命令启动前复核全部记录身份，任何漂移都停止 dispatch。没有公开 no-install 开关，内部跳过准备也不能绕过资格。

失败时保留原 FAILED/UNKNOWN 任务和恢复证据。在新可写隔离 checkout 准备依赖与构建，生成新观测、评阅并绑定新摘要。不得伪造包版本、修改旧资格迎合已改变文件，或静默换用已发布 CLI 重试。此选择不替换保留的历史 Foundry 独立 bootstrap 发行锁（0.1.15），不更新已安装 skills/runtime，也不改变 task/attempt 所有权及数据单写权限。

## Foundry 语义工作

`foundry-tidas-authoring` 是面向具体 Foundry 工作项的内部按需角色。它读取已提供的完整上下文，将有证据的决定或 patch 文件交回调用流程；不安装运行时、不管理认证、不直接应用行数据或操作数据库。

## LCA 研究

首次使用且尚未安装环境的 Agent，请从[启动指南](lca-study/references/getting-started.md)开始。指南发布到 `main` 后，可直接复制这句 prompt：

```text
请阅读 https://raw.githubusercontent.com/tiangong-lca/agent-skills/main/lca-study/references/getting-started.md，按说明完成安装和配置，然后引导我开始一项 LCA 研究。
```

指南覆盖 Skill 安装、CLI 安装和命令检查、本地引擎检查、必要时的人类登录，以及第一个研究问题；缺少发行物时明确说明，不把源码可用当作安装已就绪。

`lca-study` 引导目标定义、资料收集与提取、显式前景／背景 Model 构建、计算和报告，可独立复制安装，并直接调用已安装的 `tiangong-lca`。本地报告由 Skill 组织可编辑 JSON，调用 `report render`，由 CLI 生成内嵌模型、支持语言切换和浏览器打印 PDF 的自包含 HTML。本地研究无需创建线上 Study，也无需配置签名导出。

可选的线上 Study、情景比较、评审定稿和指定接收者分享使用所选服务已开放的命令，以及独立配置的导出信任锚。这些路径保留原始变更恢复身份、一次授权及 UNKNOWN 原键恢复边界。P2 报告仍是未审阅历史副本；签名或 actor 批准不代表当前访问权或独立科学认证。数据编制与发布仍属于各自工作流。

活动 wrapper 使用当前已安装 CLI 的 typed `dataset <type> <action>` 与 `review` 接口（独立 CLI 通过 `<cmd> --help --json` 核对；托管 Foundry 通过已安装公开入口的 `runtime describe --json`，或 CLI-only 模式下的部署方已验证协议证据与托管 `doctor` 核对），不保留旧命令别名。Study 的 setup、prepare 和计算扩展需要核对所选运行时实际提供的能力。

保留的旧版源码认证规则只是 launcher 的运行时选择机制，不表示新版 Skill 仍能使用旧命令；活动能力以当前 CLI 接口为准。

仅请求计算时，复用所选 Model 并返回实际结果，不强制生成报告。[线上计算参考](lca-study/references/hosted-study.md)保留 V2 计算及按需使用的 V3 分析／报告、V4 审核／分享、V5 敏感性／不确定性和 V6 方法评估；执行前核对安装命令及服务准入。
