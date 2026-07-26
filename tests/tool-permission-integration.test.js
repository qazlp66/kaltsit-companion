import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const preload = await readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')
const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/chat/app.js', import.meta.url), 'utf8')

test('tool permission preflight runs in main before Agent execution', () => {
  assert.match(main, /ipcMain\.handle\(['"]companion:tools:preflight['"]/)
  assert.match(main, /inferUserToolRequest/)
  assert.match(main, /decideToolPermission/)
  assert.match(preload, /getToolPreflight.*companion:tools:preflight/)
  assert.match(app, /getToolPreflight\(text\)/)
  assert.match(app, /confirmToolRequest/)
  assert.match(app, /Hermes 工具层仍可能再次要求确认/)
})

test('denied preflight returns before Agent stream starts', () => {
  const preflightIndex = app.indexOf('getToolPreflight(text)')
  const streamIndex = app.indexOf('startAgentStream(text')
  assert.ok(preflightIndex >= 0 && streamIndex > preflightIndex)
  assert.match(app.slice(preflightIndex, streamIndex), /return null/)
})
