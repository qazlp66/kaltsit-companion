import test from 'node:test'
import assert from 'node:assert/strict'
import { responsivePanelState } from '../src/core/responsive-workbench.js'
import { readFile } from 'node:fs/promises'

test('narrow workbench starts with both side panels collapsed so the active workspace remains visible', () => {
  assert.deepEqual(responsivePanelState({ width: 720, leftCollapsed: false, rightCollapsed: false }), { compact: true, leftCollapsed: true, rightCollapsed: true })
})

test('compact collapsed class combinations keep a one-column center workspace', async () => {
  const css = await readFile(new URL('../src/chat/workbench.css', import.meta.url), 'utf8')
  assert.match(css, /@media\(max-width:900px\)[\s\S]*nav-collapsed\.inspector-collapsed\{grid-template-columns:minmax\(300px,1fr\)\}/)
})

test('narrow workbench opens only the requested overlay and wide workbench follows saved preferences', () => {
  assert.deepEqual(responsivePanelState({ width: 720, compactOpen: 'left' }), { compact: true, leftCollapsed: false, rightCollapsed: true })
  assert.deepEqual(responsivePanelState({ width: 980, leftCollapsed: false, rightCollapsed: true }), { compact: false, leftCollapsed: false, rightCollapsed: true })
})
