import test from 'node:test'
import assert from 'node:assert/strict'
import { decideRealityLink, normalizeRealityLinkPermissions, recordRealityAccess } from '../src/core/reality-link-permissions.js'
import { normalizeWorkspacePreferences } from '../src/core/workspace-preferences.js'
import { readFile } from 'node:fs/promises'

test('reality links normalize permanent, once and denied grants per capability', () => {
  const value = normalizeRealityLinkPermissions({ calendar: 'always', weather: 'once', activity: 'denied' })
  assert.equal(decideRealityLink(value, { capability: 'calendar' }).allowed, true)
  assert.equal(decideRealityLink(value, { capability: 'weather' }).consumeOnce, true)
  assert.equal(decideRealityLink(value, { capability: 'activity' }).allowed, false)
  assert.equal(normalizeWorkspacePreferences({ companion: { realityLinks: value } }).companion.realityLinks.calendar, 'always')
})

test('sensitive app blacklist denies access and access log stores bounded reasons, not raw content', () => {
  const permissions = normalizeRealityLinkPermissions({ activity: 'always', blockedApps: ['Password Manager', 'Bank'] })
  assert.equal(decideRealityLink(permissions, { capability: 'activity', appName: 'My Password Manager' }).allowed, false)
  const logged = recordRealityAccess(permissions, { capability: 'activity', reason: '判断是否适合主动打扰', rawScreen: 'secret pixels' })
  assert.equal(logged.accessLog[0].reason, '判断是否适合主动打扰')
  assert.doesNotMatch(JSON.stringify(logged), /secret pixels/)
})

test('unauthorized and failed links return local simulation fallback without fabricated external results', () => {
  const denied = decideRealityLink(normalizeRealityLinkPermissions(), { capability: 'weather' })
  assert.deepEqual(denied, { allowed: false, consumeOnce: false, fallback: 'local-simulation', reason: 'not-authorized' })
  const failed = decideRealityLink(normalizeRealityLinkPermissions({ weather: 'always' }), { capability: 'weather', available: false })
  assert.equal(failed.fallback, 'local-simulation')
  assert.equal('result' in failed, false)
})

test('workbench provides per-capability permission controls and a sensitive-app blacklist', async () => {
  const [html, app, main] = await Promise.all([readFile(new URL('../src/chat/index.html', import.meta.url), 'utf8'), readFile(new URL('../src/chat/app.js', import.meta.url), 'utf8'), readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')])
  for (const capability of ['calendar', 'weather', 'activity', 'screen', 'tasks', 'media']) assert.match(html, new RegExp(`reality-${capability}`))
  assert.match(html, /reality-blocked-apps/)
  assert.match(app, /realityLinks/)
  assert.match(app, /setRealityLinks/)
  assert.match(main, /capturePrimaryScreen\(\)[\s\S]{0,800}consumeRealityAccess\('screen'/)
  assert.match(main, /activityTracker\.start[\s\S]{0,500}consumeRealityAccess\('activity'/)
})
