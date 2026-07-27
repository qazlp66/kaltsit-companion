import { copyFile } from 'node:fs/promises'
import { normalizeRelationshipState } from '../core/relationship-state.js'
import { normalizeEmotionState } from '../core/emotion-state.js'

const legacyPath = store => store?.filePath || store?.file || null

async function backupLegacy(store) {
  const source = legacyPath(store)
  if (!source) return null
  const destination = `${source}.pre-companion-core.bak`
  try {
    await copyFile(source, destination)
    return destination
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

const hours = value => Array.from({ length: 24 }, (_, index) => Math.max(0, Number(value?.[index]) || 0))

export async function migrateCompanionCore({ companionStore, bondStore, timemapStore, proactiveStore, now = Date.now } = {}) {
  if (!companionStore) throw new TypeError('companionStore is required')
  const existing = await companionStore.load()
  if (existing.migration.completedAt) return { migrated: false, state: existing, backups: existing.migration.sourceBackups }

  const [bond, timemap, proactive] = await Promise.all([
    bondStore?.load?.() || {}, timemapStore?.load?.() || {}, proactiveStore?.load?.() || {}
  ])
  const backups = (await Promise.all([backupLegacy(bondStore), backupLegacy(timemapStore), backupLegacy(proactiveStore)])).filter(Boolean)
  const timeActivity = hours(timemap.activityHours)
  const proactiveActivity = hours(proactive.activityHours)
  const completedAt = new Date(now()).toISOString()
  const state = await companionStore.mutate(current => {
    if (current.migration.completedAt) return current
    const trust = Math.max(0, Math.min(1000, Number(bond.trust) || 0))
    current.relationship = normalizeRelationshipState({
      ...current.relationship,
      affection: trust / 10,
      love: Math.max(current.relationship.love, trust / 20),
      security: Math.max(current.relationship.security, 40 + trust / 25)
    })
    const mood = Number.isFinite(Number(bond.mood)) ? Number(bond.mood) : Number(timemap.mood)
    const energy = Number.isFinite(Number(bond.energy)) ? Number(bond.energy) : Number(timemap.energy)
    current.emotion = normalizeEmotionState({
      ...current.emotion,
      valence: Number.isFinite(mood) ? mood : current.emotion.valence,
      fatigue: Number.isFinite(energy) ? 100 - energy : current.emotion.fatigue,
      updatedAt: completedAt
    })
    current.proactive = {
      ...current.proactive,
      lastProactiveAt: Math.max(Number(timemap.lastFiredAt) || 0, Number(proactive.lastProactiveAt) || 0),
      promptDay: proactive.promptDay || timemap.promptDay || '',
      dailyCount: Math.max(Number(timemap.dailyCount) || 0, Number(proactive.dailyCount) || 0),
      activityHours: timeActivity.map((value, index) => value + proactiveActivity[index])
    }
    current.migration = { completedAt, sourceBackups: backups }
    return current
  })
  return { migrated: true, state, backups }
}
