import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeBondState } from '../core/bond-state.js'

export class BondStore {
  constructor(filePath, { companionStore = null } = {}) {
    this.filePath = filePath
    this.companionStore = companionStore
  }

  async load() {
    let legacy
    try {
      const raw = JSON.parse(await readFile(this.filePath, 'utf8'))
      legacy = normalizeBondState(raw)
    } catch {
      legacy = normalizeBondState()
    }
    if (!this.companionStore) return legacy
    const core = await this.companionStore.load()
    return normalizeBondState({
      ...legacy,
      trust: Math.round(core.relationship.affection * 10),
      mood: Math.round(core.emotion.valence),
      energy: Math.round(100 - core.emotion.fatigue)
    })
  }

  async save(input) {
    const state = normalizeBondState(input)
    await mkdir(dirname(this.filePath), { recursive: true })
    const temporary = `${this.filePath}.${process.pid}.tmp`
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, this.filePath)
    return state
  }
}
