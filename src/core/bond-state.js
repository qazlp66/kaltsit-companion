export const BOND_VERSION = 2
export const BOND_MAX = 1000

export const BOND_STAGES = Object.freeze([
  { id: 'calm', label: '冷静', threshold: 0 },
  { id: 'observing', label: '观察', threshold: 100 },
  { id: 'familiar', label: '熟悉', threshold: 300 },
  { id: 'relaxed', label: '放松', threshold: 550 },
  { id: 'trusted', label: '信赖', threshold: 700 },
  { id: 'close', label: '亲近', threshold: 800 },
  { id: 'attuned', label: '默契', threshold: 950 },
  { id: 'bonded', label: '羁绊', threshold: 1000 }
])

const int = (value, fallback = 0) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const clamp = (value, min, max) => Math.max(min, Math.min(max, int(value, min)))

export function defaultBondState() {
  return {
    version: BOND_VERSION,
    trust: 0,
    mood: 70,
    energy: 80,
    streak: 1,
    daily: { date: '', touchPoints: 0, feedCount: 0, taskCount: 0, firstInteraction: false },
    inventory: {},
    achievements: [],
    dialogue: [],
    claimedMilestones: [],
    counters: { touches: 0, feeds: 0, tasks: 0 }
  }
}

export function normalizeBondState(input = {}) {
  const base = defaultBondState()
  const daily = input.daily && typeof input.daily === 'object' ? input.daily : {}
  return {
    ...base,
    ...input,
    version: BOND_VERSION,
    trust: clamp(input.trust, 0, BOND_MAX),
    mood: clamp(input.mood ?? base.mood, 0, 100),
    energy: clamp(input.energy ?? base.energy, 0, 100),
    streak: Math.max(1, int(input.streak, 1)),
    daily: {
      ...base.daily,
      ...daily,
      touchPoints: Math.max(0, int(daily.touchPoints)),
      feedCount: Math.max(0, int(daily.feedCount)),
      taskCount: Math.max(0, int(daily.taskCount)),
      firstInteraction: daily.firstInteraction === true
    },
    inventory: input.inventory && typeof input.inventory === 'object' ? input.inventory : {},
    achievements: Array.isArray(input.achievements) ? [...new Set(input.achievements)] : [],
    dialogue: Array.isArray(input.dialogue) ? [...new Set(input.dialogue)] : [],
    claimedMilestones: Array.isArray(input.claimedMilestones) ? [...new Set(input.claimedMilestones)] : [],
    counters: input.counters && typeof input.counters === 'object' ? input.counters : base.counters
  }
}

export function migrateLegacyTrust(value) {
  const oldValue = clamp(value, 0, 100)
  return normalizeBondState({ trust: oldValue * 10 })
}

export function bondStage(trust) {
  const value = clamp(trust, 0, BOND_MAX)
  return BOND_STAGES.reduce((stage, candidate) => value >= candidate.threshold ? candidate : stage, BOND_STAGES[0])
}
