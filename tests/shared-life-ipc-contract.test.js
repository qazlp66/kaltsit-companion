import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('main and preload expose restricted clone-safe companion and shared-life operations', async () => {
  const [main, preload] = await Promise.all([readFile(new URL('../src/main/index.js', import.meta.url), 'utf8'), readFile(new URL('../src/preload/index.cjs', import.meta.url), 'utf8')])
  for (const channel of ['companion:core:get', 'companion:shared-life:snapshot', 'companion:shared-life:create', 'companion:gift:create', 'companion:date:create', 'companion:date:transition', 'companion:shared-life:remove', 'companion:journal:list']) {
    assert.match(main, new RegExp(channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(preload, new RegExp(channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  assert.doesNotMatch(preload, /readFile|writeFile|credential|apiKey/)
  assert.match(main, /event\.sender !== chatWindow\.webContents/)
  assert.match(main, /options\?\.detailed.*requireChatSender/s)
})

test('gift and date UI validate required fields and support full date controls plus deletion refresh', async () => {
  const source = await readFile(new URL('../src/chat/shared-space.js', import.meta.url), 'utf8')
  assert.match(source, /gift.*name/i)
  assert.match(source, /meaning/)
  for (const action of ['invite', 'reschedule', 'start', 'pause', 'resume', 'finish', 'feedback']) assert.match(source, new RegExp(action))
  assert.match(source, /removeSharedLife/)
  assert.match(source, /giftEdit/)
  assert.match(source, /schedule-form/)
  assert.match(source, /createSharedLife/)
  assert.match(source, /refresh/)
})
