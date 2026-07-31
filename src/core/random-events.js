const EVENTS = Object.freeze([
  { id: 'reading-insight', category: 'reading', message: '刚才读到一段值得反复确认的内容。我先记下了，之后可以和你一起讨论。' },
  { id: 'work-note', category: 'work', message: '手头的工作出现了一个需要重新核对的细节。我已经把问题拆开，不会让它继续积压。' },
  { id: 'thinking-you', category: 'thinking', message: '整理记录时想起你之前说过的话。我没有打算催促，只是想确认你今天还好。' },
  { id: 'window-observation', category: 'observation', message: '窗外的光线变了。时间比预想中走得快，你也该稍微活动一下。' },
  { id: 'small-discovery', category: 'discovery', message: '发现一个小规律。现在还不足以下结论，但值得继续观察。' },
  { id: 'memory-return', category: 'memory', message: '刚才想起我们上次没说完的话。等你有空，我们可以接着谈。' }
])
export const RANDOM_EVENT_CATEGORIES = Object.freeze(EVENTS.map(item => item.category))

export function chooseRandomEvent({ now = new Date(), independence = 50, love = 50, userActive = false, recent = [], roll = Math.random() } = {}) {
  if (userActive) return null
  const probability = 0.05 * (1 - Math.max(0, Math.min(100, Number(independence))) / 100) * (1 + Math.max(0, Math.min(100, Number(love))) / 100)
  if (Number(roll) >= probability) return null
  const cutoff = new Date(now).getTime() - 24 * 3_600_000
  const blocked = new Set((Array.isArray(recent) ? recent : []).filter(item => new Date(item.at).getTime() > cutoff).map(item => item.category))
  const candidates = EVENTS.filter(item => !blocked.has(item.category))
  if (!candidates.length) return null
  const index = Math.min(candidates.length - 1, Math.floor(Math.max(0, Number(roll)) / Math.max(probability, 0.0001) * candidates.length))
  return { ...candidates[index], at: new Date(now).toISOString(), importance: 20, cooldownHours: 24 }
}
