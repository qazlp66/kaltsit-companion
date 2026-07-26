# 桌宠动作、主动语音、完整聊天与缩放实施报告

## Status

DONE

## 实现内容

- 统一桌宠动作状态：idle、listening、thinking、speaking、proactive、touch、feed、error。
- Sprite/Live2D 共用动作映射；Sprite 实机聆听动作验证为 `paw`。
- 后台语音显式开关；开启后聊天窗口隐藏时继续运行；VAD 停顿自动发送；状态同步到桌宠；可一键关闭。
- 主动消息在原 quiet-hours/cooldown/daily-cap 策略后调用模型生成自然短句，失败回退原提示；仅在后台语音和 TTS 均开启时主动播报。
- task/RP 独立本地历史，最多 200 条；支持停止、重试、复制、单条重播、双击确认清空。
- 角色缩放 30%–160%，步进 10%，百分比按钮重置 100%，按 Profile 的 localStorage 分区持久化。
- 角色/光环/中部拖动区共用底部锚定缩放层；缩小时拖动区随角色向下移动。
- 30%–40% 使用微型 HUD，50%–70% 使用紧凑 HUD；原生透明窗口最低自适应到 280×360。
- preload 仅暴露受控 IPC；主进程校验 sender/payload；返回 boolean/普通 JSON。

## 主要新增/修改文件

- `src/core/pet-motion-state.js`
- `src/core/pet-scale.js`
- `src/main/index.js`
- `src/preload/index.cjs`
- `src/renderer/index.html`
- `src/renderer/main.js`
- `src/renderer/styles.css`
- `src/chat/index.html`
- `src/chat/app.js`
- `src/chat/styles.css`
- `tests/companion-enhancements.test.js`
- `scripts/companion-enhancements-smoke.mjs`

## RED / GREEN

- RED: `node --test tests/companion-enhancements.test.js` → exit 1，3 项缺失契约失败。
- GREEN: 同命令 → 3/3 通过。
- 全量：`npm run check` → 102/102 通过。

## Electron smoke

- 基线窗口：360×540，100%。
- 30%：280×360；微型 HUD 全部在视口内；拖动区 42×51，中心由窗口高度 52.6% 下移至 78.3%，实际命中 `pet-drag-zone`。
- 130%：426×648；角色完整；拖动区从 140×170 同步到 182×221；HUD 高度保持 58。
- 后台语音：开启后状态“正在聆听 / 请说话，停顿后自动发送”，关闭后恢复“开始通话”。
- 动作联动：后台语音 listening → Sprite `paw`，通过。
- 完整聊天控件：后台语音、停止生成、重试、清空、TTS、复制、重播均存在。
- 现有速聊/HUD/中部拖动回归：`scripts/mini-chat-smoke.mjs` 通过。

## 证据

- `artifacts/companion-enhancements-smoke.json`
- `artifacts/pet-scale-130.png`
- `artifacts/full-chat-enhanced.png`
- `artifacts/mini-chat-smoke.json`

## 限制

- 自动 smoke 验证了真实麦克风流进入 listening 与关闭释放，但没有自动播放人声并验证一整轮 ASR 文本内容；原有 VAD/Faster-Whisper/TTS 单元及历史 Electron 麦克风 smoke 仍通过。
- “停止生成”只在请求 busy 时显示，静止截图中不会占位。
