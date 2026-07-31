import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('legacy pet actions preserve counters but relationship changes flow through companion events only', async () => {
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  assert.match(main, /legacyBondStore/)
  assert.match(main, /recordCompanionFact\(\{ type: 'task\.completed'/)
  assert.match(main, /recordCompanionFact\(\{ type: eventType/)
  assert.doesNotMatch(main, /bondStore\.save/)
})
