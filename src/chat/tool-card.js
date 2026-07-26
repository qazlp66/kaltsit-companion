const TERMINAL = new Set(['completed', 'failed'])
const STATUS_LABELS = { running: '执行中', completed: '已完成', failed: '失败' }

function display(value) {
  if (typeof value === 'string') return value.slice(0, 800)
  try { return JSON.stringify(value ?? {}).slice(0, 800) } catch { return '[无法显示]' }
}

export function initialToolCardState(event, now = Date.now()) {
  if (event?.type !== 'tool.started') throw new Error('tool card must start with tool.started')
  return {
    id: String(event.toolCallId || ''),
    tool: String(event.tool || 'tool'),
    status: 'running',
    summary: event.summary ?? {},
    progress: '',
    result: null,
    error: '',
    retryable: Boolean(event.retryable),
    startedAt: now,
    updatedAt: now,
    durationMs: 0
  }
}

export function reduceToolCardState(state, event, now = Date.now()) {
  if (!state || !event || event.toolCallId !== state.id || TERMINAL.has(state.status)) return state
  if (event.type === 'tool.progress') return { ...state, progress: String(event.progress || '').slice(0, 800), updatedAt: now, durationMs: Math.max(0, now - state.startedAt) }
  if (event.type === 'tool.completed') return { ...state, status: 'completed', result: event.result ?? null, retryable: false, updatedAt: now, durationMs: Math.max(0, now - state.startedAt) }
  if (event.type === 'tool.failed') return { ...state, status: 'failed', error: String(event.error || '工具执行失败').slice(0, 800), retryable: Boolean(event.retryable), updatedAt: now, durationMs: Math.max(0, now - state.startedAt) }
  return state
}

export function canRetryToolCard(state) {
  return state?.status === 'failed' && state.retryable === true
}

export function toolCardView(state, now = Date.now()) {
  const elapsedMs = state.status === 'running' ? Math.max(0, now - state.startedAt) : state.durationMs
  const detail = state.error || state.progress || (state.status === 'completed' ? display(state.result) : display(state.summary))
  return {
    id: state.id,
    tool: state.tool,
    status: state.status,
    statusLabel: STATUS_LABELS[state.status] || state.status,
    detail,
    elapsed: `${(elapsedMs / 1000).toFixed(1)} 秒`,
    retryable: canRetryToolCard(state)
  }
}

export function boundedToolTaskMetadata(state) {
  return {
    id: state.id,
    tool: state.tool.slice(0, 120),
    status: state.status,
    durationMs: Math.min(Math.max(0, Number(state.durationMs) || 0), 86_400_000),
    summary: display(state.summary).slice(0, 500),
    result: state.status === 'completed' ? display(state.result).slice(0, 500) : undefined,
    error: state.status === 'failed' ? state.error.slice(0, 500) : undefined,
    retryable: canRetryToolCard(state)
  }
}
