import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { clampFloatingPosition, createMiniWindowOptions, miniWindowSize, positionMiniWindow } from '../src/main/mini-window-config.js'

test('mini chat window is an isolated always-on-top utility surface', () => {
  const options = createMiniWindowOptions('/tmp/preload.js')
  assert.equal(options.width, 400)
  assert.equal(options.height, 300)
  assert.equal(options.transparent, true)
  assert.equal(options.frame, false)
  assert.equal(options.alwaysOnTop, true)
  assert.equal(options.skipTaskbar, true)
  assert.equal(options.resizable, false)
  assert.equal(options.webPreferences.contextIsolation, true)
  assert.equal(options.webPreferences.nodeIntegration, false)
  assert.equal(options.webPreferences.sandbox, true)
})

test('collapsed mini chat uses a native floating-orb hit area', () => {
  assert.deepEqual(miniWindowSize(true), { width: 76, height: 76 })
  assert.deepEqual(miniWindowSize(false), { width: 620, height: 96 })
})

test('dragged floating chat is clamped inside the active work area', () => {
  const area = { x: -1920, y: -120, width: 1920, height: 1080 }
  assert.deepEqual(
    clampFloatingPosition({ x: -2300, y: 1000 }, { width: 620, height: 96 }, area),
    { x: -1920, y: 864 },
  )
})

test('mini chat prefers the left of the pet and swaps sides near the screen edge', () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 }
  assert.deepEqual(
    positionMiniWindow({ x: 1500, y: 420, width: 360, height: 540 }, { width: 400, height: 300 }, area),
    { x: 1090, y: 484 },
  )
  assert.deepEqual(
    positionMiniWindow({ x: 20, y: 20, width: 360, height: 540 }, { width: 400, height: 300 }, area),
    { x: 390, y: 84 },
  )
})

test('mini chat position stays inside multi-monitor work area', () => {
  const area = { x: -1920, y: -120, width: 1920, height: 1080 }
  const position = positionMiniWindow(
    { x: -1910, y: -100, width: 360, height: 540 },
    { width: 400, height: 300 },
    area,
  )
  assert.equal(position.x, -1540)
  assert.equal(position.y, -36)
})

test('main process exposes structured-clone-safe mini chat lifecycle IPC', async () => {
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  const preload = await readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')
  assert.match(main, /async function createMiniChatWindow\(\{ collapsed = miniCollapsed \} = \{\}\)/)
  assert.match(main, /async function toggleMiniChatWindow\(\)/)
  assert.match(main, /companion:mini-chat:toggle/)
  assert.match(main, /companion:mini-chat:collapse/)
  assert.match(main, /companion:mini-chat:open-full/)
  assert.match(main, /companion:mini-chat:move/)
  assert.match(main, /clampFloatingPosition/)
  assert.match(main, /miniAnchor/)
  assert.match(main, /const size = miniWindowSize\(miniCollapsed\)/)
  assert.match(main, /miniWindow\.setBounds\(\{ \.\.\.miniWindow\.getBounds\(\), \.\.\.size \}\)/)
  assert.match(main, /await createMiniChatWindow\(\{ collapsed: true \}\)/)
  assert.doesNotMatch(main, /return createMiniChatWindow\(\)/)
  assert.match(preload, /toggleMiniChat/)
  assert.match(preload, /setMiniChatCollapsed/)
  assert.match(preload, /moveMiniChat/)
  assert.doesNotMatch(preload, /require\(['"]node:crypto['"]\)/, 'sandboxed mini-chat preload cannot require node:crypto')
  assert.match(preload, /openFullChat/)
})

test('mini chat renderer provides quick send, mode, collapse and full-chat controls', async () => {
  const html = await readFile(new URL('../src/mini-chat/index.html', import.meta.url), 'utf8')
  const renderer = await readFile(new URL('../src/mini-chat/main.js', import.meta.url), 'utf8')
  const styles = await readFile(new URL('../src/mini-chat/styles.css', import.meta.url), 'utf8')
  const petHtml = await readFile(new URL('../src/renderer/index.html', import.meta.url), 'utf8')
  const petRenderer = await readFile(new URL('../src/renderer/main.js', import.meta.url), 'utf8')
  assert.match(html, /id="mini-messages"/)
  assert.match(html, /id="mini-input"/)
  assert.match(html, /id="mini-mode"/)
  assert.match(html, /id="mini-collapse"/)
  assert.match(html, /id="mini-full"/)
  assert.match(html, /id="mini-orb"/)
  assert.match(html, /id="mini-drag"/)
  assert.match(html, /id="strip-avatar"/)
  assert.match(html, /class="strip-avatar"/)
  assert.match(html, /src="\.\/quick-chat-orb\.webp"/)
  assert.match(renderer, /window\.companion\.sendChat/)
  assert.match(renderer, /window\.companion\.setChatMode/)
  assert.match(renderer, /window\.companion\.setMiniChatCollapsed/)
  assert.match(renderer, /event\.key === 'Enter'/)
  assert.match(renderer, /document\.body\.classList\.toggle\('orb-mode', collapsed\)/)
  assert.match(renderer, /orbShell\.addEventListener\('click'/)
  assert.match(renderer, /stripAvatar\.addEventListener\('click'/)
  assert.match(renderer, /const DRAG_THRESHOLD = 5/)
  assert.match(renderer, /pointerdown/)
  assert.match(renderer, /pointermove/)
  assert.match(renderer, /window\.companion\.moveMiniChat/)
  assert.match(styles, /backdrop-filter: blur\(24px\) saturate\(1\.35\)/)
  assert.match(styles, /grid-template-columns: 44px 52px minmax\(0, 1fr\) 42px 64px/)
  assert.match(styles, /body\.orb-mode \.mini-shell/)
  const shellRule = styles.match(/\.mini-shell\s*\{[^}]+\}/s)?.[0] || ''
  assert.match(shellRule, /-webkit-app-region:\s*drag/)
  assert.match(styles, /button,\s*textarea\s*\{[^}]*-webkit-app-region:\s*no-drag/s)
  assert.match(petHtml, /id="quick-chat"/)
  assert.match(petRenderer, /toggleMiniChat/)
})
