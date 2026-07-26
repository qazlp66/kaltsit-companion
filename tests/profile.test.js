import test from 'node:test'
import assert from 'node:assert/strict'
import { parseProfileName, profileDescriptorName } from '../src/core/profile.js'

test('profile name accepts explicit CLI and environment values', () => {
  assert.equal(parseProfileName(['app.exe', '--profile=doctor']), 'doctor')
  assert.equal(parseProfileName(['app.exe', '--profile', 'qq-main']), 'qq-main')
  assert.equal(parseProfileName(['app.exe'], 'vision_test'), 'vision_test')
})

test('profile name rejects traversal and unsafe characters', () => {
  assert.equal(parseProfileName(['app.exe', '--profile=../../bad']), 'default')
  assert.equal(parseProfileName(['app.exe', '--profile=含空格']), 'default')
  assert.equal(parseProfileName(['app.exe', '--profile=']), 'default')
})

test('each profile gets a distinct bridge descriptor', () => {
  assert.equal(profileDescriptorName('default'), 'bridge.json')
  assert.equal(profileDescriptorName('doctor'), 'bridge-doctor.json')
})
