import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WorldbookStore } from '../src/main/worldbook-store.js'
import { ConfigPresetStore } from '../src/main/config-preset-store.js'
import { matchCompanionWorldbooks } from '../src/core/companion-worldbook.js'
import { WorkspacePreferencesStore } from '../src/main/workspace-preferences-store.js'
import { composeCompanionPrompt } from '../src/main/companion-prompt-composer.js'
import { readFile } from 'node:fs/promises'

test('ST import converts common fields without granting relationship effects', async () => {
  const root = await mkdtemp(join(tmpdir(), 'worldbook-'))
  const store = new WorldbookStore(root, { direct: true })
  const book = await store.importFromSillyTavern({ name: '医疗部', entries: { 7: { uid: 7, key: ['检查'], content: '医疗部很安静。', insertion_order: 120, enabled: true, constant: false, comment: '场景' } } })
  assert.equal(book.type, 'scene')
  assert.equal(book.source, 'imported')
  assert.deepEqual(book.entries[0].keys, ['检查'])
  assert.equal(book.entries[0].priority, 120)
  assert.equal(book.entries[0].mode, 'keyword')
  assert.deepEqual(book.entries[0].sourceRefs, ['st:7'])
  assert.equal('relationshipDelta' in (book.entries[0].behavior || {}), false)
})

test('worldbook matcher enforces daily task and RP scopes and sorts priority', () => {
  const books = [
    { id: 'identity', type: 'identity', enabled: true, scope: ['daily', 'task', 'rp'], priority: 1000, entries: [{ id: 'always', mode: 'always', content: '保持凯尔希身份。', priority: 1, enabled: true, scope: ['daily', 'task', 'rp'] }] },
    { id: 'private', type: 'scene', enabled: true, scope: ['rp'], priority: 50, entries: [{ id: 'rp', mode: 'keyword', keys: ['私密'], content: 'RP私有内容', priority: 200, enabled: true, scope: ['rp'] }] },
    { id: 'daily', type: 'shared-life', enabled: true, scope: ['daily'], priority: 10, entries: [{ id: 'rest', mode: 'keyword', keys: ['休息'], content: '一起休息。', priority: 100, enabled: true, scope: ['daily'] }] }
  ]
  assert.deepEqual(matchCompanionWorldbooks({ text: '私密休息', mode: 'task', worldbooks: books }).map(item => item.entryId), ['always'])
  assert.deepEqual(matchCompanionWorldbooks({ text: '私密休息', mode: 'daily', worldbooks: books }).map(item => item.entryId), ['always', 'rest'])
  assert.deepEqual(matchCompanionWorldbooks({ text: '私密休息', mode: 'rp', worldbooks: books }).map(item => item.entryId), ['always', 'rp'])
})

test('worldbook store is profile isolated and CRUD safe', async () => {
  const root = await mkdtemp(join(tmpdir(), 'worldbook-'))
  const a = new WorldbookStore(root, { profile: 'a' })
  const b = new WorldbookStore(root, { profile: 'b' })
  await a.save({ id: 'wb-one', name: '一', type: 'scene', entries: [] })
  assert.deepEqual((await a.list()).map(item => item.id), ['wb-one'])
  assert.deepEqual(await b.list(), [])
  assert.equal(await a.remove('wb-one'), true)
})

test('built-in identity books cannot be overwritten or deleted through normal CRUD', async () => {
  const root = await mkdtemp(join(tmpdir(), 'worldbook-'))
  const store = new WorldbookStore(root, { direct: true })
  await store.save({ id: 'identity-core', name: '核心', type: 'identity', source: 'builtin', editable: false, entries: [{ id: 'e1', mode: 'always', content: '固定身份' }] })
  await assert.rejects(() => store.save({ id: 'identity-core', name: '覆盖', type: 'scene', entries: [] }), /read-only/)
  await assert.rejects(() => store.remove('identity-core'), /read-only/)
})

test('activating a preset changes RP and expression settings but preserves long-term relationship state', async () => {
  const root = await mkdtemp(join(tmpdir(), 'preset-'))
  const preferences = new WorkspacePreferencesStore(join(root, 'workspace.json'))
  const store = new ConfigPresetStore(root, { direct: true, workspacePreferencesStore: preferences })
  await store.save({ id: 'intimate', name: '亲密模式', rp: { model: 'MiniMax-M2.7', parameter_profile: 'creative', worldbook_presets: ['identity', 'night'] }, companion: { expression: { closeness: 88, independence: 25 } } })
  const relationship = { affection: 71, love: 64 }
  const result = await store.activate('intimate', { relationship })
  assert.deepEqual(result.relationship, relationship)
  assert.deepEqual(result.preferences.rp.worldbook_presets, ['identity', 'night'])
  assert.equal(result.preferences.companion.expression.closeness, 88)
  assert.equal(result.preferences.companion.expression.initiative, 45)
})

test('prompt composer injects matched worldbook context without exposing behavior deltas', () => {
  const prompt = composeCompanionPrompt({ basePrompt: '基础', mode: 'daily', matchedWorldbooks: [{ type: 'scene', content: '夜间应先安静陪伴。', behavior: { relationshipDelta: { love: 99 } } }] })
  assert.match(prompt, /伴侣设定与连续性/)
  assert.match(prompt, /夜间应先安静陪伴/)
  assert.doesNotMatch(prompt, /love|relationshipDelta|99/)
})

test('main and preload expose restricted worldbook, preset and typed-journal IPC', async () => {
  const [main, preload] = await Promise.all([
    readFile(new URL('../src/main/index.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')
  ])
  for (const channel of ['companion:worldbook:list', 'companion:worldbook:save', 'companion:worldbook:import', 'companion:preset:list', 'companion:preset:activate', 'companion:journal:listByType', 'companion:journal:trigger']) assert.match(main, new RegExp(channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(preload, /listWorldbooks/)
  assert.match(preload, /activatePreset/)
  assert.match(preload, /listJournalByType/)
})
