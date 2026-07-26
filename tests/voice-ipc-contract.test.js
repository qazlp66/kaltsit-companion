import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const preload = await readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')
const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')

test('preload and main process expose the same native voice IPC contract', () => {
  for (const [method, channel] of [
    ['getVoiceCapabilities', 'companion:voice:capabilities'],
    ['createRealtimeSession', 'companion:voice:realtime-session'],
    ['transcribeAudio', 'companion:voice:transcribe'],
    ['synthesizeSpeech', 'companion:voice:synthesize'],
    ['startLipSync', 'companion:lipsync:start'],
    ['stopLipSync', 'companion:lipsync:stop']
  ]) {
    assert.match(preload, new RegExp(`${method}.*${channel}`), `${method} is missing from preload`)
    assert.match(main, new RegExp(`ipcMain\\.handle\\(['\"]${channel}['\"]`), `${channel} is missing from main`)
  }
})

test('microphone permission is restricted to the companion chat window', () => {
  assert.match(main, /setPermissionRequestHandler/)
  assert.match(main, /permission === ['"]media['"]/)
  assert.match(main, /webContents === chatWindow\.webContents/)
})
