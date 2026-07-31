import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spriteFrame, SPRITE_ACTIONS } from '../src/renderer/sprite-renderer.js'

test('2x2 sheet frames preserve aspect ratio inside a clipped surface', () => {
  assert.deepEqual(spriteFrame(SPRITE_ACTIONS.wave, 'file:///actions.webp', { width: 300, height: 390 }), {
    backgroundImage: 'url("file:///actions.webp")',
    backgroundSize: '200% 200%',
    backgroundPosition: '100% 0%',
    transform: 'translateX(-50%) scale(1.04)',
    width: '224.961px',
    height: '390px'
  })
  assert.equal(
    spriteFrame(SPRITE_ACTIONS.sleep, 'x', { width: 300, height: 390 }).backgroundPosition,
    '100% 100%'
  )
  assert.equal(
    spriteFrame(SPRITE_ACTIONS.work, 'x', { width: 300, height: 390 }).backgroundPosition,
    '0% 100%'
  )
  assert.equal(spriteFrame(SPRITE_ACTIONS.paw, 'x', { width: 300, height: 390 }).transform, 'translateX(-50%) scale(1.033)')
  assert.equal(spriteFrame(SPRITE_ACTIONS.drink, 'x', { width: 300, height: 390 }).transform, 'translateX(-50%) scale(1.033)')
})

test('touch and feed frames normalize visible character height to idle', () => {
  const idleVisibleHeight = 748 / 768
  for (const action of [SPRITE_ACTIONS.heart, SPRITE_ACTIONS.paw, SPRITE_ACTIONS.drink]) {
    const normalizedVisibleHeight = 724 / 768 * action.contentScale
    assert.ok(Math.abs(normalizedVisibleHeight - idleVisibleHeight) < 0.002)
  }
})

test('idle sprite uses a single image without sheet scaling', () => {
  assert.deepEqual(spriteFrame(SPRITE_ACTIONS.idle, 'file:///mascot.webp'), {
    backgroundImage: 'url("file:///mascot.webp")',
    backgroundSize: 'contain',
    backgroundPosition: 'center bottom',
    transform: 'translateX(-50%)',
    width: '100%',
    height: '100%'
  })
})

test('sprite scaling stays bottom anchored', async () => {
  const css = await readFile(fileURLToPath(new URL('../src/renderer/styles.css', import.meta.url)), 'utf8')
  assert.match(css, /\.sprite-surface\s*\{[^}]*transform-origin:\s*50% 100%/s)
})
