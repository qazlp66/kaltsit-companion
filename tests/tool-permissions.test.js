import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeToolPermissions, normalizePathAllowlist, normalizeDomainAllowlist, decideToolPermission, inferToolRequest, inferUserToolRequest } from '../src/core/tool-permissions.js'

test('normalizes permission profiles and per-category overrides', () => {
  assert.deepEqual(normalizeToolPermissions({
    permissionProfile: 'fully-auto',
    categories: { fileRead: 'auto', terminal: 'ask', unknown: 'auto' }
  }), {
    permissionProfile: 'fully-auto',
    categories: { fileRead: 'auto', terminal: 'ask' },
    pathAllowlist: [], domainAllowlist: []
  })
  assert.equal(normalizeToolPermissions({ permissionProfile: 'bad' }).permissionProfile, 'low-risk-auto')
})

test('path allowlist rejects traversal, relative paths, and null bytes', () => {
  assert.deepEqual(normalizePathAllowlist(['D:\\ai', 'C:\\Users\\gxy\\Documents', '..\\secret', 'relative/path', 'D:\\ok\\..\\secret', 'D:\\bad\0x']), ['D:\\ai', 'C:\\Users\\gxy\\Documents'])
})

test('domain allowlist accepts normalized hostnames only', () => {
  assert.deepEqual(normalizeDomainAllowlist(['Example.COM', 'https://docs.example.com/path', '*.example.org', 'bad host', 'user:pass@example.net']), ['example.com', 'docs.example.com', '*.example.org'])
})

test('permission decision never bypasses Hermes safety layer', () => {
  assert.deepEqual(decideToolPermission({ category: 'fileRead', risk: 'low' }, { permissionProfile: 'ask-every-time' }), { action: 'ask', hermesConfirmationRequired: true })
  assert.deepEqual(decideToolPermission({ category: 'fileRead', risk: 'low' }, { permissionProfile: 'low-risk-auto' }), { action: 'allow-client', hermesConfirmationRequired: true })
  assert.deepEqual(decideToolPermission({ category: 'fileWrite', risk: 'high' }, { permissionProfile: 'low-risk-auto' }), { action: 'ask', hermesConfirmationRequired: true })
  assert.deepEqual(decideToolPermission({ category: 'terminal', risk: 'high' }, { permissionProfile: 'fully-auto' }), { action: 'allow-client', hermesConfirmationRequired: true })
})

test('category override and allowlists can deny before execution', () => {
  const preferences = normalizeToolPermissions({
    permissionProfile: 'fully-auto', categories: { terminal: 'deny' },
    pathAllowlist: ['D:\\ai'], domainAllowlist: ['example.com']
  })
  assert.equal(decideToolPermission({ category: 'terminal', risk: 'low' }, preferences).action, 'deny')
  assert.equal(decideToolPermission({ category: 'fileRead', risk: 'low', target: 'C:\\secret.txt' }, preferences).action, 'deny')
  assert.equal(decideToolPermission({ category: 'web', risk: 'low', target: 'https://evil.example' }, preferences).action, 'deny')
  assert.equal(decideToolPermission({ category: 'web', risk: 'low', target: 'https://example.com/docs' }, preferences).action, 'allow-client')
})

test('infers safe confirmation-card metadata without exposing raw payload', () => {
  assert.deepEqual(inferToolRequest('terminal', { command: 'rm -rf D:/tmp' }), {
    category: 'terminal', risk: 'high', action: '执行终端命令', target: 'D:/tmp', effect: '可能修改或删除本机数据'
  })
  assert.deepEqual(inferToolRequest('web_search', { query: 'today news' }), {
    category: 'web', risk: 'low', action: '访问网络', target: '', effect: '读取公开网络信息'
  })
  assert.doesNotMatch(JSON.stringify(inferToolRequest('send_message', { target: 'friend', api_key: 'secret' })), /secret/)
})

test('infers a conservative preflight request from user intent', () => {
  assert.deepEqual(inferUserToolRequest('删除 D:\\ai\\tmp.txt'), { category: 'fileWrite', risk: 'high', action: '修改或删除文件', target: 'D:\\ai\\tmp.txt', effect: '将修改本机文件' })
  assert.deepEqual(inferUserToolRequest('搜索今天的天气'), { category: 'web', risk: 'low', action: '访问网络', target: '', effect: '读取公开网络信息' })
  assert.equal(inferUserToolRequest('你好'), null)
})
