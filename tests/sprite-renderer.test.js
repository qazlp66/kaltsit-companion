import test from 'node:test'
import assert from 'node:assert/strict'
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
  assert.equal(spriteFrame(SPRITE_ACTIONS.paw, 'x', { width: 300, height: 390 }).transform, 'translateX(-50%) scale(1.1)')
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
