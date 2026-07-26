import test from 'node:test'
import assert from 'node:assert/strict'
import { pickExpression, pickMotionGroup } from '../src/renderer/live2d-renderer.js'

test('pickExpression finds happy expression by emotion label', () => {
  const expressions = [{ name: 'happy' }, { name: 'sad' }, { name: 'angry' }]
  assert.equal(pickExpression(expressions, 'happy'), 'happy')
  assert.equal(pickExpression(expressions, 'sad'), 'sad')
  assert.equal(pickExpression(expressions, 'angry'), 'angry')
})

test('pickExpression falls back to default for unknown emotion', () => {
  const expressions = [{ name: 'default' }, { name: 'happy' }]
  assert.equal(pickExpression(expressions, 'unknown_emotion'), 'default')
})

test('pickExpression returns null for empty list', () => {
  assert.equal(pickExpression([], 'happy'), null)
  assert.equal(pickExpression(null, 'happy'), null)
})

test('pickExpression handles string array format', () => {
  const expressions = ['smile', 'cry', 'idle']
  assert.equal(pickExpression(expressions, 'happy'), 'smile')
  assert.equal(pickExpression(expressions, 'relaxed'), 'idle')
})

test('pickMotionGroup includes drink action', () => {
  const groups = ['TapBody', 'Idle', 'FlickHead']
  assert.equal(pickMotionGroup(groups, 'drink'), 'TapBody')
  assert.equal(pickMotionGroup(groups, 'wave'), 'TapBody')
  assert.equal(pickMotionGroup(groups, 'work'), 'Idle')
})
