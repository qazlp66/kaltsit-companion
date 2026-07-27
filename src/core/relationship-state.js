export const RELATIONSHIP_STAGES = Object.freeze(['familiar', 'flirting', 'stirred', 'partners', 'deep-bond'])

const number = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : fallback
}

export function deriveRelationshipStage(state) {
  if (state.affection >= 85 && state.love >= 80 && state.security >= 70 && state.boundary >= 50 && state.keyEventCount >= 4) return 'deep-bond'
  if (state.affection >= 65 && state.love >= 55 && state.security >= 45 && state.keyEventCount >= 1) return 'partners'
  if (state.affection >= 45 && state.love >= 30 && state.security >= 35) return 'stirred'
  if (state.affection >= 25 && state.love >= 15) return 'flirting'
  return 'familiar'
}

export function normalizeRelationshipState(input = {}) {
  const state = {
    affection: number(input.affection, 15),
    love: number(input.love, 5),
    dependency: number(input.dependency, 10),
    desire: number(input.desire, 5),
    possessiveness: number(input.possessiveness, 5),
    security: number(input.security, 50),
    boundary: number(input.boundary, 70),
    keyEventCount: Math.max(0, Math.min(10000, Math.trunc(Number(input.keyEventCount) || 0))),
    trend: ['closer', 'stable', 'missing', 'space'].includes(input.trend) ? input.trend : 'stable',
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null
  }
  state.stage = deriveRelationshipStage(state)
  return state
}

export function relationshipStateView(input, { scope = 'daily', crossMode = 'isolated', detailed = true } = {}) {
  const state = normalizeRelationshipState(input)
  const result = {
    stage: state.stage,
    trend: state.trend,
    affection: state.affection,
    love: state.love,
    dependency: state.dependency,
    security: state.security,
    boundary: state.boundary
  }
  const adultVisible = scope === 'rp' || crossMode === 'shared' || (scope === 'daily' && ['visible', 'shared'].includes(crossMode))
  if (adultVisible) {
    result.desire = state.desire
    result.possessiveness = state.possessiveness
  }
  if (!detailed) {
    for (const key of ['affection', 'love', 'dependency', 'security', 'boundary', 'desire', 'possessiveness']) delete result[key]
  }
  return result
}
