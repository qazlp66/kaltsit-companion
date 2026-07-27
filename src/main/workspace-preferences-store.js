import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeWorkspacePreferences } from '../core/workspace-preferences.js'
import { normalizeRpSettings } from '../core/rp-preset-merge.js'

export class WorkspacePreferencesStore {
  constructor(file, { now = Date.now } = {}) {
    this.file = file
    this.now = now
    this.queue = Promise.resolve()
  }

  async load() {
    try {
      const value = JSON.parse(await readFile(this.file, 'utf8'))
      return normalizeWorkspacePreferences({ ...value, rp: normalizeRpSettings(value?.rp) })
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        try { await rename(this.file, `${this.file}.corrupt-${this.now()}`) } catch {}
      }
      return normalizeWorkspacePreferences()
    }
  }

  save(value = {}) {
    this.queue = this.queue.then(async () => {
      const normalized = normalizeWorkspacePreferences({ ...value, rp: normalizeRpSettings(value?.rp) })
      await mkdir(dirname(this.file), { recursive: true })
      const temp = `${this.file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
      try {
        await writeFile(temp, JSON.stringify(normalized, null, 2), 'utf8')
        await rename(temp, this.file)
      } finally {
        await unlink(temp).catch(() => {})
      }
      return normalized
    })
    return this.queue
  }

  async patch(changes = {}) {
    const current = await this.load()
    const merged = {}
    for (const key of ['layout', 'appearance', 'routing', 'voice', 'tools', 'proactive', 'memory', 'shortcuts', 'rp']) {
      merged[key] = { ...(current[key] || {}), ...(changes?.[key] || {}) }
    }
    merged.companion = {
      ...(current.companion || {}),
      ...(changes?.companion || {}),
      expression: { ...(current.companion?.expression || {}), ...(changes?.companion?.expression || {}) }
    }
    return this.save(merged)
  }

  reset() {
    return this.save(normalizeWorkspacePreferences())
  }
}
