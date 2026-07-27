import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CompanionCoreStore } from '../src/main/companion-core-store.js'
import { SharedLifeStore } from '../src/main/shared-life-store.js'
import { normalizeGift } from '../src/core/gift.js'
import { createDatePlan } from '../src/core/date-plan.js'
import { reduceDatePlan } from '../src/core/date-reducer.js'
import { settleOfflineLife } from '../src/core/life-simulation.js'
import { composeCompanionPrompt } from '../src/main/companion-prompt-composer.js'

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataRoot = await mkdtemp(join(tmpdir(), 'kaltsit-core-smoke-'))
const alpha = new CompanionCoreStore(dataRoot, { profile: 'alpha' })
const beta = new CompanionCoreStore(dataRoot, { profile: 'beta' })
const shared = new SharedLifeStore(dataRoot, { profile: 'alpha' })

await alpha.applyEvent({ id: 'task-1', type: 'task.completed', source: 'tool', scope: 'task', timestamp: '2026-07-26T10:00:00Z', metadata: { significance: 'major', title: '共同完成核心验证' } })
await alpha.applyEvent({ id: 'intimacy-1', type: 'intimacy.accepted', source: 'user', scope: 'rp-private', timestamp: '2026-07-26T10:30:00Z' })
const profileIsolation = (await alpha.load()).relationship.affection > (await beta.load()).relationship.affection
assert.equal(profileIsolation, true)

const gift = await shared.create('gifts', { ...normalizeGift({ name: '测试书签', source: 'user', meaning: '纪念共同验证', message: '留在这里', linkedEventId: 'shared-gift' }), sourceEventId: 'gift-1' })
assert.equal(gift.meaning, '纪念共同验证')

let date = createDatePlan({ id: 'date-smoke', title: '共同阅读', type: 'lightweight' })
for (const action of ['negotiate', 'plan', 'prepare', 'start', 'finish']) date = reduceDatePlan(date, { type: action, at: '2026-07-26T12:00:00Z' }).plan
const dateResult = reduceDatePlan(date, { type: 'complete', at: '2026-07-26T13:00:00Z' })
date = dateResult.plan
const sharedDateEvent = await shared.create('events', { ...dateResult.sharedEvent, sourceEventId: 'date-completed-1' })
assert.equal(date.status, 'completed')

const offlineFragments = settleOfflineLife({ from: '2026-07-24T10:00:00Z', to: '2026-07-26T10:00:00Z', dailyLimit: 2, maxDays: 2, energy: 70 })
assert.ok(offlineFragments.length > 0 && offlineFragments.length <= 4)

const coreState = await alpha.load()
const taskPrompt = composeCompanionPrompt({
  basePrompt: '任务验证', mode: 'task', coreState,
  sharedLife: { openTopics: [{ title: '继续验证', scope: 'daily' }], events: [{ title: 'RP 成人私密事件', scope: 'rp-private' }] },
  rpPrivateText: 'RP-PRIVATE-CONTEXT'
})
assert.doesNotMatch(taskPrompt, /RP 成人私密事件|RP-PRIVATE-CONTEXT|desire|possessiveness/)

await shared.create('anniversaries', { title: '约会纪念', sourceEventId: sharedDateEvent.id })
await shared.remove('events', sharedDateEvent.id)
const afterDelete = await shared.snapshot()
const deleteReferences = afterDelete.anniversaries.every(item => item.sourceEventId !== sharedDateEvent.id)
assert.equal(deleteReferences, true)

const report = {
  ok: true,
  profileIsolation,
  gift: { id: gift.id, meaning: gift.meaning },
  date: { id: date.id, status: date.status },
  settleOfflineLife: { count: offlineFragments.length, simulatedOnly: offlineFragments.every(item => item.simulated) },
  taskPrompt: { adultStateIsolated: !/RP-PRIVATE|desire|possessiveness/.test(taskPrompt), length: taskPrompt.length },
  deleteReferences
}
const output = join(projectRoot, 'artifacts', 'companion-core-smoke.json')
await mkdir(dirname(output), { recursive: true })
await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
process.stdout.write(`${JSON.stringify(report)}\n`)
