import test from 'node:test'
import assert from 'node:assert/strict'
import { expressionContext, normalizeCompanionExpressionProfile } from '../src/core/companion-expression-profile.js'
import { normalizeWorkspacePreferences } from '../src/core/workspace-preferences.js'

test('expression profile clamps seven independent controls, removes unknown fields and is immutable', () => {
  const input = { independence: -4, closeness: 110, initiative: 60, possessivenessExpression: 55, dailyAttachmentExpression: 40, physicalIntimacyExpression: 88, emotionalCareExpression: 77, secret: true }
  const original = structuredClone(input)
  const profile = normalizeCompanionExpressionProfile(input)
  assert.deepEqual(input, original)
  assert.equal(profile.independence, 0)
  assert.equal(profile.closeness, 100)
  assert.equal(profile.physicalIntimacyExpression, 88)
  assert.equal('secret' in profile, false)
})

test('expression settings are stored separately from relationship growth values', () => {
  const workspace = normalizeWorkspacePreferences({ companion: { expression: { closeness: 91 }, relationship: { love: 100 } } })
  assert.equal(workspace.companion.expression.closeness, 91)
  assert.equal('relationship' in workspace.companion, false)
  assert.equal('love' in workspace.companion.expression, false)
})

test('cross-mode and fluctuation choices are allowlisted and task context remains isolated by default', () => {
  for (const crossMode of ['isolated', 'subtle', 'visible', 'shared']) assert.equal(normalizeCompanionExpressionProfile({ crossMode }).crossMode, crossMode)
  for (const fluctuationMode of ['growth-only', 'gentle-fluctuation', 'realistic']) assert.equal(normalizeCompanionExpressionProfile({ fluctuationMode }).fluctuationMode, fluctuationMode)
  const context = expressionContext(normalizeCompanionExpressionProfile({ physicalIntimacyExpression: 100, possessivenessExpression: 100 }), { scope: 'task' })
  assert.equal(context.allowAdultExpression, false)
  assert.equal(context.physicalIntimacy, 'off')
  assert.equal(context.possessiveness, 'off')
})
