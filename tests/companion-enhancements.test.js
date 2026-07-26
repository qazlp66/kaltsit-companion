import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('pet motion reducer exposes bounded companion states', async () => {
  const { createPetMotionState, reducePetMotion } = await import('../src/core/pet-motion-state.js')
  assert.equal(createPetMotionState().current, 'idle')
  assert.equal(reducePetMotion(createPetMotionState(), { type: 'voice.listening' }).current, 'listening')
  assert.equal(reducePetMotion(createPetMotionState(), { type: 'voice.thinking' }).current, 'thinking')
  assert.equal(reducePetMotion(createPetMotionState(), { type: 'voice.speaking' }).current, 'speaking')
  assert.equal(reducePetMotion({ current: 'speaking' }, { type: 'interaction.touch' }).current, 'speaking')
  assert.equal(reducePetMotion({ current: 'error' }, { type: 'motion.reset' }).current, 'idle')
})

test('pet scale is clamped to 30-160 percent in ten-percent steps with adaptive native sizing', async () => {
  const { normalizePetScale, petWindowSizeForScale } = await import('../src/core/pet-scale.js')
  assert.equal(normalizePetScale(0.1), 0.3)
  assert.equal(normalizePetScale(0.34), 0.3)
  assert.equal(normalizePetScale(1.26), 1.3)
  assert.equal(normalizePetScale(2), 1.6)
  assert.deepEqual(petWindowSizeForScale(0.3), { width: 280, height: 360, scale: 0.3 })
  assert.deepEqual(petWindowSizeForScale(1), { width: 360, height: 540, scale: 1 })
})

test('renderer and preload expose motion, scale, background voice and complete chat controls', async () => {
  const [petHtml, petJs, petCss, chatHtml, chatJs, preload, main, windowConfig] = await Promise.all([
    read('../src/renderer/index.html'), read('../src/renderer/main.js'), read('../src/renderer/styles.css'),
    read('../src/chat/index.html'), read('../src/chat/app.js'), read('../src/preload/index.cjs'), read('../src/main/index.js'),
    read('../src/main/window-config.js')
  ])
  assert.match(petHtml, /id="pet-scale-down"/)
  assert.match(petHtml, /id="pet-scale-up"/)
  assert.match(petHtml, /id="background-voice-status"/)
  assert.match(petJs, /onPetMotion/)
  assert.match(petJs, /setPetScale/)
  assert.match(petHtml, /id="pet-scale-layer"/)
  assert.match(petHtml, /id="pet-drag-zone"/)
  assert.match(petJs, /scaleBand/)
  assert.match(petCss, /data-scale-band="compact"/)
  assert.match(petCss, /data-scale-band="tiny"/)
  assert.match(petCss, /#pet-scale-layer/)
  assert.match(petCss, /#pet-scale-layer\s*\{[\s\S]*?width:\s*306px;[\s\S]*?height:\s*440px;/)
  assert.doesNotMatch(petCss, /#pet-scale-layer\s*\{[\s\S]*?\b(?:vw|vh)\b/)
  assert.doesNotMatch(petCss, /#pet:hover\s*\{[^}]*scale\(/)
  assert.doesNotMatch(petCss, /@keyframes pet-speak\s*\{[^}]*\}[^}]*scale\(/)
  assert.match(windowConfig, /resizable:\s*false/)
  assert.match(chatHtml, /id="background-voice"/)
  assert.match(chatHtml, /id="stop-generation"/)
  assert.match(chatHtml, /id="retry-last"/)
  assert.match(chatHtml, /id="clear-history"/)
  assert.match(chatJs, /chat-history-task/)
  assert.match(chatJs, /background-voice-enabled/)
  assert.match(chatJs, /setPetMotion/)
  assert.match(preload, /setPetMotion/)
  assert.match(preload, /setPetScale/)
  assert.match(main, /companion:pet-motion:set/)
  assert.match(main, /companion:pet-scale:set/)
})
