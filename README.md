# pstack for Antigravity

> If you want to go fast, go deep first.（想跑得快，先扎得深。）

这是一个面向 **Google Antigravity**（CLI、App 与 IDE）深度适配的原生插件，基于 [Lauren Tan (Poteto)](https://x.com/poteto) 的官方 [pstack](https://github.com/cursor/plugins/tree/main/pstack) 仓库改造而来。插件内置 61 个 Skills（24 条工程原则 + 37 个工作流技能）、22 套 Playbook、2 个专用 Subagent（`poteto-agent`、`comment-sicko`）以及自动更新检查钩子（`hooks.json`），用于在 Antigravity 中开展严谨、可验证的工程开发与多代理协作。

## 安装（Antigravity）

### 方式一：让 Agent 一键安装（推荐）

直接把下面这段提示词复制发给你的 **Antigravity**：

```text
请帮我从这个 GitHub 仓库安装 Antigravity 插件 `pstack`：
https://github.com/zlingsen7/pstack

请按以下要求帮我完成安装和验证：
1. 先检查我本地是否已经安装 `pstack`（`agy plugin list` 以及 `~/.gemini/config/plugins/pstack`）；如果已存在先告诉我并确认后再覆盖。
2. 如果未安装，请用 `git clone https://github.com/zlingsen7/pstack.git` 将仓库克隆到本地，并使用真实目录完成全局安装（优先直接克隆到全局插件目录 `~/.gemini/config/plugins/pstack`，或克隆到临时目录后执行 `agy plugin install <本地目录>`）。
   - 注意（如果是 Windows）：必须是完整复制的真实目录，严禁使用符号链接（symlink）或 Junction，否则 Antigravity 插件加载器会跳过。
3. 安装后运行 `agy plugin validate`（指向安装目录）和 `agy plugin list` 确认插件已识别且处于启用状态（如果被禁用则帮我执行 `agy plugin enable pstack`）。
4. 完成后告诉我安装路径、校验结果，并提醒我接下来运行 `/setup-pstack` 初始化我自己的模型档位配置。
```

> 如果只想在**当前打开的单个项目**中启用（不全局安装），把提示词第 2 点里的“全局安装”改为“安装到当前工作区的 `.agents/plugins/pstack` 目录下”即可。

---

### 方式二：手动安装

#### 1. 克隆仓库

```bash
git clone https://github.com/zlingsen7/pstack.git
```

#### 2. 安装插件

- **全局安装（推荐，所有项目生效）：**
  在终端对克隆后的目录执行 Antigravity CLI：
  ```bash
  agy plugin install ./pstack
  ```
  或将整个 `pstack` 文件夹**作为真实目录**复制到 `~/.gemini/config/plugins/pstack/`（Windows 路径为 `%USERPROFILE%\.gemini\config\plugins\pstack\`）。
  > **Windows 注意事项：** 请勿使用 Windows Junction 或符号链接（symlink），否则 Antigravity UI 插件加载器会跳过该目录。

- **工作区安装（仅对当前项目生效）：**
  将插件目录放到 `<workspace>/.agents/plugins/pstack/`，或在 `<workspace>/.agents/plugins.json` 中注册其父目录：
  ```json
  {
    "entries": [
      { "path": "../shared-plugins" }
    ]
  }
  ```

---

### 验证与初始化配置

1. 确认插件已加载且处于启用状态：
   ```bash
   agy plugin list
   ```
2. 在 Antigravity 对话中运行一次 [`/setup-pstack`](./skills/setup-pstack/SKILL.md)，配置主模型（`main`）及各角色使用的模型（支持原生档位 `inherit`、`pro`、`flash`、`flash_lite`，也支持其他插件/MCP、自定义 Subagent 或扩展注入的自定义模型），配置会写入 `~/.agents/pstack-models.md`。
3. 遇到非平凡开发任务时直接调用 [`/poteto-mode`](./skills/poteto-mode/SKILL.md)；不确定该用哪个技能时，可先问 [`/poteto-help`](./skills/poteto-help/SKILL.md)。

第一次接触 `pstack`？可以先阅读 [pstack 使用指南](./docs/guide/README.md)。

## Antigravity 适配说明

完整的工具、子代理、模型档位与路径映射规范见 [docs/harness/antigravity.md](./docs/harness/antigravity.md)。

- **原生插件结构：** 根目录的 [plugin.json](./plugin.json) 与 [rules/AGENTS.md](./rules/AGENTS.md) 遵循 Antigravity 原生插件规范。
- **内置 Subagents：** [agents/poteto-agent.md](./agents/poteto-agent.md) 与 [agents/comment-sicko.md](./agents/comment-sicko.md) 声明了原生的 Antigravity 子代理工具权限（`subagent: true`、`mainAgent: false`）。
- **工具链映射：** 将原版 Cursor 流程映射为 Antigravity 原生能力（`invoke_subagent` 配合 `Workspace: "share"` / `"branch"`、`ask_question`、`update_steps`、`schedule`、内置 `browser`、`run_command` 与 `agy-customizations`）。
- **Swarm 命名避让：** 原 `/swarm` 已重命名为 [`/pstack-swarm`](./skills/pstack-swarm/SKILL.md)，避免与 Antigravity 内置的 `/swarm` 协调工具冲突。
- **开放模型配置与跨插件兼容：** [`/setup-pstack`](./skills/setup-pstack/SKILL.md) 会在 `~/.agents/pstack-models.md` 中配置主模型（`main`）、可选外部调用通道（`channel`）与各角色模型，既支持原生四档（`inherit`、`pro`、`flash`、`flash_lite`），也兼容其他插件的 MCP 模型工具（如 `mumo`）、自定义 Subagent、CLI 通道与宿主注入的自定义模型。
- **自动更新检查与后台更新：** 根目录 [`hooks.json`](./hooks.json) 在新会话启动时异步检查最新版本（零阻塞，默认 6 小时缓存），发现新版本后弹出交互选择卡，支持一键后台更新（自动兼容 `git clone` 与目录复制安装）、24 小时后再提醒或跳过该版本；也可随时运行 [`/update-pstack`](./skills/update-pstack/SKILL.md) 手动触发。
- **跳过 Cursor 专属特性：** Cursor Automations（[`automations/benny/`](./automations/benny/)）、Bugbot 触发器、`cursor-team-kit`（`/deslop`、`control-cli`、`control-ui`）及 Webhook 例程在 Antigravity 中不适用，执行到相关步骤时会自动按规范跳过并说明原因。

## 使用方法

在复杂任务开始时直接调用 [`/poteto-mode`](./skills/poteto-mode/SKILL.md)。它会自动匹配对应的 Playbook，通过 `update_steps` 建立步骤清单，按需调度其他技能和子代理，并在汇报完成前针对真实产物做端到端验证。

```text
/poteto-mode 修复失败的测试，并用真实运行结果证明修复有效
```

```text
/poteto-mode 这个 PR 有一个偶现 bug：空闲时每隔 750ms 滚动条会轻微漂移。先稳定复现，再定位修复并验证。
```

<details>
<summary>查看全部 22 套 Playbook</summary>

| Playbook | 适用场景 |
|---|---|
| [investigation](./skills/poteto-mode/playbooks/investigation.md) | 只读深度调研：某个模块如何工作、当初为何这样设计，以代码与 Git 记录为证。 |
| [bug fix](./skills/poteto-mode/playbooks/bug-fix.md) | 稳定复现缺陷、定位根因，并用运行时证据验证修复。 |
| [perf](./skills/poteto-mode/playbooks/perf-issue.md) | 定位可测量的性能瓶颈，并相对基线做出量化改进。 |
| [hillclimb](./skills/poteto-mode/playbooks/hillclimb.md) | 围绕单一指标持续做科学爬坡优化，每轮迭代对比前后测量结果。 |
| [runtime forensics](./skills/poteto-mode/playbooks/runtime-forensics.md) | 通过插桩诊断在线症状（内存泄漏、空转 CPU 飙高、画面抖动等）。 |
| [trace forensics](./skills/poteto-mode/playbooks/trace-forensics.md) | 分析已采集的性能/内存剖析产物（`cpuprofile`、trace、spindump、heap snapshot）。 |
| [feature](./skills/poteto-mode/playbooks/feature.md) | 从清晰的数据结构定义出发，实现新增或变更的功能行为。 |
| [refactoring](./skills/poteto-mode/playbooks/refactoring.md) | 在保持外部行为不变的前提下重构代码结构与形态。 |
| [prototype](./skills/poteto-mode/playbooks/prototype.md) | 构建一次性原型以低成本验证设计或行为分叉，用实测结果拍板。 |
| [visual parity](./skills/poteto-mode/playbooks/visual-parity.md) | 确保两套 UI 实现达到像素级视觉一致。 |
| [authoring a skill](./skills/poteto-mode/playbooks/authoring-a-skill.md) | 编写或修改 `SKILL.md` 技能文件。 |
| [eval](./skills/poteto-mode/playbooks/eval.md) | 对技能或提示词改动做盲测评估，验证其对代理行为的实际影响。 |
| [babysit](./skills/poteto-mode/playbooks/babysit.md) | 持续盯守并推进 PR 或 PR 栈直到可合并（处理冲突、评审意见与 CI）。 |
| [shipping](./skills/poteto-mode/playbooks/shipping.md) | 独立核验全绿栈，并按自底向上顺序合并发布。 |
| [autonomous run](./skills/poteto-mode/playbooks/autonomous-run.md) | 长程任务自治执行，不中断直至目标彻底达成。 |
| [autopilot-full](./skills/poteto-mode/playbooks/autopilot-full.md) | 多 PR 自动推进至合并，每个 PR 由独立负责人驱动并做新一轮核验。 |
| [autopilot-stack](./skills/poteto-mode/playbooks/autopilot-stack.md) | 构建并核验堆叠 PR，供操作者审阅与最终合入。 |
| [session pickup](./skills/poteto-mode/playbooks/session-pickup.md) | 接手并继续前序代理尚未完成的工作。 |
| [pause safely](./skills/poteto-mode/playbooks/pause-safely.md) | 干净安全地挂起进行中的任务，便于后续恢复。 |
| [multi-phase plan](./skills/poteto-mode/playbooks/multi-phase-plan.md) | 跨多阶段或跨多条堆叠 PR 的大型工作。 |
| [worktree cleanup](./skills/poteto-mode/playbooks/worktree-cleanup.md) | 在安全校验下清理已合并或废弃的 Git worktree 以释放磁盘空间。 |
| [opening a pr](./skills/poteto-mode/playbooks/opening-a-pr.md) | 基于小而有序的提交发起就绪的 PR，附带规范标题与简报式说明。 |

</details>

## 技能列表（Skills）

[`/poteto-mode`](./skills/poteto-mode/SKILL.md) 会在执行过程中按需自动调用大多数技能；你也可以随时通过 `/<skill-name>` 直接触发单个技能：

```text
/how 解释一下这个模块的整体架构和数据流向
```

```text
/interrogate 审查这次 diff，只保留通过实际运行验证出的问题
```

<details>
<summary>查看全部 37 个工作流技能</summary>

| 技能 | 适用场景 |
|---|---|
| [`/poteto-mode`](./skills/poteto-mode/SKILL.md) | 所有非平凡工程任务的默认入口。 |
| [`/poteto-help`](./skills/poteto-help/SKILL.md) | 初次使用 pstack，或不确定该用哪个技能、Playbook 或原则。 |
| [`/setup-pstack`](./skills/setup-pstack/SKILL.md) | 配置主模型及各子代理角色模型（支持原生档位与外部插件/自定义模型），写入 `~/.agents/pstack-models.md`。 |
| [`/update-pstack`](./skills/update-pstack/SKILL.md) | 检查 GitHub 最新版本并在后台安全更新已安装的 `pstack` 插件。 |
| [`/in-your-own-words`](./skills/in-your-own-words/SKILL.md) | 让代理在动手前先用自己的话复述你的目标与问题。 |
| [`/sharpen`](./skills/sharpen/SKILL.md) | 在执行前深化你的提示词（补全方法论、工具与外部验证手段）。 |
| [`/reframe`](./skills/reframe/SKILL.md) | 借助精确的领域术语重新界定并命名模糊的需求或问题。 |
| [`/how`](./skills/how/SKILL.md) | 梳理并讲解某个子系统的工作原理与实现路径。 |
| [`/why`](./skills/why/SKILL.md) | 从 Git 提交历史与 PR 讨论中追溯某段代码为何这样设计。 |
| [`/recall`](./skills/recall/SKILL.md) | 从过往会话记录和仓库状态中快速重建某个主题的上下文简报。 |
| [`/ketchup`](./skills/ketchup/SKILL.md) | 总结自上一条消息以来发生了哪些变化，并列出等你拍板的事项。 |
| [`/ketchup-video`](./skills/ketchup-video/SKILL.md) | 将 `/ketchup` 进度同步转换成带字幕的幻灯片短视频。 |
| [`/blast-radius`](./skills/blast-radius/SKILL.md) | 分析一个看似微小的改动可能波及的范围，并用运行代码证明安全边界。 |
| [`/architect`](./skills/architect/SKILL.md) | 编写跨边界代码前，先敲定调用方用法、类型约束与模块边界。 |
| [`/arena`](./skills/arena/SKILL.md) | 并发启动 N 个方案尝试同一任务，再取长补短综合最优实现。 |
| [`/pstack-swarm`](./skills/pstack-swarm/SKILL.md) | 并发扇出 N 个子代理分别处理独立切片，最后汇总成一份报告。 |
| [`/interrogate`](./skills/interrogate/SKILL.md) | 从多视角对 diff 进行对抗式审查，只保留可复现、有实证的问题。 |
| [`/automate-me`](./skills/automate-me/SKILL.md) | 从你近期的工作习惯中提炼并生成专属的 `<your-name>-mode` 技能。 |
| [`/make-bot-ui`](./skills/make-bot-ui/SKILL.md) | 生成用于触发 Webhook Bot 的控制台页面（Cursor/Tailscale 专属）。 |
| [`/reflect`](./skills/reflect/SKILL.md) | 在复杂任务完成后复盘经验，将其沉淀为技能文档改进。 |
| [`/correct`](./skills/correct/SKILL.md) | 挖掘反复纠偏的错误类型，并在架构、类型、Lint、CI 或测试层面固化约束。 |
| [`/no-prose`](./skills/no-prose/SKILL.md) | 精简面向代理的冗余 Markdown 文档，用结构化检查替代空洞说教。 |
| [`/teach`](./skills/teach/SKILL.md) | 结合 `how` 与 `why`，用循序渐进的图表讲透一个改动或子系统。 |
| [`/tdd`](./skills/tdd/SKILL.md) | 先编写可稳定复现的失败测试，再动手写修复代码。 |
| [`/benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) | 汇报或采信性能基准数据前，核查瓶颈、调参、误差与端到端相关性。 |
| [`/no-comments`](./skills/no-comments/SKILL.md) | 提交审阅前通过 Comment Sicko 审查并清理多余注释。 |
| [`/typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) | 将“类型系统纪律”落地为具体的 TypeScript 类型写法与边界校验。 |
| [`/figure-it-out`](./skills/figure-it-out/SKILL.md) | 当内置 Playbook 均不匹配时，现场设计一套严谨可审计的执行剧本。 |
| [`/show-me-your-work`](./skills/show-me-your-work/SKILL.md) | 将关键决策过程记录为可审阅的 TSV 决策日志。 |
| [`/create-verification-skill`](./skills/create-verification-skill/SKILL.md) | 为项目生成带功能映射表的本地脚本化端到端验证技能。 |
| [`/maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) | 应用演进后同步更新本地验证技能的功能映射表。 |
| [`/create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) | 针对并发竞态、重试状态机或解析器等高危逻辑生成形式化验证技能（TLA+/Lean 等）。 |
| [`/maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | 同步更新形式化模型、Harness 与属性断言，区分模型漂移与代码缺陷。 |
| [`/statechart`](./skills/statechart/SKILL.md) | 检查 TLA+ 模型并将用户可见状态渲染为 Mermaid 状态图。 |
| [`/unslop`](./skills/unslop/SKILL.md) | 清除文案和回复中的典型 AI 八股与空话。 |
| [`/bro`](./skills/bro/SKILL.md) | 用最直白通俗的人话重新解释上一条技术消息，去掉行话。 |
| [`/technical-writing`](./skills/technical-writing/SKILL.md) | 分层技术文档写作标准（Diátaxis + Google 开发者文档风格 + STE + Global English）。 |

</details>

## 子代理（Subagents）

- [`poteto-agent`](./agents/poteto-agent.md)：Playbook 派发执行任务时使用的子代理包装器，动手前会完整阅读 `poteto-mode` 及内联原则索引。
- [`comment-sicko`](./agents/comment-sicko.md)：只读注释审查代理，通常由 [`/no-comments`](./skills/no-comments/SKILL.md) 自动调用。

## 工程原则（Principles）

共 24 条工程原则，由 `poteto-mode` 在任务开始时内联索引，也可作为独立技能被引用：

<details>
<summary>查看全部 24 条工程原则</summary>

| 原则 | 分类 | 核心准则 |
|---|---|---|
| [laziness-protocol](./skills/principle-laziness-protocol/SKILL.md) | core | 倾向于删减代码，用能解决问题的最小改动完成任务。 |
| [foundational-thinking](./skills/principle-foundational-thinking/SKILL.md) | core | 写业务逻辑前先定好核心类型、数据结构与并发不变量。 |
| [redesign-from-first-principles](./skills/principle-redesign-from-first-principles/SKILL.md) | core | 把新需求当作第一天就存在的底层假设来重新设计，而不是打补丁。 |
| [attack-the-premise](./skills/principle-attack-the-premise/SKILL.md) | core | 当共享同一前提的两次及以上修复都失败时，直接验证前提本身。 |
| [subtract-before-you-add](./skills/principle-subtract-before-you-add/SKILL.md) | core | 先清理死代码、冗余校验和存根引用，再在干净基底上做加法。 |
| [minimize-reader-load](./skills/principle-minimize-reader-load/SKILL.md) | core | 减少提问到答案之间的跳转层级，折叠单调用方包装并缩小可变状态作用域。 |
| [outcome-oriented-execution](./skills/principle-outcome-oriented-execution/SKILL.md) | core | 面向目标架构收敛，不保留一次性过渡兼容层。 |
| [experience-first](./skills/principle-experience-first/SKILL.md) | core | 优先保证用户体验而非实现省事，宁可少做几个功能也要打磨到位。 |
| [exhaust-the-design-space](./skills/principle-exhaust-the-design-space/SKILL.md) | core | 拍板前先做出 2～3 个竞争原型横向对比。 |
| [build-the-lever](./skills/principle-build-the-lever/SKILL.md) | core | 用可复跑的工具（codemod、脚本、生成器、验证技能）替代手工逐处修改与核查。 |
| [model-the-domain](./skills/principle-model-the-domain/SKILL.md) | architecture | 用结构化数据模型表达业务规则，而不是散落各处的条件分支。 |
| [boundary-discipline](./skills/principle-boundary-discipline/SKILL.md) | architecture | 防御校验集中在系统边界，内部业务逻辑信任类型并保持纯函数。 |
| [type-system-discipline](./skills/principle-type-system-discipline/SKILL.md) | architecture | 让非法状态不可表示，给语义原语加类型区分，边界处解析校验并穷举分支。 |
| [make-operations-idempotent](./skills/principle-make-operations-idempotent/SKILL.md) | architecture | 无论此前执行到哪一步中断，重跑都能收敛到一致的终态。 |
| [migrate-callers-then-delete-legacy-apis](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) | architecture | 在同一波变更内完成调用方迁移并立即删除旧 API，不留兼容包袱。 |
| [separate-before-serializing-shared-state](./skills/principle-separate-before-serializing-shared-state/SKILL.md) | architecture | 优先消除共享状态；仅当单一共享写者是本质不变量时再做结构化串行。 |
| [prove-it-works](./skills/principle-prove-it-works/SKILL.md) | verification | 对照真实产物验证（真实运行、读取实值、检查 diff），不轻信“编译通过”。 |
| [fix-root-causes](./skills/principle-fix-root-causes/SKILL.md) | verification | 沿着症状一路回溯到系统最初出错的位置修复，不靠下游兜底掩盖缺陷。 |
| [sequence-verifiable-units](./skills/principle-sequence-verifiable-units/SKILL.md) | verification | 把工作拆成若干个以可验证状态收尾的小单元，并按审阅友好顺序组织提交。 |
| [test-behavior-not-implementation](./skills/principle-test-behavior-not-implementation/SKILL.md) | verification | 测试断言用户可观测行为，内部重构时测试不碎、行为破坏时必报错。 |
| [explain-the-number](./skills/principle-explain-the-number/SKILL.md) | verification | 采信或汇报任何性能数字前，先查明瓶颈限制并排除测偏因素。 |
| [guard-the-context-window](./skills/principle-guard-the-context-window/SKILL.md) | delegation | 把大批量检索与处理交给子代理，主线程只保留精炼摘要。 |
| [never-block-on-the-human](./skills/principle-never-block-on-the-human/SKILL.md) | delegation | 能推进就先做完并呈现结果让用户微调，仅在不可逆操作前请求确认。 |
| [encode-lessons-in-structure](./skills/principle-encode-lessons-in-structure/SKILL.md) | meta | 把规范固化为 Lint、元数据标记、运行时检查或脚本，而不是堆砌说明文字。 |

</details>

## 个性化定制

- **调整模型配置：** 运行 [`/setup-pstack`](./skills/setup-pstack/SKILL.md)，在 `~/.agents/pstack-models.md` 中自定义主模型（`main`）、外部模型通道及各角色模型。
- **生成个人专属工作流：** 运行 [`/automate-me`](./skills/automate-me/SKILL.md)，基于你的真实工作习惯生成专属 `-mode` 技能（底层仍复用 `pstack`）。

## 在其他 Agent 中使用 Skills

`skills/<name>/SKILL.md` 下的全部技能均遵循开放的 [Agent Skills](https://agentskills.io) 规范，也可直接复制或安装到其他兼容该规范的编程 Agent 中使用。

## 致谢与协议

- 基于上游项目 [backnotprop/pstack](https://github.com/backnotprop/pstack) 进行深化适配（原版由 [Lauren Tan (Poteto)](https://x.com/poteto) 创作于 [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack)）。
- 感谢 [**LINUX DO**](https://linux.do) 社区佬友们的反馈、建议与支持。
- Antigravity 深度适配与维护：[zlingsen7/pstack](https://github.com/zlingsen7/pstack)
- 本项目遵循 [MIT License](./LICENSE) 开源协议。
