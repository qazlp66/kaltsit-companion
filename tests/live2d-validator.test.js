import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateModel3, validateArchiveEntries } from '../src/main/live2d-validator.js'

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'live2d-'))
  await mkdir(join(dir, 'textures'))
  await writeFile(join(dir, 'model.moc3'), 'moc')
  await writeFile(join(dir, 'textures', 'tex.png'), 'png')
  await writeFile(join(dir, 'idle.motion3.json'), '{}')
  const model = {
    Version: 3,
    FileReferences: {
      Moc: 'model.moc3',
      Textures: ['textures/tex.png'],
      Motions: { Idle: [{ File: 'idle.motion3.json' }] }
    }
  }
  const file = join(dir, 'avatar.model3.json')
  await writeFile(file, JSON.stringify(model))
  return { dir, file }
}

test('valid Cubism 3/4 model resolves required referenced files', async () => {
  const { file } = await fixture()
  const result = await validateModel3(file)
  assert.equal(result.valid, true)
  assert.equal(result.modelFile, file)
  assert.equal(result.references.length, 3)
})

test('model path traversal is rejected', async () => {
  const { file } = await fixture()
  const model = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'))
  model.FileReferences.Textures = ['../secret.png']
  await writeFile(file, JSON.stringify(model))
  const result = await validateModel3(file)
  assert.equal(result.valid, false)
  assert.match(result.errors.join(' '), /unsafe path/i)
})

test('archive entries reject traversal, absolute paths and oversized files', () => {
  assert.equal(validateArchiveEntries([{ name: '../evil', size: 1 }]).valid, false)
  assert.equal(validateArchiveEntries([{ name: 'C:/evil', size: 1 }]).valid, false)
  assert.equal(validateArchiveEntries([{ name: 'model/model3.json', size: 600_000_000 }]).valid, false)
  assert.equal(validateArchiveEntries([{ name: 'model/avatar.model3.json', size: 1024 }]).valid, true)
})
