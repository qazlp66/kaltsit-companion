import test from 'node:test'
import assert from 'node:assert/strict'
import { initialToolCardState, reduceToolCardState, canRetryToolCard, toolCardView } from '../src/chat/tool-card.js'

test('tool card reducer preserves ordered lifecycle and elapsed time', () => {
  let state = initialToolCardState({ type: 'tool.started', toolCallId: 'c1', tool: 'terminal', summary: { command: 'date' }, retryable: false }, 1000)
  state = reduceToolCardState(state, { type: 'tool.progress', toolCallId: 'c1', progress: '正在检查' }, 1400)
  state = reduceToolCardState(state, { type: 'tool.completed', toolCallId: 'c1', result: { ok: true }, retryable: false }, 1800)
  assert.equal(state.status, 'completed')
  assert.equal(state.progress, '正在检查')
  assert.equal(state.durationMs, 800)
  assert.deepEqual(state.result, { ok: true })
})

test('tool card ignores stale transitions after a terminal state', () => {
  const started = initialToolCardState({ type: 'tool.started', toolCallId: 'c1', tool: 'web', summary: {}, retryable: true }, 100)
  const completed = reduceToolCardState(started, { type: 'tool.completed', toolCallId: 'c1', result: 'ok' }, 200)
  assert.equal(reduceToolCardState(completed, { type: 'tool.progress', toolCallId: 'c1', progress: 'late' }, 300), completed)
})

test('retry is shown only for retryable failed tools, never completed actions', () => {
  let state = initialToolCardState({ type: 'tool.started', toolCallId: 'c1', tool: 'web', summary: {}, retryable: true }, 100)
  state = reduceToolCardState(state, { type: 'tool.failed', toolCallId: 'c1', error: 'timeout', retryable: true }, 200)
  assert.equal(canRetryToolCard(state), true)
  const completed = reduceToolCardState({ ...state, status: 'running' }, { type: 'tool.completed', toolCallId: 'c1', result: 'ok', retryable: true }, 300)
  assert.equal(canRetryToolCard(completed), false)
})

test('tool card view exposes bounded display data without message text', () => {
  const state = initialToolCardState({ type: 'tool.started', toolCallId: 'c1', tool: 'terminal', summary: { command: 'date' } }, 100)
  const view = toolCardView(state, 350)
  assert.deepEqual(view, {
    id: 'c1', tool: 'terminal', status: 'running', statusLabel: '执行中', detail: '{"command":"date"}', elapsed: '0.3 秒', retryable: false
  })
  assert.equal('messageText' in view, false)
})
