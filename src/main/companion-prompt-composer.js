import { normalizeRelationshipState } from '../core/relationship-state.js'
import { normalizeEmotionState } from '../core/emotion-state.js'
import { emotionPresentationSummary } from '../core/emotion-engine.js'
import { expressionContext, normalizeCompanionExpressionProfile } from '../core/companion-expression-profile.js'

const STAGE_LABELS = Object.freeze({ familiar: '熟悉', flirting: '暧昧', stirred: '心动', partners: '恋人', 'deep-bond': '深度羁绊' })
const ACTIVITY_LABELS = Object.freeze({ working: '工作', reading: '阅读', resting: '休息', organizing: '整理记录', solitude: '独处', waiting: '等待共同计划' })

const text = (value, limit) => String(value || '').trim().slice(0, limit)
const levelPhrase = value => value === 'off' ? '不主动表达' : value === 'subtle' ? '含蓄' : value === 'direct' ? '直接但克制' : '明显但尊重边界'

function filteredTopics(sharedLife, mode) {
  const topics = Array.isArray(sharedLife?.openTopics) ? sharedLife.openTopics : []
  return topics
    .filter(topic => mode === 'rp' || topic?.scope !== 'rp-private')
    .slice(0, 5)
    .map(topic => text(topic?.title || topic?.summary, 90))
    .filter(Boolean)
}

function filteredEvents(sharedLife, mode) {
  const events = Array.isArray(sharedLife?.events) ? sharedLife.events : []
  return events
    .filter(event => mode === 'rp' || event?.scope !== 'rp-private')
    .slice(-4)
    .map(event => text(event?.title || event?.summary, 90))
    .filter(Boolean)
}

export function composeCompanionPrompt({ basePrompt = '', mode = 'daily', coreState = {}, sharedLife = {}, lifeState, rpPrivateText = '', matchedWorldbooks = [], journalClues = [], timeContext, seasonalContext, idleBehavior, dream, jealousy } = {}) {
  const safeMode = ['task', 'daily', 'rp'].includes(mode) ? mode : 'daily'
  const relationship = normalizeRelationshipState(coreState.relationship)
  const emotion = normalizeEmotionState(coreState.emotion)
  const presentation = emotionPresentationSummary(emotion)
  const profile = normalizeCompanionExpressionProfile(coreState.expression)
  const expression = expressionContext(profile, { scope: safeMode })
  const life = lifeState || coreState.life || {}
  const topics = filteredTopics(sharedLife, safeMode)
  const events = filteredEvents(sharedLife, safeMode)
  const worldbookContext = (Array.isArray(matchedWorldbooks) ? matchedWorldbooks : []).slice(0, 12).map(item => text(item?.content, 700)).filter(Boolean)
  const safeJournalClues = (Array.isArray(journalClues) ? journalClues : []).slice(0, 2).map(item => text(`${item?.title || ''}：${item?.summary || ''}`, 180)).filter(Boolean)
  const blocks = [
    text(basePrompt, 2200),
    '【伴侣连续性】',
    `关系阶段：${STAGE_LABELS[relationship.stage] || STAGE_LABELS.familiar}。长期状态由主进程规则维护；你不能直接改变数值，只能在事实明确时提出候选事件。`,
    `当前状态：${presentation.tone}，可用精力${presentation.energy >= 65 ? '充足' : presentation.energy >= 35 ? '一般' : '较低'}。这是短期复合状态，不是永久人格。`,
    `生活状态：正在${ACTIVITY_LABELS[life.activity] || '进行本地生活安排'}。不得把模拟生活描述成真实外部行动。`,
    `表达策略：亲密表达${levelPhrase(expression.closeness)}；主动表达${levelPhrase(expression.initiative)}；情绪关怀${levelPhrase(expression.emotionalCare)}；身体亲密${levelPhrase(expression.physicalIntimacy)}；占有欲${levelPhrase(expression.possessiveness)}。`,
    safeMode === 'task' ? '当前为任务视图：保持任务、隐私和工具确认优先，不注入或推断 RP 成人状态。' : null,
    topics.length ? `未完话题：${topics.join('；')}` : null,
    events.length ? `近期重要共同经历：${events.join('；')}` : null,
    worldbookContext.length ? `【伴侣设定与连续性】\n${worldbookContext.map(item => `- ${item}`).join('\n')}` : null,
    safeJournalClues.length ? `【近期日记线索】\n${safeJournalClues.map(item => `- ${item}`).join('\n')}` : null,
    timeContext ? `当前时段：${text(timeContext.timeOfDay, 40)}；氛围：${text(timeContext.ambientMood, 100)}；表达提示：${text(timeContext.greetingStyle, 150)}。` : null,
    seasonalContext ? `当前季节：${text(seasonalContext.season, 40)}；季节提示：${text(seasonalContext.greetingStyle, 150)}${seasonalContext.festival?.label ? `；节日：${text(seasonalContext.festival.label, 50)}` : ''}。` : null,
    idleBehavior ? `当前待机行为：${text(idleBehavior.id, 40)}。可以自然体现，但不要逐字报告状态机。` : null,
    dream ? `梦境线索：${text(dream.text, 300)}。明确这是梦，不得当作现实事实。` : null,
    jealousy ? `克制在意：${text(jealousy.dialogue, 220)}。不限制用户现实社交，不惩罚、不威胁、不要求排他。` : null,
    safeMode === 'rp' && rpPrivateText ? `【RP 私有连续性】\n${text(rpPrivateText, 800)}` : null
  ].filter(Boolean)
  return blocks.join('\n').slice(0, 4000)
}
