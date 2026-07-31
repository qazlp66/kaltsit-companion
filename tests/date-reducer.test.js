import test from 'node:test'
import assert from 'node:assert/strict'
import { createDatePlan } from '../src/core/date-plan.js'
import { reduceDatePlan } from '../src/core/date-reducer.js'

test('date lifecycle advances through negotiation, planning, preparation, active, feedback and completion', () => {
  let plan = createDatePlan({ id: 'd1', title: '共同阅读', type: 'lightweight' })
  for (const action of ['negotiate', 'plan', 'prepare', 'start', 'finish', 'complete']) plan = reduceDatePlan(plan, { type: action, at: '2026-07-26T12:00:00Z' }).plan
  assert.equal(plan.status, 'completed')
  const result = reduceDatePlan(plan, { type: 'archive', at: '2026-07-26T13:00:00Z' })
  assert.equal(result.sharedEvent, null)
})

test('refusal, reschedule, pause, resume and cancellation never emit negative relationship events', () => {
  for (const action of ['decline', 'reschedule', 'pause', 'resume', 'cancel']) {
    const result = reduceDatePlan(createDatePlan({ id: `d-${action}`, title: '夜谈' }), { type: action, at: '2026-07-26T12:00:00Z' })
    assert.equal(result.relationshipEvent, null, action)
  }
})

test('completion emits one shared event and real-world coordination requires permission without claiming arrival', () => {
  let plan = createDatePlan({ id: 'd2', title: '城市散步计划', type: 'reality-assisted', realityPermission: 'denied' })
  assert.throws(() => reduceDatePlan(plan, { type: 'plan', at: '2026-07-26T12:00:00Z' }), /permission/i)
  plan = createDatePlan({ id: 'd3', title: '天气规划', type: 'reality-assisted', realityPermission: 'allowed' })
  for (const action of ['negotiate', 'plan', 'prepare', 'start', 'finish']) plan = reduceDatePlan(plan, { type: action, at: '2026-07-26T12:00:00Z' }).plan
  const result = reduceDatePlan(plan, { type: 'complete', at: '2026-07-26T13:00:00Z' })
  assert.equal(result.sharedEvent.type, 'date')
  assert.doesNotMatch(JSON.stringify(result), /真实到达|已经到了/)
})
