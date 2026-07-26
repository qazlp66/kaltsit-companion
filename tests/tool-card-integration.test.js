import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const preload = await readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')
const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/chat/app.js', import.meta.url), 'utf8')
const css = await readFile(new URL('../src/chat/workbench.css', import.meta.url), 'utf8')

test('main streams normalized Agent events only to the requesting chat window', () => {
  assert.match(main, /ipcMain\.handle\(['"]companion:agent:stream['"]/)
  assert.match(main, /agentClient\.runEventStream/)
  assert.match(main, /event\.sender\.send\(['"]companion:agent:stream-event['"]/)
})

test('preload exposes cancellable Agent stream callbacks without credentials', () => {
  assert.match(preload, /startAgentStream/)
  assert.match(preload, /companion:agent:stream-event/)
  assert.match(preload, /companion:agent:stream/)
  assert.doesNotMatch(preload, /API_SERVER_KEY|Authorization/)
})

test('full chat consumes Agent events into tool timeline cards', () => {
  assert.match(app, /from ['"]\.\/tool-card\.js['"]/)
  assert.match(app, /startAgentStream/)
  assert.match(app, /tool\.started/)
  assert.match(app, /#tool-timeline/)
  assert.match(css, /\.tool-card/)
  assert.match(css, /tool-card.*completed|\.tool-card\.completed/)
})
