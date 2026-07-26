import test from 'node:test'
import assert from 'node:assert/strict'
import { createWindowOptions, clampWindowPosition } from '../src/main/window-config.js'

test('desktop pet window is transparent, isolated and not shown in taskbar', () => {
  const options = createWindowOptions('/tmp/preload.js')
  assert.equal(options.transparent, true)
  assert.equal(options.frame, false)
  assert.equal(options.alwaysOnTop, true)
  assert.equal(options.skipTaskbar, true)
  assert.equal(options.webPreferences.contextIsolation, true)
  assert.equal(options.webPreferences.nodeIntegration, false)
  assert.equal(options.webPreferences.sandbox, true)
})

test('saved window position is clamped inside work area', () => {
  assert.deepEqual(
    clampWindowPosition({ x: 5000, y: -100, width: 360, height: 540 }, { x: 0, y: 0, width: 1920, height: 1040 }),
    { x: 1560, y: 0 }
  )
})
