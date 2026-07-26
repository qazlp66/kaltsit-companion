# 凯尔希桌宠动作、后台语音与完整聊天设计

日期：2026-07-23
状态：已获用户口头批准，待书面复核

## 1. 目标

在不改变 task/RP 后端隔离、Memory Hub 权限边界和现有 MiniMax/Faster-Whisper 语音链路的前提下，完成三项能力：

1. 桌宠在待机、倾听、思考、说话、主动提醒和交互时呈现明显且一致的动作。
2. 增加显式“后台语音”开关；开启后完整聊天窗口隐藏时仍持续监听麦克风，停顿后自动对话并用凯尔希音色播报。
3. 完善完整聊天的会话历史、停止、重试、复制、清空、状态恢复及 task/RP 独立记录。

## 2. 范围

### 包含

- Sprite 与 Live2D 共用动作状态。
- 后台连续语音、主动聊天、主动 TTS。
- 后台麦克风的明显状态、托盘停止入口和完整聊天开关。
- 每 Profile、每模式独立的本地聊天历史。
- 停止生成、重新生成、复制、清空当前模式会话。
- 真实 Electron、ASR、LLM、TTS 和动作联动验证。

### 不包含

- 文件上传、富文本编辑器或多媒体附件。
- 新语音供应商或新的远程服务。
- 绕过成年确认或合并 task/RP 记忆。
- 默认扩大自动看屏权限。

## 3. 架构选择

采用“完整聊天 renderer 作为唯一语音会话所有者”的方案：

```text
后台语音按钮
  -> 聊天 renderer 启动/保持 MediaRecorder + VAD
  -> preload 受控 IPC
  -> main 进程 ASR / Agent / TTS
  -> chat renderer 播放音频
  -> mainWindow 接收动作与口型事件
```

完整聊天关闭时仅隐藏 BrowserWindow，不销毁 renderer；后台语音继续。桌宠按钮和托盘可重新显示同一窗口与同一语音状态。

不创建第二个隐藏语音 renderer，避免双麦克风、双请求和重复播报。

## 4. 动作系统

### 状态

```text
idle -> listening -> thinking -> speaking -> listening
idle -> proactive -> speaking -> idle
idle -> touch/feed/error -> idle
```

优先级：`error > speaking > thinking > listening > proactive > interaction > idle`。

### 映射

| 状态 | Sprite | Live2D | UI |
|---|---|---|---|
| idle | 呼吸/眨眼/轻摆随机循环 | Idle motion + eye tracking | 无气泡 |
| listening | 轻微前倾或 paw | touch/idle motion | 麦克风状态 |
| thinking | work | work/idle motion | “正在思考” |
| speaking | wave 与轻微说话起伏 | motion + lip sync | 回复气泡 |
| proactive | wave | wave/tapbody | 主动消息气泡 |
| touch | heart/paw | touch/flickhead | 亲密度气泡 |
| feed | drink | touch/idle | 补给气泡 |
| error | stern | stern/idle | 错误气泡 |

Sprite 保留现有图集比例，动作通过帧切换与受限 CSS 位移/缩放组合实现，不使用全屏 blur、scale 或重滤镜。

## 5. 后台语音与主动聊天

### 后台语音

- 完整聊天提供独立开关。
- 开启后持续监听麦克风，VAD 检测到说话后在停顿时提交。
- 隐藏/关闭完整聊天窗口不停止会话。
- 关闭后台语音、托盘“停止后台语音”或退出应用时释放麦克风、取消请求并停止播放。
- 状态写入 Profile 本地配置；应用重启时恢复启用状态并显示明确麦克风状态。
- 麦克风权限仍只授予完整聊天 webContents。

### 主动聊天

- 继续使用现有 quiet hours、cooldown、daily cap 和系统空闲判断。
- 策略触发后，调用当前模式对应 Agent 生成一句自然短消息；注入时间、有限活动摘要和可见记忆，不发送屏幕原图。
- Agent 失败时使用策略本地文案。
- 消息同时进入桌宠气泡和当前模式聊天历史。
- 后台语音开启且 TTS 开启时自动播报；否则只显示文字。

### 主动语音

- 使用现有 MiniMax TTS，失败时沿用 Edge fallback。
- 播放期间发出 lip-sync 和 speaking 动作事件。
- 用户开始说话时停止播放并取消当前回答，进入 barge-in。

## 6. 完整聊天

### 历史

- 新增原子写入的 Profile 本地历史存储。
- `task` 与 `rp` 分开保存。
- 每种模式最多保留 200 条，保存 role、text、timestamp、source、status。
- 不保存 pending 占位或原始音频。

### 控件

- 发送键在生成期间切换为“停止”。
- “重新生成”重发最近一条用户消息，不重复插入用户气泡。
- 每条助手消息提供复制和单条语音重播。
- “清空会话”只清空当前模式历史，并要求二次确认。
- “后台语音”与“TTS 播报”分离。
- task/RP 切换时切换对应历史，不混合记录。

### 错误恢复

- 取消、超时、ASR、LLM、TTS 失败均清除 pending/busy 状态。
- AbortError 不显示成普通失败，但保留可重试入口。
- 后台语音异常后停止录音并显示恢复按钮，不自动无限重试。

## 7. 小人缩放

- 桌宠 HUD 增加 `－ / 100% / ＋` 控件，并支持重置为 100%。
- 缩放范围 `70%–160%`，每次变化 `10%`，按 Profile 持久化。
- 只缩放角色、光环和角色中部拖动热区；状态卡、信赖卡、操作按钮和恢复入口保持原尺寸。
- Main 进程根据缩放值扩展或收缩透明 BrowserWindow，保持角色脚底锚点稳定并限制在当前显示器 workArea，避免放大裁切。
- 缩放后的拖动热区继续位于角色身体中部；HUD 隐藏时缩放按钮隐藏，但当前比例继续生效。
- preload 仅暴露受控的 get/set scale IPC，Main 验证有限数字并返回普通 JSON。

## 8. 安全与隐私

- Renderer 不获得 API Key、Token、文件系统或任意 IPC。
- 后台麦克风始终有可见状态和托盘停止入口。
- 自动看屏仍保持原有显式 opt-in，不因后台语音开启而自动启用。
- task 使用 `shared + desktop-task`；RP 使用 `shared + desktop-rp`，保持隔离。
- 主动消息也遵守当前模式和成年确认门控。

## 9. 测试与验收

### 自动测试

- 动作状态优先级、超时恢复、随机待机边界。
- 聊天历史按 Profile/模式隔离、限制、原子写入和损坏恢复。
- 后台语音状态恢复、关闭释放、隐藏窗口不中断。
- 停止、重试、复制、清空及 task/RP 历史切换。
- 主动策略 quiet hours、cooldown、daily cap 与 TTS 门控。

### Electron 验收

1. 打开后台语音，隐藏完整聊天。
2. 真实麦克风输入一句话，停顿后自动转写并获得真实 Agent 回复。
3. 播放 MiniMax 音频，桌宠依次显示 listening、thinking、speaking 动作与口型。
4. 重新打开完整聊天，历史和语音状态仍在。
5. 验证停止、重试、复制、清空和 task/RP 独立历史。
6. 执行全量 `npm run check`，检查截图及运行报告。

## 10. 交付标准

- 功能在开发版 Electron 中真实运行，而非仅有 DOM 或单元测试。
- 不破坏速聊头像收展、角色中部拖动、HUD 隐藏、完整聊天入口和 Memory Hub。
- 全量测试通过，无新增凭据泄漏、非克隆 IPC 返回或麦克风残留。
