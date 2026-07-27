# SillyTavern 世界书与预设系统设计

日期：2026-07-27
状态：Phase A 已实现并验收（2026-07-27）
实现：Profile 隔离存储、CRUD、SillyTavern 常用字段导入、作用域匹配、预设安全激活、工作台管理入口。

## 一、目标

在现有桌宠系统中，集成 SillyTavern 世界书格式，并建立伴侣特化的预设管理系统。

核心价值：
- 世界书内容可影响伴侣核心（情绪、关系、日记）
- 用户可在桌宠内直接编辑世界书
- 预设包含 RP 配置 + 伴侣表达策略
- 兼容 SillyTavern 世界书格式（自动转换）

## 二、现状分析

当前系统：
- 桌宠客户端只存储世界书名称列表（`worldbook_presets: string[]`）
- 世界书内容在远端 RP 服务端（`vibe_receiver.py`）管理
- 服务端上下文顺序：安全边界 → 角色卡 → 配置预设 → 场景参数 → 命中世界书 → 记忆 → 历史 → 输入

问题：
1. 世界书内容与桌宠解耦，无法影响伴侣核心
2. 用户无法在桌宠内直接编辑世界书内容
3. 预设只存配置，不存储伴侣表达策略

## 三、世界书格式设计

### 3.1 桌宠世界书格式

不照抄 SillyTavern 的完整功能，提取核心价值：**关键词触发的上下文注入**。

```json
{
  "id": "wb-medical",
  "name": "医疗部日常",
  "description": "凯尔希在医疗部的场景细节",
  "entries": [
    {
      "id": "entry-1",
      "keys": ["医疗部", "手术室", "检查"],
      "content": "医疗部的灯光很亮。你坐在检查床上，她戴着口罩走进来...",
      "trigger": "keyword",
      "priority": 100,
      "enabled": true,
      "companionEffect": {
        "emotionDelta": { "valence": 0, "arousal": 0, "security": 0, "fatigue": 0 },
        "relationshipDelta": { "affection": 0, "love": 0, "desire": 0 },
        "journalTrigger": null
      }
    }
  ],
  "metadata": {
    "source": "manual",
    "createdAt": "2026-07-27T10:00:00Z",
    "updatedAt": "2026-07-27T10:00:00Z"
  }
}
```

字段精简：

| ST 字段 | 桌宠字段 | 说明 |
|---|---|---|
| `key` | `keys` | 触发关键词数组 |
| `content` | `content` | 注入内容 |
| `insertion_order` | `priority` | 优先级（高到低排序） |
| `enabled` | `enabled` | 是否启用 |
| `constant` | `trigger: 'always'` | 触发方式：`keyword` / `always` |
| `position` | 删除 | 桌宠统一注入到 RP 上下文 |
| `depth` | 删除 | 桌宠不做深度控制 |
| `comment` | 合并到 `description` | 简化元数据 |

### 3.2 伴侣效应

世界书条目可配置伴侣效应，命中后触发：

```json
{
  "companionEffect": {
    "emotionDelta": { "valence": 3, "arousal": 2, "security": 1, "fatigue": 0 },
    "relationshipDelta": { "affection": 0, "love": 0.5, "desire": 1 },
    "journalTrigger": "reflection"
  }
}
```

- `emotionDelta`：命中后情绪变化
- `relationshipDelta`：命中后关系变化
- `journalTrigger`：触发哪种类型的日记（`fragment` / `reflection` / `emotional-processing`）

### 3.3 触发机制

```text
用户输入 → 关键词匹配 → 命中条目 → 注入 RP 上下文
                                   → 同时触发伴侣事件
                                   → 影响情绪/关系/日记
```

## 四、预设系统设计

### 4.1 预设结构

预设包含 RP 配置 + 伴侣表达策略：

```json
{
  "id": "preset-daily",
  "name": "日常模式",
  "description": "低亲密、高独立的日常互动",
  "rp": {
    "model": "MiniMax-M2.7",
    "parameter_profile": "balanced",
    "worldbook_presets": ["wb-daily", "wb-medical"],
    "proactivity": 3,
    "narrative": "克制"
  },
  "companion": {
    "expression": {
      "independence": 70,
      "closeness": 30,
      "initiative": 20,
      "possessivenessExpression": 10,
      "dailyAttachmentExpression": 25,
      "physicalIntimacyExpression": 15,
      "emotionalCareExpression": 50
    },
    "crossMode": "isolated",
    "fluctuationMode": "gentle-fluctuation"
  },
  "metadata": {
    "createdAt": "2026-07-27T10:00:00Z",
    "updatedAt": "2026-07-27T10:00:00Z"
  }
}
```

预设类型示例：

| 预设名称 | RP 世界书 | 伴侣表达 | 适用场景 |
|---|---|---|---|
| 日常模式 | wb-daily, wb-medical | 低亲密、高独立 | 普通对话 |
| 亲密模式 | wb-intimate, wb-daily | 高亲密、中独立 | 约会、情感交流 |
| 工作模式 | wb-medical | 低主动、高独立 | 任务协作 |
| RP 模式 | wb-intimate | 高亲密、低独立 | RP 对话 |

### 4.2 预设切换

切换预设时：
1. 更新 `workspace-preferences.json` 的 `rp` 和 `companion.expression`
2. 下次 RP 对话使用新的世界书和参数
3. 下次日常对话使用新的表达策略
4. **不改变**长期关系状态（好感、爱意、依赖等）

## 五、SillyTavern 导入适配

### 5.1 导入流程

```text
用户上传 ST 世界书 JSON
→ 解析 entries
→ 转换为桌宠格式（字段映射）
→ 保存到 userData/worldbooks/
→ 用户可在共同空间中勾选启用
```

### 5.2 字段映射

| ST 字段 | 桌宠字段 | 转换规则 |
|---|---|---|
| `key` | `keys` | 直接复制 |
| `content` | `content` | 直接复制 |
| `insertion_order` | `priority` | 直接复制 |
| `enabled` | `enabled` | 直接复制 |
| `constant` | `trigger` | `true` → `'always'`，`false` → `'keyword'` |
| `comment` | 合并到世界书 `description` | 提取作为描述 |
| `position` | 删除 | 不映射 |
| `depth` | 删除 | 不映射 |
| `keysecondary` | 删除 | 桌宠不支持二级关键词 |
| `selective` | 删除 | 桌宠不支持选择性注入 |

### 5.3 伴侣效应

ST 世界书条目没有 `companionEffect`，导入后默认为空。用户可手动编辑条目，添加伴侣效应。

## 六、存储设计

### 6.1 世界书存储

存储位置：

```text
userData/profiles/{profile}/worldbooks/
  wb-medical.json
  wb-intimate.json
  wb-daily.json
```

存储层接口：

```js
export class WorldbookStore {
  constructor(userData, { profile = 'default' } = {}) {
    this.directory = join(userData, 'profiles', profile, 'worldbooks')
  }

  async list() { /* 列出所有世界书 */ }
  async load(id) { /* 加载单个世界书 */ }
  async save(worldbook) { /* 保存世界书 */ }
  async remove(id) { /* 删除世界书 */ }
  async importFromSillyTavern(json) { /* 导入 ST 世界书 */ }
}
```

### 6.2 预设存储

存储位置：

```text
userData/profiles/{profile}/presets/
  preset-daily.json
  preset-intimate.json
  preset-work.json
```

存储层接口：

```js
export class ConfigPresetStore {
  constructor(userData, { profile = 'default' } = {}) {
    this.directory = join(userData, 'profiles', profile, 'presets')
  }

  async list() { /* 列出所有预设 */ }
  async load(id) { /* 加载单个预设 */ }
  async save(preset) { /* 保存预设 */ }
  async remove(id) { /* 删除预设 */ }
  async activate(id) { /* 激活预设，更新 workspace-preferences */ }
}
```

## 七、核心模块

### 7.1 世界书匹配引擎

```js
export function matchWorldbooks(input = {}) {
  const { userInput, worldbooks } = input
  const matched = []

  for (const worldbook of worldbooks) {
    for (const entry of worldbook.entries) {
      if (!entry.enabled) continue
      if (entry.trigger === 'always') {
        matched.push({ worldbook: worldbook.id, entry: entry.id, priority: entry.priority })
        continue
      }
      // 关键词匹配
      const hit = entry.keys.some(key => userInput.includes(key))
      if (hit) {
        matched.push({ worldbook: worldbook.id, entry: entry.id, priority: entry.priority })
      }
    }
  }

  return matched.sort((a, b) => b.priority - a.priority)
}
```

### 7.2 RP 上下文注入

修改 RP 对话流程：

```text
用户输入
→ 匹配世界书条目
→ 收集命中的 content
→ 注入到 rp_settings.worldbook_content（新字段）
→ 发送给 vibe_receiver
→ 执行 companionEffect（更新情绪、关系、触发日记）
```

## 八、UI 集成

### 8.1 世界书管理卡片

```text
┌─────────────────────────────┐
│ 世界书                        │
├─────────────────────────────┤
│ [医疗部日常] ✓              │
│ [亲密场景] ✓                │
│ [工作模式]                  │
├─────────────────────────────┤
│ [+ 新建世界书]              │
│ [导入 SillyTavern]          │
└─────────────────────────────┘
```

功能：
- 勾选启用的世界书（多选）
- 新建世界书（弹窗编辑）
- 导入 SillyTavern 世界书（JSON 文件）
- 预览世界书内容（展开查看条目）
- 删除世界书

### 8.2 预设管理卡片

```text
┌─────────────────────────────┐
│ 配置预设                      │
├─────────────────────────────┤
│ ○ 日常模式                   │
│ ● 亲密模式                   │
│ ○ 工作模式                   │
├─────────────────────────────┤
│ [+ 保存当前为预设]          │
│ [管理预设]                  │
└─────────────────────────────┘
```

功能：
- 单选当前激活的预设
- 保存当前配置为新预设
- 管理预设（编辑、删除、导入导出）

## 九、验收标准

1. 可创建世界书，填写名称、描述、条目
2. 每个条目可配置关键词、内容、优先级、触发方式
3. 可导入 SillyTavern 世界书（JSON 格式自动转换）
4. 可删除世界书
5. 可在共同空间中勾选启用的世界书（多选）
6. RP 对话时，自动匹配关键词并注入内容
7. 命中条目可触发伴侣效应（情绪、关系、日记）
8. 可创建命名预设，包含 RP 配置 + 伴侣表达策略
9. 可激活预设，覆盖当前配置
10. 可在共同空间中管理预设（新建、编辑、删除）
11. 切换预设不改变长期关系状态
12. 共同空间新增世界书/预设管理卡片
