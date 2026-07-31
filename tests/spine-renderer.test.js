import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { calculateSpineFit, hideSpineSlotsByPrefix, loadSpineRuntime, SpineRenderer, spineAvailability } from '../src/renderer/spine-renderer.js'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const petMarkup = await readFile(join(root, 'src', 'renderer', 'index.html'), 'utf8')
const petSource = await readFile(join(root, 'src', 'renderer', 'main.js'), 'utf8')

test('Spine runtime loader loads base before runtime from packaged vendor paths', async () => {
  const loaded = []
  const globals = {
    PIXI: {},
    document: {
      scripts: [],
      createElement: () => ({}),
      head: {
        append(script) {
          loaded.push(script.src)
          if (script.src.endsWith('spine-base.js')) globals.PIXI.spine = { TextureAtlas: class TextureAtlas {} }
          if (script.src.endsWith('spine-runtime-3.8.js')) globals.PIXI.spine38 = { Spine: class Spine {} }
          script.onload()
        }
      }
    }
  }
  assert.equal(await loadSpineRuntime(globals), true)
  assert.deepEqual(loaded, ['./vendor/spine-base.js', './vendor/spine-runtime-3.8.js'])
  assert.equal(spineAvailability(globals).available, true)
})

test('official Esperanta Spine triplets are non-empty and atlas pages exist', async () => {
  const dir = join(root, 'assets', 'spine', 'kaltsit-esperanta')
  for (const stem of ['build_char_1052_kalts2', 'dyn_illust_char_1052_kalts2']) {
    const skel = await stat(join(dir, `${stem}.skel`))
    const atlas = await readFile(join(dir, `${stem}.atlas`), 'utf8')
    const png = await stat(join(dir, `${stem}.png`))
    assert.ok(skel.size > 100_000, `${stem}.skel`)
    assert.ok(png.size > 100_000, `${stem}.png`)
    assert.match(atlas, new RegExp(`${stem}\\.png`))
  }
})

test('SpineRenderer exposes one semantic play method without overriding it', () => {
  const renderer = new SpineRenderer(null, {})
  assert.equal(typeof renderer.play, 'function')
  assert.equal(renderer.play('idle'), null)
  assert.equal(typeof renderer.playAction, 'function')
})

test('Spine fit enlarges the isolated character while preserving its bottom-center anchor', () => {
  assert.deepEqual(calculateSpineFit({ x: -100, y: -50, width: 500, height: 400 }, 306, 440, 1.55), {
    scale: 0.8224,
    x: 45.63,
    y: 134.15
  })
})

test('Esperanta integration requests the reviewed 155 percent subject scale', () => {
  assert.match(petSource, /subjectScale:\s*1\.55/)
})

test('pet HUD exposes an explicit sprite switch that restores the small character', () => {
  assert.match(petMarkup, /id="sprite"[^>]*>[\s\S]*?<span>小人<\/span>/)
  assert.match(petSource, /querySelector\('#sprite'\)\.addEventListener\('click',[\s\S]*?await activateSprite\(\)/)
})

test('subject-only Spine mode hides all ST-prefixed M3 slots and keeps HM character slots', () => {
  const slots = [
    { data: { name: 'HM_Body' }, color: { a: 1 }, attachment: { id: 'body' } },
    { data: { name: 'ST_Head' }, color: { a: 1 }, attachment: { id: 'm3-head' } },
    { data: { name: 'ST_Long_A' }, color: { a: 1 }, attachment: { id: 'm3-tail' } }
  ]
  assert.deepEqual(hideSpineSlotsByPrefix({ slots }, 'ST_'), ['ST_Head', 'ST_Long_A'])
  assert.equal(slots[0].color.a, 1)
  assert.equal(slots[1].color.a, 0)
  assert.equal(slots[2].color.a, 0)
  assert.deepEqual(slots[0].attachment, { id: 'body' })
  assert.equal(slots[1].attachment, null)
  assert.equal(slots[2].attachment, null)
  assert.match(petSource, /hideSlotPrefix:\s*'ST_'/)
})