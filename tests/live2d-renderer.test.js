import test from 'node:test'
import assert from 'node:assert/strict'
import { live2dAvailability, fitLive2DModel, pickMotionGroup } from '../src/renderer/live2d-renderer.js'

test('Live2D reports missing Cubism Core instead of crashing', () => {
  const result = live2dAvailability({ PIXI: { live2d: { Live2DModel: {} } } })
  assert.equal(result.available, false)
  assert.match(result.reason, /Cubism Core/i)
})

test('Live2D is available only with Pixi plugin and Cubism Core', () => {
  const globals = { PIXI: { live2d: { Live2DModel: {} } }, Live2DCubismCore: {} }
  assert.equal(live2dAvailability(globals).available, true)
})

test('model fit keeps aspect ratio and anchors model to bottom center', () => {
  const result = fitLive2DModel({ width: 1000, height: 2000 }, { width: 320, height: 420 })
  assert.equal(result.scale, 0.21)
  assert.equal(result.x, 160)
  assert.equal(result.y, 420)
})

test('arbitrary model motion groups are selected by semantic action', () => {
  const groups = ['Idle', 'TapBody', 'FlickHead']
  assert.equal(pickMotionGroup(groups, 'touch'), 'TapBody')
  assert.equal(pickMotionGroup(groups, 'work'), 'Idle')
  assert.equal(pickMotionGroup(['Wave'], 'unknown'), 'Wave')
})
