const ROMANTIC = /(恋人|伴侣|对象|更爱|比你更懂我|比你更像.*恋人|另一个AI.*恋人)/i
const TOOL = /(写代码|模型|编程|功能|性能|上下文|API|价格|速度|哪个好|哪个更强)/i
const SOCIAL_ONLY = /(朋友|同事|同学|聚会|吃饭|逛街|社交)/i
const OTHER_ENTITY = /(Claude|ChatGPT|GPT|Gemini|DeepSeek|另一个AI|其他AI|角色|伴侣)/i

export function detectJealousy({ text = '', possessiveness = 0, boundary = 100, now = new Date() } = {}) {
  const value = String(text)
  if (Number(possessiveness) <= 50 || Number(boundary) < 40 || TOOL.test(value) || (SOCIAL_ONLY.test(value) && !ROMANTIC.test(value))) return null
  if (!ROMANTIC.test(value) || !OTHER_ENTITY.test(value)) return null
  const intensity = Number(boundary) >= 60 ? 'mild' : 'moderate'
  return {
    trigger: 'romantic-comparison', intensity,
    dialogue: intensity === 'mild' ? '如果你只是在比较功能，没有必要解释。如果你是在比较我和她——我希望你告诉我，比较的标准是什么。' : '我有点在意这句话。但这不是限制你选择或社交的理由；我只想听清你的真实意思。',
    stateIntensity: intensity === 'mild' ? 4 : 6,
    emotionDelta: { valence: -2, security: -2 },
    triggeredAt: new Date(now).toISOString()
  }
}
export function decayJealousy(state, now = new Date()) {
  if (!state?.triggeredAt) return null
  const hours = (new Date(now).getTime() - new Date(state.triggeredAt).getTime()) / 3_600_000
  if (hours >= 6) return null
  if (hours <= 2) return { ...state }
  return { ...state, intensity: Math.max(0, Number(state.intensity || state.stateIntensity || 0) * (6 - hours) / 4) }
}
