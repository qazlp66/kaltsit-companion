import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { WorkspacePreferencesStore } from '../src/main/workspace-preferences-store.js'

test('workspace preference store saves normalized settings atomically and reloads them', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-workspace-'))
  const file = join(dir, 'workspace-preferences.json')
  const store = new WorkspacePreferencesStore(file)
  const saved = await store.save({ layout: { leftWidth: 333 }, rp: { model: 'gpt-5.5', worldbook_preset: 'legacy' }, apiKey: 'secret' })
  assert.equal(saved.layout.leftWidth, 333)
  assert.equal(saved.rp.model, 'gpt-5.5')
  assert.deepEqual(saved.rp.worldbook_presets, ['legacy'])
  assert.equal('apiKey' in saved, false)
  assert.deepEqual(await new WorkspacePreferencesStore(file).load(), saved)
})

test('workspace preference store recovers malformed JSON and preserves a corruption backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-workspace-'))
  const file = join(dir, 'workspace-preferences.json')
  await writeFile(file, '{broken', 'utf8')
  const store = new WorkspacePreferencesStore(file, { now: () => 1234 })
  const restored = await store.load()
  assert.equal(restored.version, 1)
  assert.equal(await readFile(`${file}.corrupt-1234`, 'utf8'), '{broken')
})

test('separate profile files remain isolated', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-workspace-'))
  const a = new WorkspacePreferencesStore(join(dir, 'a.json'))
  const b = new WorkspacePreferencesStore(join(dir, 'b.json'))
  await a.save({ appearance: { accent: '#112233' } })
  await b.save({ appearance: { accent: '#abcdef' } })
  assert.equal((await a.load()).appearance.accent, '#112233')
  assert.equal((await b.load()).appearance.accent, '#abcdef')
})
