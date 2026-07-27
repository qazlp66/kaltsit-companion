import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LIFE_ACTIVITIES } from '../core/life-simulation.js'

function normalize(input = {}) {
  return {
    version: 1,
    activity: LIFE_ACTIVITIES.includes(input.activity) ? input.activity : 'reading',
    energy: Math.max(0, Math.min(100, Number(input.energy) || 75)),
    updatedAt: input.updatedAt || null,
    fragments: (Array.isArray(input.fragments) ? input.fragments : []).slice(-100),
    roomLocation: input.roomLocation ? String(input.roomLocation).slice(0, 80) : null,
    activityPose: input.activityPose ? String(input.activityPose).slice(0, 80) : null,
    ambientState: input.ambientState ? String(input.ambientState).slice(0, 80) : null,
    furnitureSlots: input.furnitureSlots && typeof input.furnitureSlots === 'object' ? structuredClone(input.furnitureSlots) : {},
    keepsakePlacements: input.keepsakePlacements && typeof input.keepsakePlacements === 'object' ? structuredClone(input.keepsakePlacements) : {},
    interactiveHotspots: Array.isArray(input.interactiveHotspots) ? input.interactiveHotspots.slice(0, 30) : []
  }
}

export class LifeSimulationStore {
  constructor(root, { profile = 'default', direct = false } = {}) {
    this.directory = direct ? root : join(root, 'profiles', String(profile || 'default').replace(/[^a-zA-Z0-9._-]/g, '_'))
    this.file = join(this.directory, 'life-simulation.json')
    this.queue = Promise.resolve()
  }
  async load() { try { return normalize(JSON.parse(await readFile(this.file, 'utf8'))) } catch { return normalize() } }
  save(input) {
    const operation = this.queue.catch(() => {}).then(async () => {
      const state = normalize(input)
      await mkdir(this.directory, { recursive: true })
      const temp = `${this.file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
      try { await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 }); await rename(temp, this.file) } finally { await unlink(temp).catch(() => {}) }
      return state
    })
    this.queue = operation
    return operation
  }
}
