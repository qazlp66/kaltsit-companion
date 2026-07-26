import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('pet HUD can be hidden independently while keeping a restore control', async () => {
  const [html, renderer, styles] = await Promise.all([
    read('../src/renderer/index.html'),
    read('../src/renderer/main.js'),
    read('../src/renderer/styles.css'),
  ])

  assert.match(html, /id="hud-toggle"/)
  assert.match(html, /aria-pressed="false"/)
  assert.match(renderer, /function renderHudVisibility/)
  assert.match(renderer, /shell\.classList\.toggle\('hud-hidden'/)
  assert.match(renderer, /localStorage\.setItem\('kaltsit-hud-hidden'/)
  assert.match(styles, /#pet-shell\.hud-hidden \.status-card/)
  assert.match(styles, /#pet-shell\.hud-hidden \.actions/)
  assert.match(styles, /#pet-shell\.hud-hidden #bubble/)
  assert.match(styles, /#pet-shell\.hud-hidden #pet-stage/)
})

test('pet window drag region is centered over the character instead of the outer body', async () => {
  const [html, styles] = await Promise.all([
    read('../src/renderer/index.html'),
    read('../src/renderer/styles.css'),
  ])

  assert.match(html, /id="pet-drag-zone"/)
  assert.match(styles, /body \{ -webkit-app-region: no-drag; \}/)
  assert.match(styles, /#pet-drag-zone \{/)
  assert.match(styles, /left: 50%/)
  assert.match(styles, /top: 50%/)
  assert.match(styles, /-webkit-app-region: drag/)
})
