# AI Companion Core Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 将现有 Bond、Timemap、主动行为、记忆和工作台统一为可调节、可解释、具有恋爱关系成长、虚拟同居、礼物、约会及共同事件的伴侣核心。

**Architecture:** 主进程维护事件驱动的 Companion Core，规则引擎裁决关系、情绪、模拟生活和主动行为；LLM 只生成自然表达及受限候选事件。任务、日常与 RP 默认隔离，卡片式共同空间读取同一领域状态，未来可视化房间只做投影。

**Tech Stack:** Electron 43、Node.js ESM、vanilla HTML/CSS/JS、node:test、现有原子 JSON stores、Hermes Agent API、MiniMax TTS、Live2D/精灵渲染。

**Design source:** `docs/specs/2026-07-26-ai-companion-core-design.md`

---

## Phase 1 — 伴侣核心与迁移

### Task 1: 定义 Companion Event 与关系状态

**Objective:** 建立纯函数、可测试的事件和关系模型。

**Files:**
- Create: `src/core/companion-event.js`
- Create: `src/core/relationship-state.js`
- Test: `tests/companion-event.test.js`
- Test: `tests/relationship-state.test.js`

**Steps:**
1. 先写失败测试：事件 ID、类型白名单、时间戳、来源、作用域、敏感字段过滤和 immutable input。
2. 运行 `node --test tests/companion-event.test.js`，确认 RED。
3. 实现 `normalizeCompanionEvent()` 与重复事件键。
4. 写失败测试覆盖好感、爱意、依赖、欲望、占有欲、安全感、界限感和关系阶段。
5. 实现 `normalizeRelationshipState()`、阶段判定与限幅。
6. 验证默认隔离：欲望/成人占有欲不进入任务视图。
7. 运行 focused tests 与 `npm test`。

### Task 2: 实现关系事件裁决引擎

**Objective:** 让规则引擎而不是 LLM 决定关系变化。

**Files:**
- Create: `src/core/relationship-engine.js`
- Test: `tests/relationship-engine.test.js`

**Steps:**
1. 写失败测试覆盖关心、共同任务、约会、礼物、承诺、明确冲突和修复事件。
2. 精确测试三种波动模式：`growth-only`、`gentle-fluctuation`、`realistic`。
3. 测试离线、不回复、关闭应用、拒绝互动/亲密、关闭成人模式永不扣值。
4. 实现 `applyRelationshipEvent(state, event, preferences)`。
5. 增加每日/同类事件收益衰减，防止刷触摸和刷礼物。
6. 运行 focused tests 与全套测试。

### Task 3: 实现复合情绪与时间衰减

**Objective:** 用复合短期状态取代单一 mood 数值。

**Files:**
- Create: `src/core/emotion-state.js`
- Create: `src/core/emotion-engine.js`
- Test: `tests/emotion-engine.test.js`

**Steps:**
1. 写失败测试覆盖 valence、arousal、security、fatigue 的限幅和基线。
2. 测试聊天、语音、触摸、任务失败、休息和亲密事件。
3. 测试按时间向基线衰减以及复合状态不互相覆盖。
4. 实现纯函数更新与 `decayEmotion()`。
5. 映射为 TTS/表情/动作所需的安全摘要，不输出永久人格判断。

### Task 4: 建立 Companion Core Store

**Objective:** Profile 隔离、原子持久化关系、情绪、表达调校和可解释来源。

**Files:**
- Create: `src/main/companion-core-store.js`
- Create: `tests/companion-core-store.test.js`
- Modify: `src/main/index.js`

**Steps:**
1. 写失败测试：默认加载、原子写入、损坏备份、事件去重、有界事件日志、Profile 隔离。
2. 实现 `companion-core.json` 和有界事件记录。
3. 建立单队列 mutation，避免并发覆盖。
4. 所有状态变更保存来源事件和变更摘要，不保存原始秘密或屏幕/音频。
5. IPC 仅返回 clone-safe、按可见级别过滤的状态。

### Task 5: 迁移 Bond、Timemap 与 Proactive 数据

**Objective:** 保留现有养成进度并去除多套 mood/energy 真相源。

**Files:**
- Create: `src/main/companion-core-migration.js`
- Test: `tests/companion-core-migration.test.js`
- Modify: `src/main/index.js`
- Modify: `src/main/bond-store.js`
- Modify: `src/main/timemap-store.js`
- Modify: `src/main/proactive-store.js`

**Steps:**
1. 测试旧 trust、mood、energy、activityHours、主动计数迁移。
2. 迁移只执行一次并保存旧文件备份。
3. Companion Core 成为关系和情绪唯一真相源；旧 stores 保留兼容读取或被薄适配。
4. 验证中断迁移可重试且不会重复加值。

---

## Phase 2 — 表达调校与 Prompt 连续性

### Task 6: 实现表达 Profile

**Objective:** 支持独立度、亲密度、主动度、占有欲表现、日常黏度、亲密表达和情绪关怀滑杆。

**Files:**
- Create: `src/core/companion-expression-profile.js`
- Test: `tests/companion-expression-profile.test.js`
- Modify: `src/core/workspace-preferences.js`

**Steps:**
1. 测试默认值、0–100 限幅、未知字段移除和 immutable input。
2. 测试关系值与表达值严格分离。
3. 实现 Profile 规范化并纳入 workspace preferences。
4. 测试四档跨模式影响和三种关系波动模式。

### Task 7: 建立 Companion Prompt Composer

**Objective:** 给本地聊天、Hermes Agent 与 RP 提供一致但按作用域隔离的角色上下文。

**Files:**
- Create: `src/main/companion-prompt-composer.js`
- Test: `tests/companion-prompt-composer.test.js`
- Modify: `src/main/index.js`

**Steps:**
1. 写测试覆盖任务、日常、RP 三种视图。
2. 默认任务视图不得包含欲望数值、成人共同事件和 RP 私有文本。
3. 详细关系数值只进系统逻辑，不默认直接注入模型；模型接收自然语言摘要。
4. 注入关系阶段、当前复合情绪、生活状态、未完话题和本轮表达策略。
5. 保持 Prompt 有界，避免破坏普通语音低延迟。

### Task 8: 统一 TTS、表情和桌宠动作

**Objective:** 使同一伴侣状态在文字、语音和角色动作中一致表现。

**Files:**
- Create: `src/core/companion-presentation.js`
- Test: `tests/companion-presentation.test.js`
- Modify: `src/main/minimax-speech-stream.js`
- Modify: `src/renderer/main.js`
- Modify: `src/core/pet-motion-state.js`

**Steps:**
1. 测试关系/情绪到语气、TTS prosody、表情和动作的有限映射。
2. 保留 listening/thinking/tool/speaking 的任务状态优先级。
3. 禁止高占有欲覆盖错误、隐私或工具确认提示。
4. 实机验证同一条亲密回复的文字、TTS 与动作一致。

---

## Phase 3 — 恋人主动系统

### Task 9: 标准化主动伴侣事件

**Objective:** 将日常恋人、高亲密、情绪关怀和共同生活主动行为结构化。

**Files:**
- Create: `src/core/partner-proactive-event.js`
- Test: `tests/partner-proactive-event.test.js`

**Steps:**
1. 定义事件类别、触发原因、策略、动作、未完话题、回应状态、追问时间和近期次数。
2. 测试敏感字段过滤、长度限制和去重键。
3. 测试占有欲强度不影响主动频率。

### Task 10: 实现恋人主动策略

**Objective:** 用表达强度、关系状态、生活状态和用户状态选择恋人式主动行为。

**Files:**
- Create: `src/core/partner-proactive-policy.js`
- Test: `tests/partner-proactive-policy.test.js`
- Modify: `src/core/proactive-policy.js`
- Modify: `src/main/index.js`

**Steps:**
1. 写测试覆盖早晚问候、分享琐事、想念、欢迎回来、撒娇和共同邀请。
2. 写测试覆盖索吻、拥抱、贴贴、约会邀请和被拒绝后的冷却。
3. 写测试覆盖可能疲惫/低落的询问、沉默陪伴、实际帮助和仅一次后续追问。
4. 同开场、动作、话题不可连续重复。
5. 主动度决定频率，四种表达强度决定内容。
6. 缺席与不回应不产生负面 Companion Event。

### Task 11: 久别重逢与未完话题

**Objective:** 用户回来时自然接续共同生活，而非通用欢迎模板。

**Files:**
- Create: `src/core/reunion-policy.js`
- Test: `tests/reunion-policy.test.js`
- Modify: `src/main/index.js`

**Steps:**
1. 测试不同离线时长的表达层级。
2. 接续最近一个未完话题或共同计划；无内容时才分享模拟生活。
3. 重启后仍可接续；同一离线周期只触发一次。
4. 不把退出程序描述为抛弃或失约。

---

## Phase 4 — Shared Life：事件、礼物与约会

### Task 12: 建立 Shared Life Store

**Objective:** 持久化共同日程、未完话题、礼物、约会、纪念日和共同时间线。

**Files:**
- Create: `src/main/shared-life-store.js`
- Test: `tests/shared-life-store.test.js`

**Steps:**
1. 写失败测试覆盖各集合 CRUD、原子写入、损坏备份、大小上限和 Profile 隔离。
2. 实现 `shared-life.json` 版本化 schema。
3. 所有对象拥有稳定 ID、createdAt、updatedAt 和来源事件 ID。
4. 删除后同步清除引用或标记归档。

### Task 13: 实现共同事件提炼

**Objective:** 只将有长期意义的经历转为 Shared Event。

**Files:**
- Create: `src/core/shared-event-extractor.js`
- Test: `tests/shared-event-extractor.test.js`

**Steps:**
1. 规则识别第一次、关系阶段、礼物、约会、称呼、承诺、重大任务和纪念日。
2. 普通寒暄与重复事件不得永久保存。
3. LLM 候选必须通过事件类型、来源和敏感性校验。
4. 删除 Shared Event 后，日记、主动计划和 Prompt 索引不再引用。

### Task 14: 实现礼物系统

**Objective:** 礼物具有意义、关联事件、展示状态和防刷机制。

**Files:**
- Create: `src/core/gift.js`
- Create: `src/core/gift-policy.js`
- Test: `tests/gift-policy.test.js`
- Modify: `src/main/shared-life-store.js`

**Steps:**
1. 测试用户赠送、凯尔希回赠、事件纪念三种来源。
2. 测试重复礼物关系收益快速衰减。
3. 记录留言、首次收到、关联事件、偏好匹配和展示槽位。
4. 回赠受独立度、爱意和冷却控制，不形成索取循环。

### Task 15: 实现约会生命周期

**Objective:** 支持轻量、主题和现实协同约会的完整状态流。

**Files:**
- Create: `src/core/date-plan.js`
- Create: `src/core/date-reducer.js`
- Test: `tests/date-reducer.test.js`
- Modify: `src/main/shared-life-store.js`

**Steps:**
1. 测试 `invited → negotiating → planned → preparing → active → feedback → completed`。
2. 测试拒绝、改期、中断、续接和取消均不扣关系。
3. 完成后生成一个 Shared Event，并允许形成日记和纪念日候选。
4. 现实协同必须验证授权，不能将计划描述为真实到场。

### Task 16: 实现纪念日与共同时间线

**Objective:** 从关键事件形成可回顾、可关闭的纪念日。

**Files:**
- Create: `src/core/anniversary-policy.js`
- Test: `tests/anniversary-policy.test.js`
- Modify: `src/main/shared-life-store.js`

**Steps:**
1. 测试确定关系日、第一次语音/约会、用户日期和共同大事。
2. 同事件不得生成重复纪念日。
3. 用户可禁用单个纪念日提醒而不删除原事件。
4. 主动回顾遵守冷却与主动总开关。

---

## Phase 5 — 模拟生活、日记与现实授权

### Task 17: 实现有限生活模拟

**Objective:** 提供持续生活感且不编造现实行动、不持续消耗 LLM。

**Files:**
- Create: `src/core/life-simulation.js`
- Test: `tests/life-simulation.test.js`
- Create: `src/main/life-simulation-store.js`

**Steps:**
1. 测试工作、阅读、休息、整理记录、独处和等待共同计划。
2. 状态由时间、精力、情绪、独立度和共同日程决定。
3. 离线仅结算有限关键片段并设置每日上限。
4. 禁止生成访问现实地点、联系真人或完成外部操作的片段。
5. 预留 roomLocation、activityPose、ambientState 等房间投影字段。

### Task 18: 实现凯尔希日记

**Objective:** 把结构化生活片段和共同事件转成可关闭、可删除的短日记。

**Files:**
- Create: `src/main/companion-journal-store.js`
- Create: `src/main/companion-journal-service.js`
- Test: `tests/companion-journal.test.js`

**Steps:**
1. 测试日记索引、原子保存、每日数量上限和 Profile 隔离。
2. 无模型时保留结构化片段；模型生成失败不丢状态。
3. Prompt 明确日记为角色主观记录，不冒充现实行动。
4. 删除源事件时移除或重写引用该事件的日记。

### Task 19: 现实联动授权模型

**Objective:** 对日历、天气、活动、屏幕、任务、媒体状态分别授权。

**Files:**
- Create: `src/core/reality-link-permissions.js`
- Test: `tests/reality-link-permissions.test.js`
- Modify: `src/core/workspace-preferences.js`
- Modify: `src/main/index.js`

**Steps:**
1. 测试永久、本次、禁止三种授权。
2. 测试敏感应用黑名单和访问原因记录。
3. Renderer 不接收原始凭据、屏幕图像或活动标题历史。
4. 未授权/接口失败回退本地模拟，不生成虚假外部结果。

---

## Phase 6 — 卡片式共同空间 UI

### Task 20: 添加“伴侣”Tab

**Objective:** 默认半隐藏展示关系阶段、趋势和当前状态，详细模式显示数值与来源。

**Files:**
- Modify: `src/chat/index.html`
- Modify: `src/chat/app.js`
- Modify: `src/chat/workbench.css`
- Create: `src/chat/companion-panel.js`
- Test: `tests/companion-panel.test.js`

**Steps:**
1. 写 DOM 合同测试覆盖阶段、趋势、心情、精力、生活状态、重要时刻和未完话题。
2. 默认不得渲染精确数值。
3. 高级详细模式才渲染五项恋爱数值和变化来源。
4. 绑定七个表达滑杆、跨模式档和波动模式。
5. 验证设置刷新和 Profile 隔离。

### Task 21: 添加“我们的空间”卡片页面

**Objective:** 建立 Phase A 高完成度共同生活入口。

**Files:**
- Create: `src/chat/shared-space.js`
- Modify: `src/chat/index.html`
- Modify: `src/chat/workbench.css`
- Modify: `src/chat/app.js`
- Test: `tests/shared-space.test.js`

**Steps:**
1. 测试今日生活、共同日程、礼物柜、约会、时间线、日记和一起做入口。
2. 礼物与纪念物显示意义和关联事件，而非加成数字。
3. 约会卡支持继续中断约会。
4. 预留房间投影数据属性，不引入完整房间引擎。
5. 适配 720×500、980×640 和宽屏。

### Task 22: 增加礼物、约会和记忆管理交互

**Objective:** 从工作台真实创建、编辑、删除和回顾共同生活对象。

**Files:**
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/chat/shared-space.js`
- Test: `tests/shared-life-ipc-contract.test.js`

**Steps:**
1. 提供受限 clone-safe IPC，不暴露任意文件访问。
2. 礼物创建需要名称、意义和可选留言。
3. 约会支持邀请、改期、开始、暂停、继续、结束和反馈。
4. 删除关系记忆/事件后即时刷新 UI 和 Prompt 索引。
5. 危险现实联动继续走 Hermes 权限确认。

---

## Phase 7 — E2E 与分发

### Task 23: 伴侣核心完整 E2E

**Objective:** 用真实应用证明恋爱连续性、主动行为、礼物、约会、隔离和删除语义。

**Files:**
- Create: `scripts/companion-core-smoke.mjs`
- Create: `scripts/shared-space-smoke.mjs`
- Output: `artifacts/companion-core-*`

**Steps:**
1. Profile 隔离启动开发版。
2. 触发共同任务、亲密互动和情绪关怀，验证状态来源。
3. 调整各滑杆并比较真实回复差异。
4. 创建礼物并确认出现在空间、后续被提及。
5. 完成约会全生命周期并生成共同事件。
6. 模拟离线后重启，验证有限生活片段和久别重逢。
7. 验证任务模式不含 RP 成人状态。
8. 删除事件后重启，确认不再被引用。

### Task 24: 全回归与发行包验证

**Objective:** 交付开发版、win-unpacked、Portable 和 NSIS 中均可用的伴侣核心。

**Files:**
- Modify if needed: `package.json`
- Output: `dist/`
- Output: `artifacts/*companion-core*`

**Steps:**
1. 运行所有 syntax checks 和 `npm test`，必须全绿。
2. 复测速聊、三栏工作台、语音工具、后台语音、桌宠缩放/拖动、RP 与活动跟踪。
3. 构建一次 `npm run dist`，等待真实退出码。
4. 检查新 Core、Shared Life、日记与 UI 文件进入 ASAR。
5. 分别启动 win-unpacked、Portable、静默安装后的 NSIS，验证关系连续和卡片空间。
6. 记录文件大小、SHA-256，卸载临时安装，清理测试进程。

---

## Validation commands

```bash
node --check src/main/index.js
node --check src/core/relationship-engine.js
node --test tests/relationship-engine.test.js
node --test tests/partner-proactive-policy.test.js
node --test tests/date-reducer.test.js
node --test tests/shared-life-store.test.js
npm test
npm run dist
sha256sum dist/*.exe
```

## Risks and mitigations

- **机械刷数值：** 事件收益衰减、关键事件门槛、多指标阶段判定。
- **占有欲变成骚扰：** 表达强度与主动频率分离，强制冷却和关闭开关。
- **成人状态泄漏：** 默认 RP 物理私有作用域，Prompt Composer 精确测试。
- **模型改变状态：** 模型只提出候选事件，规则引擎裁决。
- **模拟生活造假：** 结构化活动白名单，禁止外部现实行动动词，界面标注模拟记录。
- **旧数据分裂：** 一次性迁移后 Companion Core 成为唯一真相源。
- **删除后继续引用：** 删除时同步清理索引、计划、日记引用和 Prompt 缓存。
- **功能过密：** 首版只做卡片空间；房间数据预留但不实现完整可视化。
- **长时间打包：** 单一后台构建，等待真实退出码，不并行写 dist。

## Completion criteria

- 恋爱关系、复合情绪、模拟生活和恋人主动行为由统一 Companion Core 驱动。
- 用户可调七项表达参数、占有欲表现、跨模式影响和波动模式。
- 礼物、约会、共同事件、日记和卡片空间真实可用并跨重启连续。
- 离线/拒绝无惩罚，成人状态默认不进入任务模式。
- 开发版及三种 Windows 分发形态全部通过真实交互 Smoke。
