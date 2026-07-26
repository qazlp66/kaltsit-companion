import { randomUUID } from 'node:crypto'

const cleanText = (value, max = 8000) => String(value || '').trim().slice(0, max)

export function normalizeSessionMessage(value = {}) {
  if (value.pending) return null
  const role = ['user', 'assistant', 'system'].includes(value.role) ? value.role : 'system'
  const text = cleanText(value.text)
  if (!text) return null
  return { role, text, timestamp: Math.max(0, Number(value.timestamp) || Date.now()) }
}

export function normalizeChatSession(value = {}, { maxMessages = 200 } = {}) {
  return {
    id: /^[a-f0-9-]{20,64}$/i.test(String(value.id || '')) ? value.id : randomUUID(),
    title: cleanText(value.title || '新会话', 80),
    mode: value.mode === 'rp' ? 'rp' : 'task',
    favorite: Boolean(value.favorite),
    archived: Boolean(value.archived),
    createdAt: Math.max(0, Number(value.createdAt) || Date.now()),
    updatedAt: Math.max(0, Number(value.updatedAt) || Date.now()),
    messages: (Array.isArray(value.messages) ? value.messages : []).map(normalizeSessionMessage).filter(Boolean).slice(-maxMessages)
  }
}
