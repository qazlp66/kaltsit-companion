import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')

test('chat toggle IPC never returns BrowserWindow objects', () => {
  assert.match(main, /async function toggleChatWindow\(\)/)
  assert.match(main, /await createChatWindow\(\); return true/)
  assert.match(main, /ipcMain\.handle\(['"]companion:chat:toggle['"], \(\) => toggleChatWindow\(\)\)/)
  assert.doesNotMatch(main, /return createChatWindow\(\)/)
})
