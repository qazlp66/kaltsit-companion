import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const characterRoot = join(root, 'assets', 'character')

function pngDimensions(buffer) {
  assert.equal(buffer.subarray(1, 4).toString('ascii'), 'PNG')
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

test('character image manifest includes twelve transparent actions and two approved variants', async () => {
  const manifest = JSON.parse(await readFile(join(characterRoot, 'manifest.json'), 'utf8'))
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.actions.length, 12)
  assert.equal(new Set(manifest.actions.map(item => item.id)).size, 12)
  assert.deepEqual(
    manifest.actions.map(item => item.id),
    ['stern', 'wave', 'work', 'sleep', 'heart', 'paw', 'drink', 'cuddle', 'walk-left', 'walk-right', 'jump', 'land']
  )
  assert.equal(manifest.appearanceVariants.length, 2)
  assert.deepEqual(manifest.appearanceVariants.map(item => item.id), ['summer-lightweight', 'cheongsam-evening'])
  assert.ok(manifest.appearanceVariants.every(item => item.runtimeStatus === 'pre-rig-reference'))

  for (const entry of [...manifest.actions, ...manifest.appearanceVariants]) {
    const path = join(characterRoot, entry.file)
    const buffer = await readFile(path)
    assert.equal(sha256(buffer), entry.sha256, `${entry.file} hash`)
    assert.deepEqual(pngDimensions(buffer), { width: entry.width, height: entry.height }, `${entry.file} dimensions`)
  }
})

test('user-approved appearance turnarounds are preserved byte-for-byte in both project asset packs', async () => {
  const pairs = [
    ['variants/summer-lightweight-turnaround.png', 'live2d/variants/05-swimsuit-turnaround.png'],
    ['variants/cheongsam-evening-turnaround.png', 'live2d/variants/06-cheongsam-turnaround.png']
  ]
  for (const [characterPath, live2dPath] of pairs) {
    const current = await readFile(join(characterRoot, characterPath))
    const live2d = await readFile(join(root, 'assets', live2dPath))
    assert.equal(sha256(current), sha256(live2d), characterPath)
  }
})

test('extended character pack preserves all 36 reviewed transparent assets', async () => {
  const extendedRoot = join(characterRoot, 'extended')
  const manifest = JSON.parse(await readFile(join(extendedRoot, 'manifest.json'), 'utf8'))
  assert.equal(manifest.assets.length, 36)
  assert.equal(new Set(manifest.assets.map(item => item.id)).size, 36)
  assert.deepEqual(
    Object.fromEntries(['expressions', 'default-actions', 'memory-modes', 'config-profiles', 'outfit-actions'].map(group => [group, manifest.assets.filter(item => item.group === group).length])),
    { expressions: 12, 'default-actions': 8, 'memory-modes': 4, 'config-profiles': 4, 'outfit-actions': 8 }
  )
  for (const entry of manifest.assets) {
    const buffer = await readFile(join(extendedRoot, entry.file))
    assert.equal(entry.mode, 'RGBA', entry.file)
    assert.equal(sha256(buffer), entry.sha256, `${entry.file} hash`)
    assert.deepEqual(pngDimensions(buffer), { width: entry.width, height: entry.height }, `${entry.file} dimensions`)
  }
})
