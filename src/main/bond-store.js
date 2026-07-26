import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeBondState } from '../core/bond-state.js'

export class BondStore {
  constructor(filePath) {
    this.filePath = filePath
  }

  async load() {
    try {
      const raw = JSON.parse(await readFile(this.filePath, 'utf8'))
      return normalizeBondState(raw)
    } catch {
      return normalizeBondState()
    }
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
