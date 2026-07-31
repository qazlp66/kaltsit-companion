import { randomUUID } from 'node:crypto'

export const LIFE_ACTIVITIES = Object.freeze(['working', 'reading', 'resting', 'organizing', 'solitude', 'waiting'])
const LABELS = Object.freeze({ working: '处理内部工作记录', reading: '安静阅读', resting: '休息恢复精力', organizing: '整理共同记录', solitude: '保留一段独处时间', waiting: '为共同计划做准备' })

export function chooseLifeActivity(input = {}) {
  const now = new Date(input.now || Date.now())
  const hour = Number.isFinite(now.getTime()) ? now.getUTCHours() : 12
  const energy = Math.max(0, Math.min(100, Number(input.energy) || 50))
  const independence = Math.max(0, Math.min(100, Number(input.independence) || 50))
  const fatigue = Math.max(0, Math.min(100, Number(input.emotion?.fatigue) || 100 - energy))
  const hasPlan = Array.isArray(input.sharedSchedules) && input.sharedSchedules.some(item => ['planned', 'preparing', 'active'].includes(item?.status))
  let activity
  if (energy < 30 || fatigue > 75 || hour >= 22 || hour < 6) activity = 'resting'
  else if (hasPlan && independence < 60) activity = 'waiting'
  else if (independence >= 80 && hour >= 17) activity = 'solitude'
  else if (hour >= 8 && hour < 13) activity = 'working'
  else if (hour >= 13 && hour < 17) activity = 'reading'
  else activity = 'organizing'
  return {
    activity, summary: LABELS[activity], simulated: true, updatedAt: now.toISOString(),
    roomLocation: null, activityPose: null, ambientState: null
  }
}

export function settleOfflineLife(input = {}) {
  const from = new Date(input.from).getTime()
  const to = new Date(input.to).getTime()
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return []
  const dailyLimit = Math.max(1, Math.min(6, Number(input.dailyLimit) || 3))
  const days = Math.max(1, Math.min(Math.max(1, Number(input.maxDays) || 3), Math.ceil((to - from) / 86_400_000)))
  const fragments = []
  for (let day = 0; day < days; day += 1) {
    for (let index = 0; index < dailyLimit; index += 1) {
      const at = new Date(Math.min(to, from + day * 86_400_000 + (9 + index * 4) * 3_600_000))
      const state = chooseLifeActivity({ ...input, now: at, energy: Math.max(25, Number(input.energy || 70) - day * 4 - index * 3) })
      fragments.push({ id: randomUUID(), ...state, occurredAt: at.toISOString(), kind: 'simulated-life' })
    }
  }
  return fragments
}
