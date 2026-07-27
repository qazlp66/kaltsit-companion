export const CROSS_MODE_LEVELS = Object.freeze(['isolated', 'subtle', 'visible', 'shared'])
export const RELATIONSHIP_FLUCTUATION_MODES = Object.freeze(['growth-only', 'gentle-fluctuation', 'realistic'])

const clamp = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : fallback
}
const choice = (value, allowed, fallback) => allowed.includes(value) ? value : fallback
const band = value => value < 25 ? 'off' : value < 50 ? 'subtle' : value < 75 ? 'direct' : 'intense'

export function normalizeCompanionExpressionProfile(input = {}) {
  return {
    independence: clamp(input.independence, 55),
    closeness: clamp(input.closeness, 50),
    initiative: clamp(input.initiative, 45),
    possessivenessExpression: clamp(input.possessivenessExpression, 25),
    dailyAttachmentExpression: clamp(input.dailyAttachmentExpression, 45),
    physicalIntimacyExpression: clamp(input.physicalIntimacyExpression, 35),
    emotionalCareExpression: clamp(input.emotionalCareExpression, 60),
    crossMode: choice(input.crossMode, CROSS_MODE_LEVELS, 'isolated'),
    fluctuationMode: choice(input.fluctuationMode, RELATIONSHIP_FLUCTUATION_MODES, 'gentle-fluctuation'),
    detailedView: input.detailedView === true,
    proactiveEnabled: input.proactiveEnabled !== false,
    romanceExpressionEnabled: input.romanceExpressionEnabled !== false,
    possessivenessEnabled: input.possessivenessEnabled !== false,
    adultLeakageEnabled: input.adultLeakageEnabled === true
  }
}

export function expressionContext(input, { scope = 'daily' } = {}) {
  const profile = normalizeCompanionExpressionProfile(input)
  const rp = scope === 'rp'
  const sharedAdult = profile.crossMode === 'shared' && profile.adultLeakageEnabled
  const dailyAdult = scope === 'daily' && ['visible', 'shared'].includes(profile.crossMode) && profile.adultLeakageEnabled
  const allowAdultExpression = rp || sharedAdult || dailyAdult
  return {
    independence: band(profile.independence),
    closeness: profile.romanceExpressionEnabled ? band(profile.closeness) : 'off',
    initiative: profile.proactiveEnabled ? band(profile.initiative) : 'off',
    dailyAttachment: profile.romanceExpressionEnabled ? band(profile.dailyAttachmentExpression) : 'off',
    emotionalCare: band(profile.emotionalCareExpression),
    possessiveness: allowAdultExpression && profile.possessivenessEnabled ? band(profile.possessivenessExpression) : 'off',
    physicalIntimacy: allowAdultExpression ? band(profile.physicalIntimacyExpression) : 'off',
    allowAdultExpression
  }
}
