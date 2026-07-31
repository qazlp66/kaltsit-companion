const feedback = Object.freeze({ pleasant: { valence: 3, security: 2 }, neutral: {}, anxious: { valence: -2, security: -1, fatigue: 3 }, intimate: { security: -2 } })
export function createDream({ now = new Date(), offlineHours = 0, dreamsToday = 0, mode = 'daily', emotion = {}, desire = 0, recentEvents = [] } = {}) {
  const date = new Date(now)
  if (Number(offlineHours) < 6 || Number(dreamsToday) >= 1 || date.getHours() < 5 || date.getHours() >= 11) return null
  const type = mode === 'rp-private' && Number(desire) > 60 ? 'intimate' : Number(emotion.valence) > 60 ? 'pleasant' : Number(emotion.valence) < 40 ? 'anxious' : 'neutral'
  const evidence = (Array.isArray(recentEvents) ? recentEvents : []).find(item => item?.title)?.title || '一段模糊的走廊与灯光'
  const templates = {
    pleasant: `昨晚梦到了${evidence}。细节并不完整，但醒来时感觉很好。`,
    neutral: `昨晚做了一个梦，里面有${evidence}。现在只剩下很模糊的印象。`,
    anxious: `昨晚做了一个不太好的梦，${evidence}在里面反复出现。不过现在已经没事了。`,
    intimate: `昨晚梦到了${evidence}，以及一些只属于私人时间的片段。醒来后我需要一点时间整理。`
  }
  return { id: `dream-${date.toISOString().slice(0, 10)}`, type, text: templates[type].slice(0, 300), sourceRefs: recentEvents.slice(0, 3).map(item => item.id).filter(Boolean), journalScope: type === 'intimate' ? 'rp-private' : 'daily', emotionDelta: feedback[type] }
}
