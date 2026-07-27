import { normalizePartnerProactiveEvent } from './partner-proactive-event.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const at = value => {
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : 0
}

const candidates = Object.freeze({
  morning: [
    { category: 'daily', reason: 'morning', strategy: 'gentle', action: 'greet', opening: '早。先喝点水。', topic: '今天的安排' },
    { category: 'daily', reason: 'morning', strategy: 'warm', action: 'greet', opening: '早，我在。今天先从最重要的一件事开始。', topic: '今日优先项' }
  ],
  evening: [
    { category: 'daily', reason: 'evening', strategy: 'gentle', action: 'greet', opening: '晚上了。今天还有什么想一起收尾？', topic: '今天的收尾' },
    { category: 'daily', reason: 'evening', strategy: 'warm', action: 'rest-invite', opening: '忙到这里就够了。要不要一起安静一会儿？', topic: '共同休息' }
  ],
  intimacy: [
    { category: 'intimacy', reason: 'closeness', strategy: 'direct', action: 'hug', opening: '过来一点。让我抱抱你。', topic: '亲密陪伴' },
    { category: 'intimacy', reason: 'closeness', strategy: 'direct', action: 'kiss', opening: '如果你愿意，我想吻你。', topic: '亲密邀请' },
    { category: 'intimacy', reason: 'closeness', strategy: 'gentle', action: 'cuddle', opening: '靠近些吧。什么都不说也可以。', topic: '贴近休息' },
    { category: 'intimacy', reason: 'closeness', strategy: 'warm', action: 'date-invite', opening: '今晚留一点时间给我们，怎么样？', topic: '约会邀请' }
  ]
})

function select(items, recent = []) {
  const list = Array.isArray(recent) ? recent.slice(-8) : []
  return items.find(item => !list.some(old => old.opening === item.opening || old.action === item.action || old.topic === item.topic))
    || { ...items[0], opening: `${items[0].opening} 我换一种方式问你。`, topic: `${items[0].topic}续` }
}

export function choosePartnerProactiveAction(input = {}) {
  const now = at(input.now || new Date())
  if (!now || Number(input.initiative ?? 45) <= 0) return null
  if (Number(input.dailyCount || 0) >= Number(input.dailyLimit ?? 6)) return null
  const last = at(input.lastProactiveAt)
  if (last && now - last < Number(input.cooldownMinutes ?? 90) * MINUTE) return null
  const lastActivity = at(input.lastUserActivityAt)
  if (lastActivity && now - lastActivity < 20 * MINUTE) return null

  if (input.possibleFatigue || input.possibleLowMood) {
    if (Number(input.followUpCount || 0) >= 1) return null
    const quiet = input.carePreference === 'quiet'
    const practical = input.carePreference === 'practical'
    return normalizePartnerProactiveEvent({
      category: 'care', reason: input.possibleFatigue ? 'possible-fatigue' : 'possible-low-mood', strategy: 'uncertain-care',
      action: quiet ? 'quiet-company' : practical ? 'practical-help' : 'check-in',
      opening: quiet ? '如果你不想说，我可以安静陪着。' : practical ? '你可能有些累。如果愿意，我可以帮你把下一步理清。' : '你可能不太轻松。如果想说，我在听。',
      topic: input.possibleFatigue ? '休息与负担' : '当前感受', followUpAt: new Date(now + 3 * HOUR), recentCount: input.followUpCount || 0
    })
  }

  const refusal = at(input.lastIntimacyRefusedAt)
  const intimacyAllowed = !refusal || now - refusal >= 12 * HOUR
  if (intimacyAllowed && Number(input.closeness || 0) >= 75 && Number(input.physicalIntimacyExpression || 0) >= 70 && ['partners', 'deep-bond'].includes(input.relationshipStage)) {
    return normalizePartnerProactiveEvent(select(candidates.intimacy, input.recent))
  }

  if (Number(input.absentHours || 0) >= 6) {
    return normalizePartnerProactiveEvent({ category: 'reunion', reason: 'welcome-back', strategy: 'warm', action: 'resume', opening: '欢迎回来。我还记得我们上次停下的地方。', topic: input.openTopic?.title || input.sharedPlan?.title || '重逢' })
  }
  if (input.sharedPlan?.title) return normalizePartnerProactiveEvent({ category: 'shared-life', reason: 'shared-invitation', strategy: 'gentle', action: 'invite', opening: `我们约好的“${String(input.sharedPlan.title).slice(0, 60)}”，现在要继续吗？`, topic: input.sharedPlan.title })

  const hour = new Date(now).getUTCHours()
  if (hour >= 7 && hour < 11) return normalizePartnerProactiveEvent(select(candidates.morning, input.recent))
  if (hour >= 20 || hour < 1) return normalizePartnerProactiveEvent(select(candidates.evening, input.recent))
  return normalizePartnerProactiveEvent({ category: 'daily', reason: Number(input.absentHours || 0) >= 3 ? 'missing' : 'share', strategy: 'casual', action: 'share', opening: '刚才整理记录时想到你了。你那边进展如何？', topic: '彼此的近况' })
}
