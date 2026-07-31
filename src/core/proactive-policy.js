const MINUTE = 60_000
const HOUR = 60 * MINUTE
import { choosePartnerProactiveAction } from './partner-proactive-policy.js'

function time(value) {
  const parsed = new Date(value).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function localHour(now, timezoneOffsetMinutes) {
  return new Date(time(now) + Number(timezoneOffsetMinutes || 0) * MINUTE).getUTCHours()
}

function localDayKey(now) {
  const d = new Date(time(now))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseEntryTime(timeStr, now) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  const d = new Date(time(now))
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

export function chooseProactiveAction(input = {}) {
  if (input.companion && typeof input.companion === 'object') {
    const selected = choosePartnerProactiveAction({ ...input, ...input.companion })
    return selected ? { ...selected, type: `partner.${selected.category}`, priority: selected.category === 'care' ? 'normal' : 'low', message: selected.opening } : null
  }
  const now = time(input.now || new Date())
  if (!now) return null
  const hour = localHour(now, input.timezoneOffsetMinutes)
  const quietStart = Number(input.quietStartHour ?? 23)
  const quietEnd = Number(input.quietEndHour ?? 7)
  const inQuietHours = quietStart > quietEnd
    ? hour >= quietStart || hour < quietEnd
    : hour >= quietStart && hour < quietEnd
  if (inQuietHours) return null
  if (Number(input.dailyCount || 0) >= Number(input.dailyLimit ?? 6)) return null

  const activeAgo = now - time(input.lastUserActivityAt)
  if (time(input.lastUserActivityAt) && activeAgo < Number(input.idleMinutes ?? 30) * MINUTE) return null

  const proactiveAgo = now - time(input.lastProactiveAt)
  if (time(input.lastProactiveAt) && proactiveAgo < Number(input.cooldownMinutes ?? 90) * MINUTE) return null

  if (hour >= 11 && hour <= 16) {
    return { type: 'wellbeing.break', priority: 'low', message: '已经持续一段时间了。起来活动一下，补充水分。' }
  }
  if (hour >= 7 && hour < 11) {
    return { type: 'routine.morning', priority: 'low', message: '早。先确认今天最重要的一件事，再开始行动。' }
  }
  return { type: 'routine.evening', priority: 'low', message: '今天还有什么需要收尾？不要把疲劳当成效率。' }
}

export function findDueTimemapEntry(input = {}) {
  const now = time(input.now || new Date())
  if (!now) return null
  const dayKey = localDayKey(now)
  const entries = Array.isArray(input.entries) ? input.entries : []
  for (const entry of entries) {
    if (entry.enabled === false) continue
    const target = parseEntryTime(entry.time, now)
    if (target === null) continue
    if (target > now) continue
    const dueWindow = target + 5 * MINUTE
    if (now > dueWindow) continue
    if (entry.type === 'daily') {
      if (entry.lastFiredDay === dayKey) continue
    } else {
      if (entry.lastFiredDay) continue
    }
    return { id: entry.id, title: entry.title, message: entry.message, type: entry.type, time: entry.time }
  }
  return null
}

export function shouldAutoScreenGlance(input = {}) {
  const now = time(input.now || new Date())
  if (!now) return null
  const idleSeconds = Number(input.idleSeconds || 0)
  if (idleSeconds > 300) return null
  const last = time(input.lastGlanceAt)
  const interval = Number(input.intervalMinutes ?? 5) * MINUTE
  if (last && now - last < interval) return null
  const hour = localHour(now, input.timezoneOffsetMinutes)
  if (hour >= 23 || hour < 7) return null
  return { type: 'vision.auto-glance', reason: 'scheduled' }
}
