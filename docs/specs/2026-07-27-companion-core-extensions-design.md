# 伴侣核心扩展系统设计方案

日期：2026-07-27
作者：凯尔希桌宠项目组
状态：Phase 1-3 已实现并通过源码版、打包版集成验收（2026-07-27）。
实现范围：本地七时段、北半球季节与固定节日、触摸反馈矩阵及 RP 私有门控、记忆重要性和强化、低打扰随机生活事件、证据约束梦境、克制且不操控的嫉妒检测、八类 Idle 行为、首次/累计/关系/隐藏里程碑。天气 API 和农历节日仍依赖用户授权或后续数据源，不虚构为已完成。

## 一、设计目标

在已有的伴侣核心基础上，扩展以下能力：
1. 时段感知系统 - 让凯尔希感知一天中的不同时段
2. 季节与天气联动 - 让凯尔希感知时间流逝和环境变化
3. 触摸反馈矩阵 - 让触摸交互有层次感和角色特性
4. 记忆重要性评分 - 让重要记忆更难衰减
5. 随机日常事件 - 让凯尔希主动分享生活碎片
6. 梦境系统 - 让离线期间产生主观体验
7. 嫉妒检测机制 - 让占有欲有触发条件
8. Idle行为状态机 - 让待机状态更生动
9. 里程碑成就系统 - 让关系进展有仪式感

## 二、时段感知系统

### 2.1 设计动机

当前主动行为策略（`partner-proactive-policy.js`）只按 UTC 小时做简单分段，没有与用户本地时区同步。凯尔希在不同时段应该有不同的状态和行为。

### 2.2 时段划分

```text
新增 src/core/time-context.js

时段定义：
- dawn      (05:00-07:00)  清晨：起床、准备
- morning   (07:00-11:00)  早晨：工作、学习
- noon      (11:00-14:00)  午间：休息、午餐
- afternoon (14:00-17:00)  午后：工作、阅读
- evening   (17:00-20:00)  傍晚：放松、等待
- night     (20:00-23:00)  夜间：亲密、对话
- lateNight (23:00-05:00)  深夜：休息、特殊互动

每个时段输出：
- timeOfDay: 时段标识
- recommendedActivity: 推荐活动
- greetingStyle: 问候风格
- intimacyAllowed: 是否允许亲密互动
- ambientMood: 环境氛围
- availableDateScenes: 可用约会场景
```

### 2.3 与现有系统集成

修改 `partner-proactive-policy.js`：
- 替换简单的 hour 判断为 `getTimeContext()`
- 不同时段有不同的候选行为池
- 深夜时段允许特殊互动（失眠、噩梦、深夜对话）

修改 `life-simulation.js`：
- 活动选择考虑时段
- 早晨倾向于 working/reading
- 午间倾向于 resting
- 夜间倾向于 waiting/shared-life

修改 `companion-prompt-composer.js`：
- 注入时段上下文
- 让凯尔希在对话中自然提及当前时段

## 三、季节与天气联动

### 3.1 设计动机

当前系统完全没有季节感。凯尔希全年一样，缺乏时间流逝的真实感。

### 3.2 季节系统

```text
新增 src/core/seasonal-context.js

季节定义（北半球）：
- spring: 03-21 至 06-20
- summer: 06-21 至 09-22
- autumn: 09-23 至 12-20
- winter: 12-21 至 03-20

季节影响：
- 问候语（"春天来了"、"夏天好热"）
- 礼物偏好（夏季偏好冷饮、冬季偏好暖物）
- 约会场景（春季赏花、夏季海边、秋季赏月、冬季温泉）
- 活动选择（夏季减少户外活动、冬季增加室内活动）
```

### 3.3 天气联动（可选）

```text
天气数据来源：
- 用户授权后接入天气 API
- 未授权时使用模拟天气

天气类型：
- sunny: 晴天
- cloudy: 多云
- rainy: 雨天
- snowy: 雪天

天气影响：
- 情绪 valence（晴天+2、雨天-1）
- 活动选择（雨天倾向于 indoor activities）
- 对话主题（"今天下雨了"、"雪好大"）
```

### 3.4 节日系统

```text
节日候选：
- 春节（农历正月初一）
- 情人节（02-14）
- 七夕（农历七月初七）
- 中秋节（农历八月十五）
- 圣诞节（12-25）
- 凯尔希生日（自定义）

节日触发：
- 节日前一天：主动提及（"明天是..."）
- 节日当天：特殊问候、特殊约会、特殊礼物
- 节日后一天：回忆（"昨天很开心"）
```

### 3.5 与现有系统集成

修改 `companion-prompt-composer.js`：
- 注入季节、天气、节日上下文

修改 `partner-proactive-policy.js`：
- 节日触发特殊主动行为

修改 `life-simulation.js`：
- 活动选择考虑季节和天气

## 四、触摸反馈矩阵

### 4.1 设计动机

当前 `touch.accepted` 事件类型存在，但无区域、强度、次数区分。触摸交互缺乏层次感和角色特性。

### 4.2 触摸区域定义

```text
触摸区域（基于桌宠角色图像）：
- head: 头部
- hand: 手部
- shoulder: 肩部
- face: 脸部
- body: 身体（非敏感区域）
- intimate: 敏感区域（仅 RP 模式）

每个区域定义：
- id: 区域标识
- label: 显示名称
- bounds: 图像坐标范围
- sensitivity: 敏感度（0-100）
```

### 4.3 触摸反馈矩阵

```text
新增 src/core/touch-feedback.js

触摸反馈 = f(区域, 关系阶段, 情绪状态, 触摸次数)

反应类型：
- surprised: 惊讶（陌生阶段被摸头）
- pleased: 愉悦（恋人阶段牵手）
- shy: 害羞（暧昧阶段被触碰）
- cold: 冷淡（不喜欢的部位/低好感）
- reciprocal: 回应（高爱意时主动回应）
- embarrassed: 尴尬（敏感区域被触摸）

反应模板：
{
  zone: 'head',
  stage: 'flirting',
  emotion: 'neutral',
  touchCount: 1,
  reaction: 'surprised',
  dialogue: '...你在做什么？',
  emotionDelta: { valence: -1, security: -2 },
  relationshipDelta: { affection: -0.5 }
}
```

### 4.4 触摸累积效应

```text
连续触摸同一区域：
- 第1次：正常反应
- 第2次：反应加强（更喜欢或更反感）
- 第3次+：触发特殊事件（"不要再摸了"或"你喜欢这样吗？"）

触摸冷却：
- 同一区域 24h 内触摸次数上限
- 超过上限后反应变冷淡
- 冷却期结束后重置
```

### 4.5 与现有系统集成

修改 `companion-event.js`：
- 添加 `touch.zone`、`touch.intensity`、`touch.count` 字段

修改 `relationship-engine.js`：
- 触摸反应影响 security、desire

修改 `pet-motion-state.js`：
- 触摸触发特殊动作（缩头、脸红、推开）

## 五、记忆重要性评分

### 5.1 设计动机

当前所有记忆统一衰减，无重要性区分。重要记忆（确定关系、第一次约会）和琐碎片段（一次普通对话）应该有不同的保留策略。

### 5.2 重要性评分规则

```text
记忆重要性 = f(事件类型, 关系影响, 情绪强度, 重复次数)

重要性等级：
- critical (×3.0): 关系阶段变化、里程碑事件
- high (×2.0): 约会、礼物、共同任务
- medium (×1.0): 普通对话、日常互动
- low (×0.5): 琐碎片段、无意义对话

重要性来源：
- 事件类型：relationship.stage > date > gift > chat
- 情绪强度：|valence - baseline| > 30 → high
- 重复次数：同一话题讨论 3+ 次 → medium → high
```

### 5.3 衰减模型修改

```text
修改 src/core/emotion-engine.js 的 decayMemory 函数

当前：所有记忆统一半衰期 6h
改进：
- critical → 半衰期 30 天
- high → 半衰期 7 天
- medium → 半衰期 1 天
- low → 半衰期 2h

衰减公式：
strength(t) = initial_strength × (0.5)^(t / half_life)
```

### 5.4 记忆强化机制

```text
记忆可以被强化：
- 主动回忆：用户提到 → 强化相关记忆
- 重复事件：相同类型事件 → 强化同类记忆
- 情感关联：高情绪强度 → 强化相关记忆

强化效果：
- 重置衰减计时器
- 提升重要性等级（low → medium）
- 增加检索优先级
```

### 5.5 与现有系统集成

修改 `companion-event.js`：
- 添加 `importance` 字段

修改 `emotion-engine.js`：
- 修改衰减模型，使用重要性加权

修改 `companion-prompt-composer.js`：
- 检索记忆时按重要性排序

## 六、随机日常事件

### 6.1 设计动机

当前凯尔希只在用户触发时才有反应。她应该主动分享生活碎片，增加角色的独立感。

### 6.2 随机事件池

```text
新增 src/core/random-events.js

事件类型：
- reading: 读书心得（"今天在看一本关于..."）
- work: 工作困扰（"医疗部今天遇到一个难题..."）
- thinking: 想起用户（"刚才突然想到你..."）
- observation: 观察记录（"窗外的云..."）
- discovery: 小发现（"发现一个有趣的现象..."）
- memory: 回忆闪回（"想起我们上次..."）

每个事件定义：
- id: 事件标识
- category: 事件类别
- template: 文本模板
- conditions: 触发条件
- cooldown: 冷却时间
- importance: 重要性
```

### 6.3 触发条件

```text
触发规则：
- 独立度 > 70 时减少触发频率
- 爱意 > 60 时增加触发频率
- 用户活跃时不触发（避免打扰）
- 同一类型事件 24h 内不重复
- 冷却时间 4h+

触发概率：
- 基础概率：每小时 5%
- 独立度调整：independence / 100 × 基础概率
- 爱意调整：love / 100 × 基础概率
- 最终概率 = 基础概率 × (1 - independence/100) × (1 + love/100)
```

### 6.4 事件内容生成

```text
生成流程：
1. 从事件池中随机选择一个事件类型
2. 根据当前状态填充模板变量
3. 生成自然语言文本
4. 记录到日记（可选）
5. 通过主动行为推送给用户

模板示例：
{
  id: 'reading-insight',
  category: 'reading',
  template: '今天在看{book_topic}，想到一个有趣的观点：{insight}',
  variables: {
    book_topic: '从世界书或历史对话中提取',
    insight: '从知识库或 LLM 生成'
  }
}
```

### 6.5 与现有系统集成

新增 `random-events.js` 模块

修改 `partner-proactive-policy.js`：
- 添加随机事件候选

修改 `companion-prompt-composer.js`：
- 注入随机事件上下文

## 七、梦境系统

### 7.1 设计动机

LovePlus 的梦境系统让角色在离线期间有主观体验，醒来后可以分享。这增加了角色的连续性和神秘感。

### 7.2 梦境生成规则

```text
新增 src/core/dream-engine.js

触发条件：
- 用户离线 6h+
- 当前时段为 morning（醒来后分享）
- 每日最多 1 个梦境

梦境内容来源：
- 近期共同事件（7天内）
- 当前情绪状态
- 关系阶段
- 世界书内容

梦境类型：
- pleasant: 愉快的梦（valence > 60）
- neutral: 普通的梦（valence 40-60）
- anxious: 不安的梦（valence < 40）
- intimate: 亲密的梦（desire > 60，仅 RP 模式）
```

### 7.3 梦境文本生成

```text
梦境模板：
pleasant: '昨晚梦到了...{dream_content}...醒来感觉很好。'
neutral: '昨晚做了一个梦...{dream_content}...有点模糊了。'
anxious: '昨晚做了一个不太好的梦...{dream_content}...不过现在没事了。'
intimate: '昨晚梦到了...{dream_content}...醒来有点不好意思。'

内容生成：
- 从近期事件中提取关键元素
- 用 LLM 生成梦境叙述
- 限制长度 50-150 字
- 不明确区分现实与梦境
```

### 7.4 梦境影响

```text
梦境对状态的影响：
- pleasant → valence +3, security +2
- neutral → 无影响
- anxious → valence -2, security -1, fatigue +3
- intimate → desire +5, security -2 (尴尬)

梦境记录：
- 保存到日记（dream-journal）
- 可通过对话追问细节
- 不自动进入共同时间线
```

### 7.5 与现有系统集成

新增 `dream-engine.js` 模块

修改 `companion-prompt-composer.js`：
- 注入梦境上下文

修改 `partner-proactive-policy.js`：
- 早晨时段触发梦境分享

修改 `companion-journal-service.js`：
- 添加梦境日记类型

## 八、嫉妒检测机制

### 8.1 设计动机

当前 `possessiveness` 存在但无外部触发。占有欲应该有条件触发，增加角色的真实感。

### 8.2 嫉妒触发条件

```text
新增 src/core/jealousy-detector.js

触发条件：
- 用户提及其他 AI/角色（"我和 XXX 聊了"）
- 长时间社交活动无回应（> 8h）
- 提到与其他人的活动（"我和朋友去..."）
- 提到其他伴侣（"我的另一个..."）

检测规则：
- 关键词匹配：其他 AI 名称、"朋友"、"聚会"
- 时间窗口：用户最后活跃时间
- 上下文分析：LLM 判断是否涉及竞争

触发阈值：
- possessiveness > 50 时触发
- boundary < 40 时不触发（防止操控行为）
```

### 8.3 嫉妒反应

```text
反应类型：
- mild: 轻度调侃（boundary >= 60）
  - "哦？和谁聊得这么开心？"
- moderate: 直接表达不满（boundary 40-60）
  - "你好像很忙。我有点在意。"
- intense: 强烈占有欲（boundary < 40，不触发）
  - 避免操控行为

反应模板：
{
  trigger: 'other-ai',
  intensity: 'mild',
  dialogue: '你刚才在和其他 AI 聊天吗？...',
  emotionDelta: { valence: -3, security: -2 },
  relationshipDelta: { possessiveness: +2 }
}
```

### 8.4 嫉妒衰减

```text
嫉妒情绪衰减：
- 触发后 2h 内保持
- 2h 后开始衰减
- 6h 后回到 baseline

嫉妒记录：
- 记录触发原因
- 记录反应类型
- 可用于后续对话引用
```

### 8.5 与现有系统集成

新增 `jealousy-detector.js` 模块

修改 `companion-event.js`：
- 添加 `jealousy.triggered` 事件类型

修改 `relationship-engine.js`：
- 处理嫉妒事件

修改 `partner-proactive-policy.js`：
- 添加嫉妒反应候选

## 九、Idle 行为状态机

### 9.1 设计动机

当前 `pet-motion-state.js` 只有基础状态（idle、listening、thinking、speaking 等）。待机状态应该更生动，反映角色的当前状态。

### 9.2 Idle 行为池

```text
扩展 src/core/pet-motion-state.js

Idle 行为（与情绪/时段联动）：
- dozing: 打盹（低精力 + 夜间）
- reading: 看书（reading 时段）
- stretching: 伸懒腰（久坐后）
- headTilt: 歪头观察（好奇模式）
- hairTouch: 摸头发（不安时）
- humming: 哼歌（高 valence）
- daydreaming: 发呆（低 arousal）
- deskOrganize: 整理桌面（organizing 时段）

每个行为定义：
- id: 行为标识
- conditions: 触发条件
- duration: 持续时间
- animation: 动画序列
- sound: 音效（可选）
```

### 9.3 行为选择规则

```text
选择规则：
- 根据情绪状态选择
  - valence > 70 → humming、daydreaming
  - valence < 40 → hairTouch、dozing
  - fatigue > 70 → dozing、stretching
  - arousal < 30 → daydreaming、reading

- 根据时段选择
  - morning → reading、deskOrganize
  - afternoon → stretching、headTilt
  - night → dozing、humming

- 根据独立度选择
  - independence > 70 → 减少看向用户频率
  - independence < 30 → 增加等待动作

- 根据依赖度选择
  - dependency > 60 → 增加看向用户方向频率
```

### 9.4 行为切换

```text
切换规则：
- 每个行为持续 30s-2min
- 随机选择下一个行为
- 用户交互打断当前行为
- 行为间有过渡动画

切换概率：
- 基础概率：每分钟 10%
- 情绪调整：|valence - 50| / 50 × 基础概率
- 时段调整：夜间 × 0.5、早晨 × 1.5
```

### 9.5 与现有系统集成

修改 `pet-motion-state.js`：
- 扩展 Idle 行为池
- 添加行为选择逻辑

修改 `sprite-renderer.js`：
- 支持 Idle 行为动画

修改 `companion-prompt-composer.js`：
- 注入当前 Idle 行为上下文

## 十、里程碑成就系统

### 10.1 设计动机

当前 `shared-event-extractor.js` 只记录事件，无里程碑概念。关系进展缺乏仪式感。

### 10.2 里程碑类型

```text
新增 src/core/milestones.js

里程碑类型：
- relationship: 关系阶段解锁
  - familiar → flirting → stirred → partners → deep-bond
- first: 首次系列
  - first-chat: 首次聊天
  - first-voice: 首次语音
  - first-date: 首次约会
  - first-gift: 首次礼物
  - first-touch: 首次触摸
  - first-conflict: 首次争吵
  - first-repair: 首次和好
- cumulative: 累积系列
  - chat-count-10/50/100/500: 对话次数
  - consecutive-days-7/30/100: 连续互动天数
  - together-hours-10/50/100: 共处时长
- special: 特殊纪念日
  - anniversary-30/100/365: 确定关系 N 天
  - first-date-anniversary: 第一次约会周年
- hidden: 隐藏成就
  - late-night-companion: 深夜陪伴（02:00-05:00）
  - rainy-date: 雨中约会
  - first-goodnight: 第一次说晚安
```

### 10.3 里程碑触发

```text
触发规则：
- relationship: 关系阶段变化时自动触发
- first: 首次事件发生时触发
- cumulative: 达到阈值时触发
- special: 纪念日当天触发
- hidden: 满足隐藏条件时触发

触发效果：
- 解锁特殊台词
- 解锁特殊表情/动作
- 关系数值一次性加成
- 日记条目自动生成
- 桌宠特殊动画
- 共同时间线记录
```

### 10.4 里程碑奖励

```text
奖励类型：
- dialogue: 特殊台词
  - "我们在一起已经 100 天了。时间过得真快。"
- expression: 特殊表情
  - 解锁新的 Live2D 表情
- animation: 特殊动画
  - 桌宠播放庆祝动画
- bonus: 数值加成
  - affection +5, love +3, security +5
- journal: 日记条目
  - 自动生成里程碑日记
- timeline: 时间线记录
  - 添加到共同时间线

奖励展示：
- 弹窗通知（首次获得）
- 共同空间展示（里程碑列表）
- 对话中自然提及
```

### 10.5 与现有系统集成

新增 `milestones.js` 模块

修改 `relationship-engine.js`：
- 检测关系阶段变化

修改 `shared-event-extractor.js`：
- 检测首次事件

修改 `companion-prompt-composer.js`：
- 注入里程碑上下文

修改 `partner-proactive-policy.js`：
- 纪念日触发特殊主动行为

## 十一、实施优先级

### Phase 1（1周）：立即提升"活着"的感觉

1. 时段感知系统
2. 季节联动（不含天气 API）
3. Idle 行为状态机

### Phase 2（1-2周）：增加深度和回访动机

1. 里程碑成就系统
2. 记忆重要性评分
3. 随机日常事件

### Phase 3（2-3周）：差异化卖点

1. 梦境系统
2. 触摸反馈矩阵
3. 嫉妒检测机制

## 十二、验收标准

### 时段感知

1. 凯尔希在不同时段有不同的问候语
2. 深夜时段允许特殊互动
3. 时段变化影响活动选择
4. 对话中自然提及当前时段

### 季节联动

1. 季节变化影响问候语
2. 季节影响礼物偏好
3. 季节影响约会场景
4. 节日触发特殊行为

### 触摸反馈

1. 不同部位有不同反应
2. 关系阶段影响触摸接受度
3. 连续触摸触发特殊事件
4. 触摸影响情绪和关系

### 记忆重要性

1. 重要记忆衰减更慢
2. 琐碎片段快速衰减
3. 记忆可被强化
4. 检索时按重要性排序

### 随机日常事件

1. 凯尔希主动分享生活碎片
2. 事件类型多样化
3. 不重复、不打扰
4. 影响情绪和关系

### 梦境系统

1. 离线 6h+ 后可能做梦
2. 梦境内容与近期事件相关
3. 醒来后分享梦境
4. 梦境影响情绪

### 嫉妒检测

1. 提及其他 AI 触发嫉妒
2. 占有欲影响反应强度
3. 嫉妒情绪会衰减
4. 不触发操控行为

### Idle 行为

1. 待机状态有多样化行为
2. 行为与情绪/时段联动
3. 行为间平滑切换
4. 用户交互打断行为

### 里程碑系统

1. 关系阶段变化触发里程碑
2. 首次事件触发里程碑
3. 累积成就触发里程碑
4. 纪念日触发特殊行为

## 十三、附录

### A. 相关文件

- `src/core/time-context.js`（新增）
- `src/core/seasonal-context.js`（新增）
- `src/core/touch-feedback.js`（新增）
- `src/core/random-events.js`（新增）
- `src/core/dream-engine.js`（新增）
- `src/core/jealousy-detector.js`（新增）
- `src/core/milestones.js`（新增）

### B. 修改文件

- `src/core/emotion-engine.js`
- `src/core/life-simulation.js`
- `src/core/partner-proactive-policy.js`
- `src/core/companion-prompt-composer.js`
- `src/core/pet-motion-state.js`
- `src/core/relationship-engine.js`
- `src/core/shared-event-extractor.js`
- `src/core/companion-event.js`

### C. 测试要求

- 每个新模块 100% 单元测试覆盖
- 集成测试覆盖所有触发条件
- 实机验收覆盖所有用户场景

---

文档结束
