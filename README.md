# Kaltsit Companion v0.2

独立 Windows 凯尔希桌宠。Hermes 关闭后仍可运行养成与互动；Hermes 在线时提供文字对话、连续语音、屏幕分析、长期记忆、主动陪伴和 QQ 通道。

## v0.2 功能

- 修复动作图集横向拉伸、纵向压缩和相邻图格串入
- 逐动作等比裁切：严肃、挥手、工作、依偎、移动、跳跃等
- 独立玻璃拟态对话窗口，文字与 Hermes Agent 共用同一会话
- 通话状态机：持续听写、思考、播报、点击打断、自动进入下一轮
- 手动看屏：主进程截取当前主屏并发送给多模态 Agent；原图不落盘
- 长期记忆：原子 JSON、去重、中文 n-gram 检索、置信度、过期和上限
- 主动陪伴：系统空闲检测、90 分钟冷却、每日 6 次、23:00–07:00 静默
- 自发学习：按 Profile 记录常用活跃小时；冷却和统计跨重启保留
- 多 Profile：独立进程、存档、记忆、主动状态、Agent Session 和 Bridge
- 多实例 Hermes Bridge：所有运行中的 Profile 都能接收任务动作事件
- QQ：复用 Hermes Gateway 官方 QQBot，桌宠窗口显示真实配置状态
- 可选 Cubism 3/4 Live2D；依赖或模型失败时自动回退 Sprite

## 使用

- `对话`：打开文字/通话/看屏/记忆窗口
- `开始通话`：开启连续轮次；播报期间再次点击麦克风可打断
- `声`：开启或关闭语音播报
- `看屏分析`：只在点击时截取主屏；不会后台高频采集
- `记住这句`：将输入框内容显式保存到当前 Profile 长期记忆
- `补给`：增加亲密度、心情和精力
- `模型`：导入合法取得的 Cubism Core 与 `.model3.json`
- `隐藏`：通过托盘菜单重新显示

## 内置 Live2D 制作资产包

项目已包含用户确认角色的 Live2D 前期制作资产：

```text
assets/live2d/
  README.md                         制作状态与验收标准
  source/                           四视图、正面主原画、透明底稿和 2× 工作画布
  spec/layer-manifest.json          PSD 图层树与遮挡补画清单
  spec/parameter-map.json           Cubism 参数、物理组和点击区域
  spec/state-mapping.json           桌宠动作与 Hermes 事件映射
```

这些文件随 `assets/**/*` 进入构建，但不冒充已绑定模型。完成 Cubism 拆层、绑定和导出后，使用应用内“模型”按钮导入 `.model3.json`。

## 多开与定制

默认 Profile 仍保持安全单实例。不同 Profile 可以同时运行：

```bat
"Kaltsit Companion.exe" --profile=work
"Kaltsit Companion.exe" --profile=game
```

Profile 名只允许英文字母、数字、下划线和短横线，最长 48 字符。每个 Profile 独立保存：

```text
%APPDATA%\kaltsit-companion\profiles\<profile>\
  bond-state.json
  memory.json
  proactive-state.json
```

默认 Profile 位于 `%APPDATA%\kaltsit-companion\`。每个实例可独立导入模型、维护亲密度和记忆。

## Hermes 与 QQ

v0.2 使用仅绑定回环地址的 Hermes API Server：

```text
http://127.0.0.1:8642
```

随机 API Key 保存于 `%LOCALAPPDATA%\hermes\.env`，只由桌宠主进程读取，不暴露给渲染进程。

QQ 使用 Hermes 官方 QQBot。取得 QQ 开放平台 AppID 与 ClientSecret 后运行：

```bash
hermes gateway setup
```

在向导中选择 `QQ`，填写 AppID 与 ClientSecret，确认启用后执行：

```bash
hermes gateway restart
```

当前没有凭据时，桌宠会显示 `QQ 待配置`，不会伪装成已上线。QQ、桌面文字、语音和视觉都复用同一个 Hermes Agent、用户 Profile、Skills 与工具体系。

## Bridge 安全边界

- 仅监听 `127.0.0.1`
- 每个 Profile 每次启动生成独立随机令牌
- 描述符只包含回环端口和令牌
- 只转发任务状态，不转发消息正文、文件内容或工具参数
- 多实例后端最多读取 16 个 `bridge*.json`
- Agent API Key 不进入 renderer、截图或日志

## 数据与隐私

- 屏幕分析必须手动点击；原图不落盘
- 主动陪伴不会自动截屏或自动发 QQ
- 长期记忆可按 Profile 直接备份或删除 `memory.json`
- 删除对应 Profile 目录即可清除该实例的养成、学习和记忆
- Live2D 模型与 Cubism Core 不随程序分发，使用者负责授权

## Windows 产物

```text
dist\Kaltsit-Companion-0.2.0-x64-Setup.exe
dist\Kaltsit-Companion-0.2.0-x64-Portable.exe
```

## 开发与验证

```bash
npm install
npm test
npm run check
npm run dev
npm run dist
```

中国网络：

```bash
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
export ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
```

Hermes 多实例集成源文件位于：

```text
integrations/hermes/desktop/plugin.js
integrations/hermes/dashboard/plugin_api.py
```

## 项目架构文档

完整的系统分层、模块职责、数据流、目录、完成度及 Companion Core 后续框架见：

```text
docs/PROJECT-FRAMEWORK.md
```
