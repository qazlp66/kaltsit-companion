import test from 'node:test'
import assert from 'node:assert/strict'
import { selectPreferredMicrophone } from '../src/core/microphone.js'

const devices = [
  { kind: 'audioinput', deviceId: 'default', label: 'Default - 麦克风 (Realtek(R) Audio)' },
  { kind: 'audioinput', deviceId: 'array', label: '麦克风阵列 (适用于数字麦克风的英特尔® 智音技术)' },
  { kind: 'audioinput', deviceId: 'jack', label: '麦克风 (Realtek(R) Audio)' }
]

test('prefers a persisted physical microphone', () => {
  assert.equal(selectPreferredMicrophone(devices, 'jack').deviceId, 'jack')
})

test('prefers an internal microphone array over a silent default jack', () => {
  assert.equal(selectPreferredMicrophone(devices).deviceId, 'array')
})

test('falls back to default when no microphone array exists', () => {
  assert.equal(selectPreferredMicrophone(devices.slice(0, 1)).deviceId, 'default')
})
