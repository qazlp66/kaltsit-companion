import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('companion core smoke covers profile isolation, gifts, dates, offline life, RP isolation and deletion', async () => {
  const source = await readFile(new URL('../scripts/companion-core-smoke.mjs', import.meta.url), 'utf8')
  for (const token of ['profileIsolation', 'gift', 'date', 'settleOfflineLife', 'taskPrompt', 'deleteReferences']) assert.match(source, new RegExp(token))
  assert.doesNotMatch(source, /electron-builder|npm run dist/)
})

test('shared space smoke launches real Electron views and writes artifact screenshots', async () => {
  const source = await readFile(new URL('../scripts/shared-space-smoke.mjs', import.meta.url), 'utf8')
  assert.match(source, /COMPANION_SMOKE_WORKSPACE_VIEW/)
  assert.match(source, /COMPANION_USER_DATA_PATH/)
  assert.match(source, /--disable-gpu/)
  assert.match(source, /--no-sandbox/)
  assert.match(source, /COMPANION_SMOKE_WORKSPACE_SIZE/)
  assert.match(source, /720x500/)
  assert.match(source, /companion/)
  assert.match(source, /shared-space/)
  assert.match(source, /artifacts/)
  assert.doesNotMatch(source, /dist/)
})

test('workspace screenshot smoke exits before creating the mini chat window', async () => {
  const source = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  assert.match(source, /const workspaceSmoke = Boolean\(process\.env\.COMPANION_SMOKE_WORKSPACE_SCREENSHOT\)/)
  assert.match(source, /if \(!workspaceSmoke && !process\.env\.COMPANION_SMOKE_SCREENSHOT && !process\.env\.COMPANION_SMOKE_CHAT_SCREENSHOT\)/)
})
