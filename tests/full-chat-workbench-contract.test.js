import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const html = await readFile(new URL('../src/chat/index.html', import.meta.url), 'utf8')
const css = `${await readFile(new URL('../src/chat/styles.css', import.meta.url), 'utf8')}\n${await readFile(new URL('../src/chat/workbench.css', import.meta.url), 'utf8')}`
const app = await readFile(new URL('../src/chat/app.js', import.meta.url), 'utf8')

test('full chat defines distinct three-column Agent workbench landmarks', () => {
  for (const id of ['workbench-nav', 'workbench-conversation', 'workbench-inspector']) {
    assert.match(html, new RegExp(`id=["']${id}["']`))
  }
  assert.match(html, /data-workbench-tab=["']sessions["']/)
  assert.match(html, /data-workbench-tab=["']tasks["']/)
  assert.match(html, /data-inspector-tab=["']run["']/)
  assert.match(html, /data-inspector-tab=["']voice["']/)
  assert.match(html, /id=["']toggle-workbench-nav["']/)
  assert.match(html, /id=["']toggle-workbench-inspector["']/)
})

test('workbench keeps existing voice, message and composer contracts in center column', () => {
  const center = html.match(/id=["']workbench-conversation["'][\s\S]*?<\/section>\s*<aside id=["']workbench-inspector["']/)?.[0] || ''
  for (const id of ['messages', 'call-strip', 'composer', 'input', 'send']) assert.match(center, new RegExp(`id=["']${id}["']`))
})

test('workbench provides responsive drawers and preference persistence hooks', () => {
  assert.match(css, /@media\s*\(max-width:\s*900px\)/)
  assert.match(css, /@media\s*\(max-width:\s*720px\)/)
  assert.match(app, /getWorkspacePreferences/)
  assert.match(app, /setWorkspacePreferences/)
  assert.match(app, /leftWidth/)
  assert.match(app, /rightWidth/)
})
