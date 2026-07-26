# Kaltsit Companion 设计规格

## 目标

构建一个可独立运行的 Windows 桌宠应用。Hermes 在线时自动接收规范化任务事件；Hermes 关闭时继续提供完整养成、图集动作、Live2D、礼物、成就和每日互动。

## 项目边界

- 新仓库 `kaltsit-companion`：Electron 应用、养成核心、渲染器、桥接服务、存档。
- `hermes-kaltsit-theme`：保留主题，并提供独立的轻量 Adapter。
- 不复制 Alife 的 AGPL-3.0 代码；只采用“独立桌宠进程 + 类型化事件协议”的架构思想。

## 应用架构

```text
Electron Main
├─ BrowserWindow：透明、置顶、无边框
├─ Tray：显示/隐藏、置顶、点击穿透、退出
├─ BridgeServer：127.0.0.1 WebSocket
├─ StateStore：原子写入 JSON
└─ ModelImporter：Live2D 模型校验与复制

Renderer
├─ BondCore：1000 点养成
├─ PetController：事件到动作/语言的映射
├─ SpriteRenderer：凯尔希图集
└─ Live2DRenderer：Cubism 3/4
```

## 渲染器接口

```ts
interface PetRenderer {
  load(source: RendererSource): Promise<void>
  playMotion(id: string): Promise<void>
  setExpression(id: string | null): Promise<void>
  setFocus(x: number, y: number): void
  hitTest(x: number, y: number): Promise<string[]>
  resize(width: number, height: number): void
  destroy(): Promise<void>
}
```

`SpriteRenderer` 是默认和故障回退；`Live2DRenderer` 仅在模型校验通过、Cubism Core 可用时启用。

## Live2D

- 支持 Cubism 3/4 `.model3.json`。
- 支持目录或 ZIP 导入。
- 校验 JSON、纹理、动作、表情、物理文件和引用路径。
- 导入到应用用户目录，不直接执行模型目录中的脚本。
- 使用 `pixi-live2d-display/cubism4`，固定兼容 PixiJS 6.x。
- Cubism Core 按官方许可由用户配置，不从不可靠 CDN 动态加载。
- 支持视线跟随、HitArea、表情、动作、缩放、拖动和可选口型。
- 模型损坏或运行失败时自动切回凯尔希图集并给出本地错误提示。

## Hermes Bridge

独立应用只监听 `127.0.0.1`。启动后写入 `%LOCALAPPDATA%/KaltsitCompanion/bridge.json`：协议版本、动态端口、随机令牌和进程 ID。

Adapter 从 Hermes `host.onEvent('*')` 读取事件，过滤后发送：

- `hermes.connected`
- `hermes.disconnected`
- `session.started`
- `agent.reasoning`
- `tool.started`
- `tool.completed`
- `response.completed`
- `response.error`
- `heartbeat`

默认不发送对话正文、文件内容、工具参数或工具输出。未知事件丢弃。断线按 2/5/10/30 秒退避重连。

## 养成

- 亲密度 0–1000，旧百分制按比例迁移。
- 心情、精力、连续陪伴、每日上限。
- 阶段奖励、礼物、成就、每日委托、语言图鉴。
- Hermes 事件是额外成长来源，不是运行前提。
- JSON 存档使用临时文件 + rename 原子写入。

## 性能

- 空闲图集模式不保持 60 FPS；只有动作时请求动画帧。
- Live2D 使用可配置帧率，默认 30 FPS；窗口隐藏时暂停。
- 不使用全屏 blur/scale/drop-shadow。
- 桥接只在事件和低频心跳时活动。
- 托盘隐藏后停止渲染但保留存档与桥接。

## 安全

- WebSocket 只绑定 loopback。
- 随机令牌认证，描述文件限制当前用户访问。
- Electron 启用 `contextIsolation`、禁用 `nodeIntegration`、启用 sandbox。
- Preload 只暴露白名单 IPC。
- Live2D ZIP 防止路径穿越、绝对路径和超大文件。
- 不自动加载模型目录中的 HTML/JS。

## MVP 验收

1. 应用可在 Windows 10 启动透明置顶窗口。
2. Hermes 未运行时图集桌宠和养成正常。
3. Hermes Adapter 连接后在线状态可见，完成事件只奖励一次。
4. Hermes 退出后 10 秒内切换独立模式，不退出桌宠。
5. 可导入合法 `.model3.json` 目录；无 Core 时给出明确提示并回退图集。
6. 存档跨重启保持且损坏时安全恢复。
7. 背景透明、桌宠不黑屏，窗口位置不会出屏。
