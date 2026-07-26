import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/(?:([A-Za-z]):)/, '$1:').replace(/\//g, '\\')
const python = join(process.env.LOCALAPPDATA || '', 'hermes', 'hermes-agent', 'venv', 'Scripts', 'python.exe')
const script = join(root, 'scripts', 'transcribe_audio.py')

test('transcription helper reports its runtime capabilities as JSON', () => {
  const modelRoot = mkdtempSync(join(tmpdir(), 'kaltsit-whisper-'))
  const localModel = join(modelRoot, 'base')
  mkdirSync(localModel)
  writeFileSync(join(localModel, 'config.json'), '{}')
  const result = spawnSync(python, [script, '--probe', '--model-dir', modelRoot, '--model', 'base'], { encoding: 'utf8', env: { ...process.env, PYTHONPATH: '' } })
  assert.equal(result.status, 0, result.stderr)
  const payload = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1))
  assert.equal(payload.ok, true)
  assert.equal(payload.faster_whisper, true)
  assert.equal(payload.av, true)
  assert.equal(payload.model_path, localModel)
})
