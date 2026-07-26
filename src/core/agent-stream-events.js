const TEXT_LIMIT = 16_000
const SUMMARY_STRING_LIMIT = 320
const SUMMARY_JSON_LIMIT = 1_200
const SECRET_KEY = /(?:authorization|api[-_]?key|token|secret|password|cookie|credential)/i
const SECRET_VALUE = /(?:bearer\s+[a-z0-9._~+\/-]+|sk-[a-z0-9_-]{12,})/gi

const boundedText = (value, limit = TEXT_LIMIT) => String(value ?? '').slice(0, limit)
const first = (...values) => values.find(value => value !== undefined && value !== null && value !== '')

function redactString(value) {
  return boundedText(value, SUMMARY_STRING_LIMIT).replace(SECRET_VALUE, '[redacted]')
}

function safeSummary(value, depth = 0) {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return redactString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (depth >= 3) return '[bounded]'
  if (Array.isArray(value)) return value.slice(0, 12).map(item => safeSummary(item, depth + 1))
  if (typeof value === 'object') {
    const output = {}
    for (const [key, item] of Object.entries(value).slice(0, 24)) {
      output[key] = SECRET_KEY.test(key) ? '[redacted]' : safeSummary(item, depth + 1)
    }
    const encoded = JSON.stringify(output)
    return encoded.length <= SUMMARY_JSON_LIMIT ? output : { summary: `${encoded.slice(0, SUMMARY_JSON_LIMIT)}…` }
  }
  return redactString(value)
}

function eventType(payload) {
  const raw = first(payload?.type, payload?.event, payload?.event_type)
  const aliases = {
    'response.created': 'response.started',
    'response.output_text.delta': 'text.delta',
    'message.delta': 'text.delta',
    'run.started': 'response.started',
    'tool_call.started': 'tool.started',
    'tool_call.progress': 'tool.progress',
    'tool_call.completed': 'tool.completed',
    'tool_call.failed': 'tool.failed',
    'run.completed': 'response.completed',
    'run.failed': 'response.error',
    'run.cancelled': 'response.error',
    'response.done': 'response.completed',
    error: 'response.error'
  }
  return aliases[raw] || raw
}

function responseId(payload) {
  return boundedText(first(payload?.response_id, payload?.responseId, payload?.response?.id), 160)
}

function toolCallId(payload) {
  return boundedText(first(payload?.tool_call_id, payload?.toolCallId, payload?.call_id, payload?.id, payload?.tool_call?.id), 160)
}

export function normalizeAgentStreamPayload(payload) {
  if (!payload || typeof payload !== 'object') return []
  const delta = payload?.choices?.[0]?.delta
  const compatibleText = first(delta?.content, delta?.text)
  if (compatibleText) return [{ type: 'text.delta', text: boundedText(compatibleText) }]
  if (payload?.error && (payload?.hermes?.failed || payload?.choices?.[0]?.finish_reason === 'error')) {
    return [{ type: 'response.error', error: redactString(first(payload.error?.message, payload.error, 'Agent 请求失败')) }]
  }

  const type = eventType(payload)
  if (type === 'response.started') return [{ type, responseId: responseId(payload) }]
  if (type === 'text.delta') {
    const text = first(payload?.delta, payload?.text, payload?.content, payload?.data?.delta)
    return text ? [{ type, text: boundedText(text) }] : []
  }
  if (type === 'tool.started') {
    return [{
      type,
      toolCallId: toolCallId(payload) || `${boundedText(first(payload?.run_id, 'run'), 80)}:${boundedText(first(payload?.tool_name, payload?.tool, payload?.name, 'tool'), 80)}`,
      tool: boundedText(first(payload?.tool_name, payload?.tool, payload?.name, payload?.tool_call?.name), 120),
      summary: safeSummary(first(payload?.arguments, payload?.parameters, payload?.input, payload?.tool_call?.arguments, payload?.preview ? { preview: payload.preview } : {})),
      retryable: Boolean(payload?.retryable)
    }]
  }
  if (type === 'tool.progress') {
    return [{ type, toolCallId: toolCallId(payload), progress: redactString(first(payload?.progress, payload?.message, payload?.summary, '')) }]
  }
  if (type === 'tool.completed') {
    return [{ type, toolCallId: toolCallId(payload) || `${boundedText(first(payload?.run_id, 'run'), 80)}:${boundedText(first(payload?.tool_name, payload?.tool, payload?.name, 'tool'), 80)}`, result: safeSummary(first(payload?.output, payload?.result, payload?.data, payload?.error ? { error: payload.error, duration: payload.duration } : { duration: payload?.duration })), retryable: Boolean(payload?.retryable) }]
  }
  if (type === 'tool.failed') {
    return [{ type, toolCallId: toolCallId(payload), error: redactString(first(payload?.error?.message, payload?.error, payload?.message, '工具执行失败')), retryable: Boolean(payload?.retryable) }]
  }
  if (type === 'response.completed') {
    const event = { type, responseId: responseId(payload) || boundedText(payload?.run_id, 160) }
    if (payload?.output) event.text = boundedText(payload.output)
    return [event]
  }
  if (type === 'response.error') return [{ type, error: redactString(first(payload?.error?.message, payload?.error, payload?.message, type === 'run.cancelled' ? '请求已取消' : 'Agent 请求失败')) }]
  return []
}

export function summarizeAgentEvent(value) {
  return safeSummary(value)
}
