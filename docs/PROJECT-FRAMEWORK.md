# Kaltsit Companion 完整项目框架

> 整理依据：历史会话 `20260726_204820_063250`、当前代码、测试和三份设计规格。
> 项目路径：`D:\ai\kaltsit-companion`
> 当前版本：`0.2.0`
> 技术栈：Electron 43 + Node.js ESM + Vanilla HTML/CSS/JS + `node:test`

---

## 1. 项目定位

Kaltsit Companion 是一个 Windows 独立 AI 桌宠与伴侣工作台。Hermes 关闭后，桌宠、养成、本地记忆、语音与主动陪伴等本地能力仍可运行；Hermes 在线时，通过回环 API 和 Bridge 获得完整 Agent 工具、任务状态、Skills、长期记忆及 QQ 通道。

产品分为三个表面：

| 表面 | 职责 | 关键边界 |
|---|---|---|
| 桌宠主窗口 | 角色展示、动作、信赖状态、触摸、补给、缩放、入口 | 不显示复杂 Agent 过程，不暴露凭据 |
| 速聊 | 低延迟短对话、模式切换、打开完整对话 | 短上下文，不承载文件和复杂工具过程 |
| 完整对话工作台 | 持久会话、Agent 工具、语音、记忆、RP、设置 | 真实工具执行必须经过 Hermes，不得用文字冒充结果 |

规划中的第四表面是“伴侣 / 我们的空间”：承载恋爱关系、复合情绪、模拟生活、礼物、约会、共同事件和日记。

---

## 2. 总体架构

```text
┌──────────────────────────────── Windows Electron App ────────────────────────────────┐
│                                                                                       │
│  ┌──────────────┐   ┌────────────────┐   ┌────────────────────────────────────────┐  │
│  │ 桌宠主窗口    │   │ 速聊 Mini Chat │   │ 完整对话 Agent Workbench              │  │
│  │ Sprite/Live2D│   │ 短上下文/低延迟 │   │ 三栏/会话/工具卡/语音/RP/设置         │  │
│  └──────┬───────┘   └────────┬───────┘   └──────────────────┬─────────────────────┘  │
│         │                    │                               │                        │
│         └────────────────────┴──────── preload 受限 IPC ─────┘                        │
│                                      │                                                │
│                           ┌──────────▼──────────┐                                     │
│                           │ Electron Main       │                                     │
│                           │ 窗口/路由/权限/存储 │                                     │
│                           └──────┬──────┬───────┘                                     │
│                                  │      │                                             │
│                 ┌────────────────┘      └─────────────────┐                           │
│                 ▼                                         ▼                           │
│       本地能力：ASR/TTS/Ollama/记忆               Hermes Agent / RP Bridge            │
│       活动感知/Timemap/养成/主动行为              工具/SSE/Skills/QQ/远程服务          │
└───────────────────────────────────────────────────────────────────────────────────────┘

规划中的 Companion Core：
聊天/语音/触摸/任务/礼物/约会/离线结算
→ Companion Event
→ Relationship / Emotion / Life / Proactive Engines
→ Prompt / TTS / Motion / Shared Space
```

### 2.1 进程职责

| 层 | 目录 | 职责 |
|---|---|---|
| Main Process | `src/main/` | 创建窗口、持有凭据、Agent/RP/语音路由、权限预检、原子存储、Bridge、系统能力 |
| Preload | `src/preload/index.cjs` | 暴露 clone-safe 的受限 IPC；不暴露 Node、文件系统和密钥 |
| Domain/Core | `src/core/` | 纯函数状态机、规范化、策略、权限、偏好和领域规则 |
| Desktop Renderer | `src/renderer/` | Sprite/Live2D、HUD、动作、缩放、拖动、桌宠交互 |
| Mini Chat | `src/mini-chat/` | 悬浮球与横向速聊条，普通聊天和工作台入口 |
| Full Chat | `src/chat/` | 三栏工作台、持久会话、Markdown、工具卡、语音和全量设置 |
| Hermes Integration | `integrations/hermes/` | 桌面插件与 Dashboard/Backend Bridge 集成 |

---

## 3. 现有功能模块

### 3.1 Agent 与工具执行

核心文件：

- `src/main/hermes-agent-client.js`：Hermes API、SSE 和结构化 run 生命周期客户端。
- `src/core/agent-stream-events.js`：将供应商事件归一化为文本及工具生命周期事件。
- `src/chat/tool-card.js`：工具卡状态 reducer、耗时和重试可见性。
- `src/core/tool-permissions.js`：权限档、类别覆盖、路径/域名白名单和安全摘要。
- `src/main/index.js`：主进程预检、请求转发、取消和窗口定向事件分发。

数据流：

```text
用户文字/语音
→ Main 权限预检
→ Hermes run/chat SSE
→ Agent event normalization
→ chat renderer 文本增量 + tool cards
→ 最终回复
```

安全边界：

- 客户端权限不能绕过 Hermes 工具层安全确认。
- 工具卡仅展示有限非敏感摘要。
- 凭据只在 Main 进程读取。
- 取消请求时同步停止当前 Hermes run；已经发生的副作用不能伪装成已撤销。

### 3.2 三栏完整对话工作台

核心文件：

- `src/chat/index.html`
- `src/chat/app.js`
- `src/chat/workbench.css`
- `src/chat/styles.css`
- `src/chat/markdown.js`
- `src/main/chat-session-store.js`
- `src/core/chat-session.js`

信息架构：

1. 左栏：会话、模式、任务、附件、记忆、预设。
2. 中栏：消息、Markdown、工具卡、Composer、停止/重试/复制/重播。
3. 右栏：运行、语音、记忆、主动、自定义。

会话能力：新建、重命名、搜索、收藏、归档、删除、导出；任务与 RP 历史隔离；pending、原始音频和秘密不落盘。

### 3.3 速聊

核心文件：

- `src/mini-chat/index.html`
- `src/mini-chat/main.js`
- `src/mini-chat/styles.css`
- `src/main/mini-window-config.js`

交互：

- 折叠为约 76×76 的头像悬浮球。
- 展开为横向毛玻璃速聊条。
- 整球、点阵握柄与空白区域可拖动；输入与按钮保持交互。
- 保留当前位置、限制在当前显示器工作区、靠屏幕边缘自动换侧。
- 普通短聊天优先低延迟路由；复杂操作转 Hermes。

### 3.4 连续语音与语音 Agent

核心文件：

- `src/core/voice-session.js`：聆听/思考/朗读/插话状态机。
- `src/core/audio-turn.js`：VAD 与停顿提交。
- `src/core/microphone.js`：物理麦克风选择。
- `src/main/persistent-transcriber.js`：持久 Faster-Whisper worker。
- `src/main/voice-backend.js`：音频校验、ASR 与 TTS 调度。
- `src/main/realtime-session-broker.js`：Realtime Mini 临时会话与凭据池轮换。
- `src/main/voice-agent-router.js`：本地闲聊、Hermes Agent、RP 的路由。
- `src/main/ollama-voice-client.js`：低延迟本地聊天。
- `src/main/minimax-speech-stream.js`：MiniMax 流式 TTS。
- `src/main/realtime-config.js`、`src/main/credential-pool.js`：安全配置与凭据故障轮换。
- `scripts/transcribe_worker.py`、`scripts/transcribe_audio.py`：Faster-Whisper Python 端。

当前语音链：

```text
MediaRecorder + 本地 VAD
→ Faster-Whisper Small（Base 为降级）
→ 普通闲聊：本地 Ollama / Realtime 路径
→ 复杂操作：Hermes Agent
→ RP：RP Bridge（成年确认门控）
→ MiniMax 克隆音色 TTS
→ Edge TTS 降级
→ Live2D 口型 / Sprite speaking 动作
```

后台语音由完整聊天 renderer 持有。窗口关闭时实际隐藏而非销毁，避免创建第二个麦克风 owner 和重复提交。

### 3.5 RP

核心文件：

- `src/main/rp-bridge-client.js`
- `src/core/rp-preset-merge.js`
- `src/core/workspace-preferences.js`

约束：

- 未成年确认时拒绝 RP 请求。
- 默认模型 `MiniMax-M2.7`。
- 允许模型：`MiniMax-M2.7`、`gpt-5.5`、`gpt-5.6-sol`。
- 参数档只允许 `creative`、`balanced`、`precise`、`nsfw_raw`。
- 世界书多选规范字段为 `worldbook_presets`，兼容迁移旧 `worldbook_preset`。
- 配置预设多选按顺序合并：主动性取最高、世界书去重、叙事/模型/参数以后项覆盖。
- RP 私有记忆与任务私有记忆物理隔离。

### 3.6 记忆与上下文

核心文件：

- `src/main/memory-store.js`：本地原子 JSON、去重、中文 n-gram 检索、置信度、过期和上限。
- `src/main/memory-hub-client.js`：共享 Memory Hub 查询。
- `src/main/session-memory-import.js`：从 Hermes 会话提炼持久事实。
- `src/main/conversation-context.js`：任务/RP 上下文组装与裁剪。

作用域：

| 作用域 | 用途 |
|---|---|
| `shared` | 跨模式稳定事实 |
| `desktop-task` | 任务/日常私有记忆 |
| `desktop-rp` | RP 私有记忆 |

默认规则：共享核心始终可见；任务和 RP 私有记忆不相互泄漏；原始音频和截图不作为长期记忆保存。

### 3.7 主动陪伴、Timemap 与活动感知

核心文件：

- `src/core/proactive-policy.js`
- `src/core/proactive-preferences.js`
- `src/main/proactive-store.js`
- `src/main/timemap-store.js`
- `src/main/activity-tracker.js`
- `scripts/active_window.py`

能力：静默时间、冷却、每日上限、最近用户活动判断、活跃小时学习、自动看屏间隔、主动文本和主动朗读分离。活动数据进入系统前做隐私过滤；不会因后台语音自动扩大看屏权限。

### 3.8 桌宠动作、养成与渲染

核心文件：

- `src/core/bond-state.js`、`src/core/progression.js`、`src/main/bond-store.js`
- `src/core/pet-motion-state.js`、`src/core/pet-scale.js`
- `src/renderer/main.js`、`src/renderer/sprite-renderer.js`
- `src/renderer/live2d-renderer.js`、`src/main/live2d-validator.js`
- `src/main/window-config.js`

动作优先级：

```text
error > speaking > thinking > listening > proactive > interaction > idle
```

渲染策略：

- Sprite 和 Live2D 共用语义动作状态。
- Live2D 缺少 Cubism Core 或模型无效时自动回退 Sprite。
- Sprite 图集逐动作等比裁切，不拉伸、不串入相邻图格。
- 角色缩放范围 30%–160%，透明原生窗口随缩放自适应，脚底锚定。
- 避免全屏 `scale + blur + drop-shadow` 的 GPU OOM 组合。

---

## 4. Planned Companion Core（已批准，尚未实现）

伴侣核心的目标是把旧 `BondStore`、Timemap mood/energy 和主动行为收敛为一个事件驱动的领域真相源。

### 4.1 领域管线

```text
CompanionEvent 标准化
├─ Relationship Engine：好感、爱意、依赖、欲望、占有欲、安全感、界限感
├─ Emotion Engine：valence、arousal、security、fatigue，随时间衰减
├─ Life Simulation Engine：工作、阅读、休息、整理、独处、共同计划
├─ Proactive Partner Engine：日常恋人、高亲密、情绪陪伴、防重复
└─ Prompt/Presentation：文本、TTS、表情、动作、共同空间
```

### 4.2 关键领域对象

- `Companion Event`：可验证、可去重、带来源和作用域的互动事实。
- `Relationship State`：长期关系状态及关系阶段。
- `Expression Profile`：独立度、亲密度、主动度、占有欲表现、日常黏度、亲密表达、情绪关怀。
- `Emotion State`：会衰减的短期复合情绪。
- `Shared Life`：共同日程、未完话题、礼物、约会、纪念日、共同时间线。
- `Companion Journal`：本地可删除的主观记录，不冒充现实行动。
- `Shared Space`：卡片式共同空间；未来可视化房间只是投影层。

### 4.3 关系和隐私边界

- 关系波动模式：`growth-only`、`gentle-fluctuation`、`realistic`。
- 跨模式影响：`isolated`、`subtle`、`visible`、`shared`。
- 离线、不回复、关闭应用、拒绝互动/亲密、关闭成人模式均不扣值。
- 欲望和成人关系默认只保存及注入 RP 私有作用域。
- LLM 只能提出候选事件，不能直接修改关系数值。
- 不以生病、自残、离开、惩罚或降好感威胁用户。

### 4.4 Planned 文件与阶段

详细 24 项计划见：`.hermes/plans/2026-07-26_223000-ai-companion-core.md`。

| 阶段 | 计划模块 | 主要 Planned 文件 |
|---|---|---|
| Phase 1 | Event、Relationship、Emotion、Store、旧数据迁移 | `src/core/companion-event.js`、`relationship-engine.js`、`emotion-engine.js`、`src/main/companion-core-store.js` |
| Phase 2 | 表达 Profile、Prompt、TTS/表情/动作一致性 | `companion-expression-profile.js`、`companion-prompt-composer.js`、`companion-presentation.js` |
| Phase 3 | 恋人主动、重逢、未完话题、防重复 | `partner-proactive-event.js`、`partner-proactive-policy.js`、`reunion-policy.js` |
| Phase 4 | Shared Life、礼物、约会、纪念日 | `shared-life-store.js`、`gift-policy.js`、`date-reducer.js`、`anniversary-policy.js` |
| Phase 5 | 模拟生活、日记、现实授权 | `life-simulation.js`、`companion-journal-service.js`、`reality-link-permissions.js` |
| Phase 6 | “伴侣”与“我们的空间”卡片 UI | `src/chat/companion-panel.js`、`src/chat/shared-space.js`、受限 IPC |
| Phase 7 | Companion E2E、打包与三形态验收 | `scripts/companion-core-smoke.mjs`、`shared-space-smoke.mjs` |

---

## 5. 数据与 Profile 隔离

默认数据根：

```text
%APPDATA%\kaltsit-companion\
```

多 Profile：

```text
%APPDATA%\kaltsit-companion\profiles\<profile>\
```

现有/已定义数据：

```text
bond-state.json
memory.json
proactive-state.json
workspace-preferences.json
聊天会话与窗口状态文件
```

Companion Core 规划数据：

```text
companion-core.json
companion-events.jsonl        # 或等价有界事件日志
shared-life.json
companion-journal.json
room-state.json               # Phase B 投影
```

存储规则：原子写入、损坏文件备份、版本化 schema、有界记录、Profile 隔离、clone-safe IPC、敏感字段过滤。

---

## 6. 外部集成

### 6.1 Hermes Agent

- API：`http://127.0.0.1:8642`
- 随机 Key：由 `%LOCALAPPDATA%\hermes\.env` 提供，仅 Main 进程读取。
- 桌宠 Bridge：每 Profile 独立回环端口和随机令牌，只传任务状态，不传消息正文、工具参数或文件内容。
- 集成代码：`integrations/hermes/desktop/`、`integrations/hermes/dashboard/`、`integrations/hermes/backend/`。

### 6.2 RP Bridge

- 通过配置的 `COMPANION_RP_ENDPOINT` 连接外部 RP 服务。
- 必须通过成年确认；模式、参数和世界书受白名单及合并规则约束。

### 6.3 语音供应链

- ASR：本地 Faster-Whisper Small，Base 降级。
- 低延迟聊天：本地 Ollama 或 Realtime 路径。
- TTS：MiniMax 克隆音色，Edge TTS 降级。
- API Key 不进入 Renderer、日志、截图或工具卡。

### 6.4 QQ

QQ 复用 Hermes Gateway 官方 QQBot；桌宠只显示真实配置状态，不在无凭据时伪装在线。

---

## 7. 目录结构

```text
kaltsit-companion/
├─ package.json                         Electron、测试、打包配置
├─ README.md                            v0.2 使用与分发说明
├─ CONTEXT.md                           Companion Core 领域词汇
├─ docs/
│  ├─ PROJECT-FRAMEWORK.md              本文档
│  └─ specs/                            已确认设计规格
├─ .hermes/plans/                       实施计划
├─ src/
│  ├─ main/                             Electron 主进程与系统适配器
│  ├─ preload/index.cjs                 安全 IPC seam
│  ├─ core/                             纯领域与状态机
│  ├─ renderer/                         桌宠窗口
│  ├─ mini-chat/                        速聊窗口
│  └─ chat/                             完整 Agent 工作台
├─ integrations/hermes/                 Hermes 插件与 Dashboard 集成
├─ scripts/                             ASR、E2E、诊断、Live2D 制作脚本
├─ tests/                               node:test 单元/合同/集成测试
├─ assets/
│  ├─ live2d/                           Live2D 制作、规格与模型资产
│  └─ ...                               图标、Sprite、UI 资源
├─ models/faster-whisper/               Small/Base 本地 ASR 模型
├─ artifacts/                           Smoke 截图和报告（忽略提交）
└─ dist/                                win-unpacked、Portable、NSIS（忽略提交）
```

---

## 8. 测试、Smoke 与分发

### 8.1 自动测试

测试目录覆盖：

- Agent SSE、run 生命周期、取消和安全错误；
- 工具卡、权限预检、路径/域名白名单；
- 三栏工作台、会话、Markdown 和 Profile 设置；
- 麦克风、VAD、ASR、Realtime、Ollama、MiniMax/Edge TTS；
- RP 成年门控、模型白名单和多预设合并；
- 记忆、活动感知、Timemap、主动行为；
- Sprite/Live2D、动作、缩放、拖动和窗口边界；
- Bridge、养成和原子存储。

常用命令：

```bash
npm test
npm run check
npm run dev
npm run dist
```

### 8.2 现有 Smoke 脚本

- `scripts/mini-chat-smoke.mjs`
- `scripts/full-chat-tool-smoke.mjs`
- `scripts/distribution-workbench-smoke.mjs`
- `scripts/proactive-voice-smoke.mjs`
- `scripts/asr-control-smoke.mjs`
- `scripts/companion-enhancements-smoke.mjs`
- `scripts/microphone-ui-smoke.mjs`
- `scripts/memory-hub-smoke.mjs`
- `scripts/e2e-bridge-client.mjs`

### 8.3 Windows 产物

```text
dist\Kaltsit-Companion-0.2.0-x64-Portable.exe
dist\Kaltsit-Companion-0.2.0-x64-Setup.exe
dist\win-unpacked\
```

打包前应设置国内镜像：

```bash
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
export ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
```

发行验收必须分别验证开发版、`win-unpacked`、Portable 和 NSIS 安装版，并记录文件大小与 SHA-256。

---

## 9. 当前完成度（2026-07-26）

| 模块 | 状态 | 说明 |
|---|---|---|
| 桌宠 Sprite/Live2D、动作、口型、缩放、拖动 | ✅ 已实现 | Live2D 可降级 Sprite |
| 速聊悬浮球与横向展开 | ✅ 已实现 | 与完整聊天分离 |
| 三栏完整 Agent 工作台 | ✅ 基础已实现 | 会话、工具卡、设置、响应式布局已落地 |
| Hermes SSE / run / 工具权限 | ✅ 已实现 | 测试已覆盖 |
| 连续语音、本地聊天、Hermes 路由、TTS | ✅ 主链已实现 | 真人麦克风和发行包仍需持续实机回归 |
| RP Bridge、多世界书/多配置预设 | ✅ 已实现 | 成年门控和白名单已覆盖 |
| 记忆、Timemap、主动行为、活动感知 | ✅ 已实现 | 尚未统一到新 Companion Core |
| Companion Core | ⏳ 仅设计与计划 | 24 项任务尚未开始编码 |
| “伴侣 / 我们的空间”、礼物、约会、日记 | ⏳ 仅设计与计划 | 属于 Companion Core Phase 4–6 |
| 最新 Companion Core 发行包 | ❌ 未构建 | 应在 Phase 7 完成 |

当前仓库基线提交：`049b3fb chore: baseline companion workbench`。当前工作树在生成本文档前为干净状态。

---

## 10. 后续实施顺序

1. 先完成 Companion Event、Relationship、Emotion 三个纯领域模块及测试。
2. 建立 `CompanionCoreStore`，迁移旧 Bond/Timemap/Proactive 数据，使其成为唯一关系与情绪真相源。
3. 接入 Prompt、TTS、表情和动作，先证明真实对话行为有明显差异。
4. 实现恋人主动、防重复、久别重逢和未完话题。
5. 实现 Shared Life、礼物、约会、共同事件和纪念日。
6. 实现有限模拟生活、日记与按能力授权的现实联动。
7. 增加“伴侣”和“我们的空间”UI 与受限 IPC。
8. 运行全回归和真实 E2E，最后一次性构建并验收 Windows 三种分发形态。

实施时遵循：测试先行、每个模块保持深接口、Main 持有副作用与凭据、Core 保持纯函数、Renderer 只通过受限 IPC 使用能力。

---

## 11. 关键设计文档索引

- `README.md`：现有 v0.2 功能、使用、隐私和分发。
- `CONTEXT.md`：Companion Core 领域词汇。
- `docs/specs/2026-07-23-companion-motion-proactive-voice-chat-design.md`：动作、后台语音、完整聊天基础设计。
- `docs/specs/2026-07-26-full-chat-agent-workbench-design.md`：三栏 Agent 工作台设计。
- `docs/specs/2026-07-26-ai-companion-core-design.md`：伴侣核心完整设计。
- `.hermes/plans/2026-07-26_223000-ai-companion-core.md`：24 项、7 阶段实施计划。
- 历史会话：@session:default/20260726_204820_063250
