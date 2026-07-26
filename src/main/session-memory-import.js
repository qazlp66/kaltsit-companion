const MAX_LINE = 1000

const DURABLE_PREFIX = /^(用户|项目|桌宠|凯尔希|RP|任务|系统|世界书|配置|语音|记忆)/u
const TRANSIENT = /^(继续|ok|好的|已部署|已完成|下一步|当前|今天|明天|刚刚|运行|执行|测试|检查|修复|提交|发布|重启|服务|HTTP|错误|失败|成功)/iu
const NOISE = /^(\[tool:|\[OUT-OF-BAND|```|[-*#]\s*$)/u
const SECRET = /(api[_ -]?key|access[_ -]?token|refresh[_ -]?token|password|authorization|bearer\s+[a-z0-9._-]+)/iu

function cleanLine(value) {
  return String(value || '')
    .replace(/^[-*]\s+/, '')
    .replace(/^§\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LINE)
}

function durableLine(line) {
  if (!line || line.length < 8 || line.length > MAX_LINE) return false
  if (NOISE.test(line) || TRANSIENT.test(line) || SECRET.test(line)) return false
  if (!/[。；：]|\bis\b|uses?|prefers?|位于|采用|偏好|支持|隔离|默认/u.test(line)) return false
  return DURABLE_PREFIX.test(line)
}

export function normalizeImportedMemory(message, { sessionId = 'unknown' } = {}) {
  if (message?.role !== 'assistant') return null
  const line = String(message.content || '').split(/\r?\n/).map(cleanLine).find(durableLine)
  if (!line) return null
  return {
    content: line,
    category: 'session-summary',
    source: `hermes-session:${String(sessionId).slice(0, 96)}`,
    sensitivity: 'private',
    confidence: 0.75
  }
}

export function selectImportableMessages(messages = [], options = {}) {
  const selected = []
  const seen = new Set()
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role !== 'assistant') continue
    for (const raw of String(message.content || '').split(/\r?\n/)) {
      const content = cleanLine(raw)
      if (!durableLine(content)) continue
      const key = content.toLocaleLowerCase('zh-CN')
      if (seen.has(key)) continue
      seen.add(key)
      selected.push({
        content,
        category: 'session-summary',
        source: `hermes-session:${String(options.sessionId || 'unknown').slice(0, 96)}`,
        sensitivity: 'private',
        confidence: 0.75
      })
    }
  }
  return selected.slice(0, 200)
}
