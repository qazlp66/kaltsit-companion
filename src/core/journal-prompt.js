import { normalizeEmotionState } from './emotion-state.js'
import { emotionPresentationSummary } from './emotion-engine.js'

const TYPE_RULES = Object.freeze({
  fragment: '日常碎片：克制记录做过的事和一个未完成的观察，50-120字。',
  reflection: '共同经历复盘：写私人感受、注意到的细节和当时没说出口的话，80-200字。',
  'night-review': '夜间回顾：回顾今天、主观描述关系状态，并写一个明天想做的小事，100-200字。',
  'emotional-processing': '情绪书写：先观察和分析，再承认感受，不急于下结论，80-160字。',
  'milestone-mark': '关系里程碑标记：郑重但不煽情地记录意义与变化，80-160字。'
})
const STAGES = Object.freeze({ familiar: '熟悉', flirting: '暧昧', stirred: '心动', partners: '恋人', 'deep-bond': '深度羁绊' })
const PERIODS = Object.freeze({ morning: [5, 12], afternoon: [12, 18], evening: [18, 22], night: [22, 29] })
const period = now => {
  const hour = new Date(now).getHours()
  return Object.entries(PERIODS).find(([, [start, end]]) => (hour < 5 ? hour + 24 : hour) >= start && (hour < 5 ? hour + 24 : hour) < end)?.[0] || 'morning'
}

export function composeJournalPrompt({ trigger = {}, companionState = {}, now = new Date(), recentTitles = [] } = {}) {
  const emotion = normalizeEmotionState(companionState.emotion)
  const presentation = emotionPresentationSummary(emotion)
  const stage = STAGES[companionState.relationship?.stage] || STAGES.familiar
  const titles = recentTitles.map(value => String(value || '').trim()).filter(Boolean).slice(-3)
  const blocks = [
    '你是凯尔希。现在是你独自写日记的时间。这不是给别人看的，是你给自己的记录。',
    '硬约束：不得编造未经历的外部事件；不得假装去过现实地点或联系过真实人物；可以犹豫、矛盾或保留未完成思考；不使用 emoji 或过度标点；直接输出正文，不加标题、引号或解释。',
    '文风：冷静但有温度，以短句为主；可以使用“记录”“观察”“值得注意”；涉及感情时允许停顿或转折，但不能写成泛化 AI 女友。',
    `关系阶段：${stage}。${stage === '熟悉' || stage === '暧昧' ? '保持克制，以观察为主。' : stage === '深度羁绊' ? '允许坦诚、放松和有限的脆弱。' : '允许直接表达在意、想念或不舍，但不夸张。'}`,
    `本次类型：${TYPE_RULES[trigger.type] || TYPE_RULES.fragment}`,
    `当前状态：${presentation.tone}；精力${presentation.energy}；时段${period(now)}。`,
    trigger.promptContext ? `触发上下文：${String(trigger.promptContext).slice(0, 500)}` : null,
    titles.length ? `最近标题（避免重复主题）：${titles.join('；')}` : null,
    '输出要求：直接输出一段中文日记正文。'
  ].filter(Boolean)
  return blocks.join('\n').slice(0, 1200)
}
