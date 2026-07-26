# 凯尔希桌宠动作、后台语音与完整聊天 Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 为现有 Electron 桌宠增加统一动作状态、可持续后台运行的连续语音/主动聊天，并补齐完整聊天的历史与生成控制。

**Architecture:** 以完整聊天 renderer 作为唯一语音会话所有者；窗口隐藏时保留 renderer、麦克风、VAD 和播放状态。Main 进程负责偏好、历史、Agent、TTS、调度和 IPC 验证；桌宠 renderer 只消费经过验证的动作事件。task/RP 历史和记忆继续物理隔离。

**Tech Stack:** Electron、Node.js ESM、原生 `node:test`、MediaRecorder/Web Audio、现有 Faster-Whisper、Hermes Agent、MiniMax TTS、Sprite/Live2D renderer。

**Design:** `docs/specs/2026-07-23-companion-motion-proactive-voice-chat-design.md`

**Repository note:** 当前目录不是 Git 仓库，任务完成点以针对性测试与全量测试代替 commit。

---

### Task 1: 建立统一桌宠动作状态机

**Objective:** 用可测试的纯状态机统一 idle、listening、thinking、speaking、proactive、interaction 和 error 的优先级与恢复。

**Files:**
- Create: `src/core/pet-motion-state.js`
- Create: `tests/pet-motion-state.test.js`

**Step 1: Write failing tests**

覆盖：

```js
const state = createPetMotionState()
assert.equal(state.current, 'idle')
assert.equal(reducePetMotion(state, { type: 'voice.listening' }).current, 'listening')
assert.equal(reducePetMotion({ ...state, current: 'thinking' }, { type: 'voice.speaking' }).current, 'speaking')
assert.equal(reducePetMotion({ ...state, current: 'speaking' }, { type: 'interaction.touch' }).current, 'speaking')
assert.equal(reducePetMotion({ ...state, current: 'error' }, { type: 'motion.reset' }).current, 'idle')
```

同时验证允许状态集合、未知事件不改变状态、error/speaking 优先级。

**Step 2: Verify RED**

Run: `node --test tests/pet-motion-state.test.js`
Expected: FAIL，模块不存在。

**Step 3: Minimal implementation**

导出：

```js
export const PET_MOTIONS = Object.freeze(['idle', 'listening', 'thinking', 'speaking', 'proactive', 'touch', 'feed', 'error'])
export function createPetMotionState() { return { current: 'idle', previous: null } }
export function reducePetMotion(state, event) { /* validated transition */ }
```

动作优先级固定为 `error > speaking > thinking > listening > proactive > touch/feed > idle`。

**Step 4: Verify GREEN**

Run: `node --test tests/pet-motion-state.test.js`
Expected: PASS。

---

### Task 2: 将动作状态接入 Sprite、Live2D 与聊天语音事件

**Objective:** 让倾听、思考、说话和主动提醒在小人身上明显可见，并在完成后可靠恢复。

**Files:**
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/renderer/main.js`
- Modify: `src/renderer/sprite-renderer.js`
- Modify: `src/renderer/live2d-renderer.js`
- Modify: `src/renderer/styles.css`
- Modify: `src/chat/app.js`
- Create: `tests/pet-motion-ipc.test.js`
- Modify: `tests/sprite-renderer.test.js`

**Step 1: Write failing tests**

约束：

- preload 仅暴露 `setPetMotion(state)` 与 `onPetMotion(callback)`。
- Main 只接受 `PET_MOTIONS` 中的字符串并返回 boolean，不返回 Electron 对象。
- Sprite 映射：listening→paw、thinking→work、speaking→wave、proactive→wave、error→stern。
- CSS 存在 `data-motion="listening|thinking|speaking"` 的有限位移动画，不使用全屏 blur/scale。

**Step 2: Verify RED**

Run: `node --test tests/pet-motion-ipc.test.js tests/sprite-renderer.test.js`
Expected: FAIL，IPC 与映射缺失。

**Step 3: Minimal implementation**

Main：

```js
ipcMain.handle('companion:pet-motion:set', (event, payload) => {
  if (!chatWindow || event.sender !== chatWindow.webContents) return false
  if (!PET_MOTIONS.includes(payload?.state)) return false
  mainWindow?.webContents.send('companion:pet-motion', payload.state)
  return true
})
```

Chat：

- `ask()` 前发送 thinking；完成后 speaking；失败发送 error。
- `startListening()` 发送 listening。
- `speak()` 开始/结束同步 speaking 与 listening/idle。

Pet renderer：

- 统一 `renderMotion(state)`；Sprite 调 `play()`，Live2D 调 `play()` 与 `setEmotion()`。
- 待机每 25–45 秒随机执行一次 wave/paw/cuddle，语音或错误状态时不抢占。

**Step 4: Verify GREEN**

Run: `node --test tests/pet-motion-ipc.test.js tests/sprite-renderer.test.js`
Expected: PASS。

---

### Task 3: 增加聊天历史存储并隔离 task/RP

**Objective:** 重开完整聊天后恢复历史，task 与 RP 各自独立、损坏可恢复、写入原子化。

**Files:**
- Create: `src/main/chat-history-store.js`
- Create: `tests/chat-history-store.test.js`
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`

**Step 1: Write failing tests**

覆盖：

```js
await store.append('task', { role: 'user', text: '任务消息' })
await store.append('rp', { role: 'assistant', text: 'RP消息' })
assert.deepEqual((await store.list('task')).map(x => x.text), ['任务消息'])
assert.deepEqual((await store.list('rp')).map(x => x.text), ['RP消息'])
```

并验证：最多 200 条、空文本拒绝、pending 不保存、JSON 损坏恢复、clear 只影响指定模式、临时文件原子替换。

**Step 2: Verify RED**

Run: `node --test tests/chat-history-store.test.js`
Expected: FAIL，store 不存在。

**Step 3: Minimal implementation**

Schema：

```js
{ version: 1, modes: { task: [], rp: [] } }
```

每条记录：

```js
{ id, role, text, timestamp, source, status: 'complete' }
```

Main IPC：`history:list`、`history:append`、`history:clear`。验证发送窗口、mode、role、长度和结构，返回普通 JSON。

**Step 4: Verify GREEN**

Run: `node --test tests/chat-history-store.test.js`
Expected: PASS。

---

### Task 4: 完善完整聊天的历史、停止、重试、复制与清空

**Objective:** 完整聊天成为可持续使用的会话界面，而不是一次性消息面板。

**Files:**
- Modify: `src/chat/index.html`
- Modify: `src/chat/app.js`
- Modify: `src/chat/styles.css`
- Create: `tests/full-chat-controls.test.js`

**Step 1: Write failing tests**

HTML/renderer 契约：

- `#stop-generation`、`#retry-last`、`#clear-history`、`#background-voice` 存在。
- busy 时发送按钮隐藏或转换为停止。
- retry 使用最近用户消息并传 `{ announceUser: false }`。
- clear 只调用当前模式。
- assistant message 带 copy 与 replay 按钮。
- boot 先读取当前模式历史再渲染。

**Step 2: Verify RED**

Run: `node --test tests/full-chat-controls.test.js`
Expected: FAIL，控件和历史逻辑缺失。

**Step 3: Minimal implementation**

- `addMessage()` 接收记录对象并生成消息操作栏。
- 用户/助手完整消息通过 Main IPC 追加历史。
- 停止按钮调用 `cancelAgent()`，移除 pending，恢复 composer。
- 重试最近用户消息，不重复用户气泡。
- 清空使用原生 `<dialog>` 或内联确认区，不使用系统阻塞确认框。
- mode 切换时清空 DOM 后加载对应历史。

**Step 4: Verify GREEN**

Run: `node --test tests/full-chat-controls.test.js`
Expected: PASS。

---

### Task 5: 增加持久化后台语音模式

**Objective:** 用户开启后，完整聊天隐藏时麦克风、VAD、连续对话和 TTS 保持运行。

**Files:**
- Create: `src/main/voice-preferences-store.js`
- Create: `tests/voice-preferences-store.test.js`
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/chat/app.js`
- Modify: `src/chat/index.html`
- Modify: `src/chat/styles.css`
- Modify: `tests/chat-ipc-contract.test.js`

**Step 1: Write failing tests**

覆盖：

- 默认 `backgroundVoice=false`、`ttsEnabled=true`。
- 非 boolean 输入拒绝。
- Profile 本地原子写入与损坏恢复。
- 开启后 `closeChat` 只隐藏且不发送 voice stop。
- 关闭后台语音会 cancel、releaseCapture、stopPlayback。
- preload 不暴露凭据或任意 IPC。

**Step 2: Verify RED**

Run: `node --test tests/voice-preferences-store.test.js tests/chat-ipc-contract.test.js`
Expected: FAIL。

**Step 3: Minimal implementation**

- Main IPC：`voice:preferences:get/set`。
- Chat boot 恢复按钮状态；启用后调用现有 `startCall()`。
- `close`/`minimize` 仅 `closeChat()`；renderer 不 unload，因此语音继续。
- 应用重启且偏好开启时，Main 创建隐藏 chatWindow；renderer boot 自动恢复监听。
- TTS 开关单独持久化。

**Step 4: Verify GREEN**

Run: `node --test tests/voice-preferences-store.test.js tests/chat-ipc-contract.test.js`
Expected: PASS。

---

### Task 6: 托盘和桌宠显示后台麦克风状态并可停止

**Objective:** 后台监听不能不可见，用户可从桌宠和托盘立即停止。

**Files:**
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/renderer/index.html`
- Modify: `src/renderer/main.js`
- Modify: `src/renderer/styles.css`
- Create: `tests/background-voice-indicator.test.js`

**Step 1: Write failing tests**

要求：

- Pet HUD 有 `#background-voice-status`，开启显示麦克风动效，HUD 隐藏后保留轻量状态点。
- Main 转发 `companion:voice:background-state`。
- 托盘包含“停止后台语音”，调用受控关闭逻辑。
- indicator 不泄露录音内容或转写文本。

**Step 2: Verify RED**

Run: `node --test tests/background-voice-indicator.test.js`
Expected: FAIL。

**Step 3: Minimal implementation**

Chat 在开始/停止/异常时报告 `{ enabled, phase }`；Main 更新托盘和转发 Pet。Pet 将动作切为 listening/thinking/speaking，HUD 隐藏时只显示麦克风状态点。

**Step 4: Verify GREEN**

Run: `node --test tests/background-voice-indicator.test.js`
Expected: PASS。

---

### Task 7: 将主动策略升级为自然主动聊天与主动 TTS

**Objective:** 触发条件仍受限，但消息由当前 Agent 结合时间、活动和记忆生成；后台语音开启时主动播报。

**Files:**
- Create: `src/main/proactive-message.js`
- Create: `tests/proactive-message.test.js`
- Modify: `src/main/index.js`
- Modify: `src/chat/app.js`
- Modify: `src/main/proactive-policy.js`（仅在现有策略缺失开关时）

**Step 1: Write failing tests**

覆盖：

- quiet hours、cooldown、daily cap 不满足时不调用 Agent/TTS。
- prompt 只包含时间、有限活动摘要和可见记忆，不包含截图或凭据。
- Agent 失败返回原策略 message。
- 只有 `backgroundVoice && ttsEnabled` 时，Chat renderer 对 proactive 消息调用 speak。
- proactive 消息写入当前模式历史。

**Step 2: Verify RED**

Run: `node --test tests/proactive-message.test.js tests/proactive-policy.test.js`
Expected: FAIL。

**Step 3: Minimal implementation**

导出可注入依赖的函数：

```js
export async function createProactiveMessage({ action, now, activity, memoryContext, runAgent }) {
  try { return await runAgent(/* bounded one-line prompt */) }
  catch { return action.message }
}
```

Main scheduler 先通过现有 policy，再生成消息并发送统一 proactive 事件。Chat 保存历史，按偏好播报；Pet 执行 proactive→speaking 动作。

**Step 4: Verify GREEN**

Run: `node --test tests/proactive-message.test.js tests/proactive-policy.test.js`
Expected: PASS。

---

### Task 8: 增加角色缩放与透明窗口防裁切

**Objective:** 提供 `70%–160%` 的持久化角色缩放，HUD 保持原尺寸，窗口和中部拖动热区同步适配。

**Files:**
- Create: `src/main/pet-scale-store.js`
- Create: `tests/pet-scale.test.js`
- Modify: `src/main/window-config.js`
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/renderer/index.html`
- Modify: `src/renderer/main.js`
- Modify: `src/renderer/styles.css`

**TDD cycle:**

1. 红测覆盖 clamp `0.7..1.6`、0.1 步进、损坏恢复、结构化克隆安全 IPC、窗口 workArea clamp、角色/光环/拖动区同步 scale 和 HUD 不缩放。
2. Run: `node --test tests/pet-scale.test.js`，确认因功能缺失失败。
3. 实现 `－ / 百分比 / ＋` 控件、Main get/set IPC、Profile 持久化和 BrowserWindow 底部锚定 resize。
4. Run: `node --test tests/pet-scale.test.js`，Expected: PASS。
5. Electron 中依次验证 70%、100%、160% 无裁切，角色中部仍可原生拖动。

---

### Task 9: Electron 端到端验收与回归

**Objective:** 用真实运行结果证明后台麦克风、Agent、MiniMax TTS、动作和完整聊天共同工作。

**Files:**
- Create: `scripts/full-chat-background-voice-smoke.mjs`
- Modify: `scripts/mini-chat-smoke.mjs`（仅补回归断言）
- Create: `artifacts/full-chat-background-voice-smoke.json`
- Create: `artifacts/full-chat-complete.png`
- Create: `artifacts/pet-speaking-motion.png`

**Step 1: Syntax and targeted tests**

Run:

```bash
node --check src/main/index.js
node --check src/chat/app.js
node --check src/renderer/main.js
node --test tests/pet-motion-state.test.js tests/chat-history-store.test.js tests/voice-preferences-store.test.js tests/full-chat-controls.test.js tests/proactive-message.test.js
```

Expected: PASS。

**Step 2: Restart final Electron source**

```bash
taskkill.exe /F /IM electron.exe >/dev/null 2>&1 || true
./node_modules/electron/dist/electron.exe . --remote-debugging-port=9333
```

**Step 3: Full chat UI smoke**

验证：历史恢复、task/RP 切换、停止、重试、复制、清空、后台语音和 TTS 独立开关；截图不裁切。

**Step 4: Real voice smoke**

- 开启后台语音并隐藏聊天窗口。
- 使用真实已知语音输入或现有语音测试素材通过麦克风/虚拟输入链路。
- 等待 VAD 停顿提交、Faster-Whisper 转写、真实 Agent 回复、MiniMax 音频生成与播放。
- 记录 Pet motion 序列至少包含 listening→thinking→speaking。
- 重新显示聊天窗口，确认历史与 voice active 状态保持。

**Step 5: Existing feature regression**

Run: `node scripts/mini-chat-smoke.mjs`
Expected: `avatarToggleVerified=true`、`responseVerified=true`、`petCenterDragZoneVerified=true`、`hudHiddenVerified=true`。

**Step 6: Full suite**

Run: `npm run check`
Expected: 全部 PASS，基线高于当前 99 tests。

**Step 7: Visual review**

检查完整聊天和桌宠截图：动作明显、麦克风状态明确、控件无裁切、透明窗口无黑块/GPU 异常。

---

## Risks and mitigations

1. **隐藏 BrowserWindow 后 Chromium 节流计时器。** 对 chatWindow 设置合适的 `backgroundThrottling: false`，只用于语音窗口；验证 CPU 占用与 VAD 时间。
2. **应用重启自动启用麦克风。** 仅在用户已显式开启并持久化时恢复；托盘和桌宠始终显示状态并可停止。
3. **主动聊天消耗模型额度。** 继续使用 cooldown/daily cap；每次只生成一句，失败回退本地文案。
4. **Sprite 动作抢占语音动作。** 使用统一优先级状态机，待机计时器不得覆盖 speaking/thinking/error。
5. **task/RP 历史串线。** 所有历史 IPC 强制验证 mode；切换时重新读取对应模式。
6. **窗口隐藏导致音频 autoplay 失败。** 首次开启来自用户按键；重启恢复路径需 Electron 实测，失败时显示“点击恢复语音”而不是假称已开启。
7. **取消请求留下 pending。** 所有 ask/vision/voice 路径在 `finally` 恢复 busy；AbortError 单独处理。

## Completion checklist

- [ ] 所有新行为先红后绿。
- [ ] Sprite 与 Live2D 动作状态一致。
- [ ] 后台语音隐藏窗口后真实连续运行。
- [ ] 主动消息受 quiet hours/cooldown/daily cap 限制。
- [ ] 完整聊天历史和控制项可用。
- [ ] task/RP 历史及记忆隔离未破坏。
- [ ] 速聊、HUD 隐藏和角色中部拖动回归通过。
- [ ] 全量测试、真实语音、真实 Agent、真实 TTS 和截图均通过。
