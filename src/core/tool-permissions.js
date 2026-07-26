import path from 'node:path'

const PROFILES = new Set(['ask-every-time', 'low-risk-auto', 'fully-auto'])
const CATEGORIES = new Set(['fileRead', 'fileWrite', 'terminal', 'web', 'screen', 'schedule', 'remote', 'send'])
const OVERRIDES = new Set(['inherit', 'ask', 'auto', 'deny'])

export function normalizePathAllowlist(values) {
  const output = []
  for (const raw of Array.isArray(values) ? values : []) {
    const value = String(raw || '').trim()
    if (!/^[A-Za-z]:\\[^\0]*$/.test(value) || value.includes('\0')) continue
    const normalized = path.win32.normalize(value)
    const relative = path.win32.relative(path.win32.parse(normalized).root, normalized)
    if (!relative || relative.split('\\').includes('..') || value.split('\\').includes('..')) continue
    if (!output.some(item => item.toLowerCase() === normalized.toLowerCase())) output.push(normalized.replace(/\\$/, ''))
  }
  return output
}

export function normalizeDomainAllowlist(values) {
  const output = []
  for (const raw of Array.isArray(values) ? values : []) {
    let value = String(raw || '').trim().toLowerCase()
    if (!value || /\s|@/.test(value)) continue
    const wildcard = value.startsWith('*.')
    if (wildcard) value = value.slice(2)
    else if (/^https?:\/\//.test(value)) {
      try { value = new URL(value).hostname.toLowerCase() } catch { continue }
    }
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)) continue
    const normalized = wildcard ? `*.${value}` : value
    if (!output.includes(normalized)) output.push(normalized)
  }
  return output
}

export function normalizeToolPermissions(value = {}) {
  const categories = {}
  if (value.categories && typeof value.categories === 'object') {
    for (const [category, decision] of Object.entries(value.categories)) {
      if (CATEGORIES.has(category) && OVERRIDES.has(decision) && decision !== 'inherit') categories[category] = decision
    }
  }
  return {
    permissionProfile: PROFILES.has(value.permissionProfile) ? value.permissionProfile : 'low-risk-auto',
    categories,
    pathAllowlist: normalizePathAllowlist(value.pathAllowlist),
    domainAllowlist: normalizeDomainAllowlist(value.domainAllowlist)
  }
}

function pathAllowed(target, allowlist) {
  if (!allowlist.length) return true
  const normalized = path.win32.normalize(String(target || ''))
  return allowlist.some(root => {
    const relative = path.win32.relative(root, normalized)
    return relative === '' || (!relative.startsWith('..') && !path.win32.isAbsolute(relative))
  })
}

function domainAllowed(target, allowlist) {
  if (!allowlist.length) return true
  let hostname
  try { hostname = new URL(String(target || '')).hostname.toLowerCase() } catch { return false }
  return allowlist.some(domain => domain.startsWith('*.') ? hostname.endsWith(domain.slice(1)) && hostname !== domain.slice(2) : hostname === domain)
}

export function inferToolRequest(tool = '', summary = {}) {
  const name = String(tool || '').toLowerCase()
  const command = String(summary?.command || '')
  if (name.includes('terminal') || name.includes('execute')) {
    const destructive = /\b(?:rm|del|erase|format|shutdown|reboot|taskkill|kill)\b/i.test(command)
    const target = command.match(/(?:[A-Za-z]:[\\/][^\s'\"]+|\/[\w./-]+)/)?.[0] || ''
    return { category: 'terminal', risk: destructive ? 'high' : 'medium', action: '执行终端命令', target: target.slice(0, 240), effect: destructive ? '可能修改或删除本机数据' : '可能读取或更改本机状态' }
  }
  if (name.includes('web') || name.includes('search') || name.includes('fetch')) return { category: 'web', risk: 'low', action: '访问网络', target: String(summary?.url || '').slice(0, 240), effect: '读取公开网络信息' }
  if (name.includes('write') || name.includes('patch') || name.includes('delete')) return { category: 'fileWrite', risk: 'high', action: '修改文件', target: String(summary?.path || '').slice(0, 240), effect: '将修改本机文件' }
  if (name.includes('read') || name.includes('file')) return { category: 'fileRead', risk: 'low', action: '读取文件', target: String(summary?.path || '').slice(0, 240), effect: '读取本机文件内容' }
  if (name.includes('send') || name.includes('message')) return { category: 'send', risk: 'high', action: '向外部发送内容', target: String(summary?.target || '').slice(0, 240), effect: '将内容发送给外部目标' }
  if (name.includes('cron') || name.includes('schedule') || name.includes('reminder')) return { category: 'schedule', risk: 'medium', action: '创建定时任务', target: '', effect: '将在未来自动执行任务' }
  if (name.includes('screen') || name.includes('vision')) return { category: 'screen', risk: 'medium', action: '读取屏幕', target: '', effect: '分析当前屏幕画面' }
  return { category: 'remote', risk: 'medium', action: '调用工具', target: '', effect: '可能访问外部服务或系统资源' }
}

export function inferUserToolRequest(text = '') {
  const query = String(text || '').trim()
  if (!query) return null
  const pathTarget = query.match(/[A-Za-z]:[\\/][^\s，。；;]+/)?.[0] || ''
  if (/(?:删除|写入|修改|编辑|覆盖|重命名|移动).*(?:文件|目录|[A-Za-z]:\\)/i.test(query)) return { category: 'fileWrite', risk: 'high', action: '修改或删除文件', target: pathTarget, effect: '将修改本机文件' }
  if (/(?:读取|查看|打开).*(?:文件|目录|[A-Za-z]:\\)/i.test(query)) return { category: 'fileRead', risk: 'low', action: '读取文件', target: pathTarget, effect: '读取本机文件内容' }
  if (/(?:搜索|查询|网页|新闻|天气|网址|网站)/i.test(query)) return { category: 'web', risk: 'low', action: '访问网络', target: '', effect: '读取公开网络信息' }
  if (/(?:终端|命令|运行|执行|安装|卸载|关机|重启|进程|端口|磁盘|系统状态)/i.test(query)) return { category: 'terminal', risk: /(?:卸载|关机|重启|删除|终止)/.test(query) ? 'high' : 'medium', action: '执行终端命令', target: pathTarget, effect: '可能读取或更改本机状态' }
  if (/(?:发送|发给|上传|发布)/i.test(query)) return { category: 'send', risk: 'high', action: '向外部发送内容', target: '', effect: '将内容发送给外部目标' }
  if (/(?:提醒|定时|计划任务)/i.test(query)) return { category: 'schedule', risk: 'medium', action: '创建定时任务', target: '', effect: '将在未来自动执行任务' }
  if (/(?:截图|看屏|屏幕)/i.test(query)) return { category: 'screen', risk: 'medium', action: '读取屏幕', target: '', effect: '分析当前屏幕画面' }
  if (/(?:部署|服务器|远程服务)/i.test(query)) return { category: 'remote', risk: 'high', action: '操作远程服务', target: '', effect: '可能更改远程系统状态' }
  return null
}

export function decideToolPermission(request = {}, rawPreferences = {}) {
  const preferences = normalizeToolPermissions(rawPreferences)
  const base = { hermesConfirmationRequired: true }
  if (!CATEGORIES.has(request.category)) return { action: 'ask', ...base }
  const override = preferences.categories[request.category]
  if (override === 'deny') return { action: 'deny', ...base }
  if (request.target && ['fileRead', 'fileWrite'].includes(request.category) && !pathAllowed(request.target, preferences.pathAllowlist)) return { action: 'deny', ...base }
  if (request.target && request.category === 'web' && !domainAllowed(request.target, preferences.domainAllowlist)) return { action: 'deny', ...base }
  if (override === 'ask') return { action: 'ask', ...base }
  if (override === 'auto') return { action: 'allow-client', ...base }
  if (preferences.permissionProfile === 'ask-every-time') return { action: 'ask', ...base }
  if (preferences.permissionProfile === 'low-risk-auto' && request.risk !== 'low') return { action: 'ask', ...base }
  return { action: 'allow-client', ...base }
}
