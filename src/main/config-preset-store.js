import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PARAMETER_PROFILES, RP_MODELS } from '../core/workspace-preferences.js'

const safeId = value => String(value || '').replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 100)
const unique = value => [...new Set((Array.isArray(value) ? value : []).map(item => String(item || '').trim()).filter(Boolean))]
const normalizePreset = input => ({
  id: safeId(input.id || input.name || `preset-${Date.now()}`), name: String(input.name || '未命名预设').slice(0, 120), description: String(input.description || '').slice(0, 500),
  rp: { model: RP_MODELS.includes(input.rp?.model) ? input.rp.model : 'MiniMax-M2.7', parameter_profile: PARAMETER_PROFILES.includes(input.rp?.parameter_profile) ? input.rp.parameter_profile : 'balanced', worldbook_presets: unique(input.rp?.worldbook_presets), config_presets: unique(input.rp?.config_presets) },
  companion: { expression: input.companion?.expression && typeof input.companion.expression === 'object' ? structuredClone(input.companion.expression) : {} },
  createdAt: new Date(input.createdAt || Date.now()).toISOString(), updatedAt: new Date(input.updatedAt || Date.now()).toISOString()
})

export class ConfigPresetStore {
  constructor(root, { profile = 'default', direct = false, workspacePreferencesStore } = {}) {
    this.directory = direct ? join(root, 'presets') : join(root, 'profiles', safeId(profile), 'presets')
    this.preferences = workspacePreferencesStore
    this.queue = Promise.resolve()
  }
  file(id) { return join(this.directory, `${safeId(id)}.json`) }
  async list() { try { const names = (await readdir(this.directory)).filter(name => name.endsWith('.json')); const values = await Promise.all(names.map(name => readFile(join(this.directory, name), 'utf8').then(JSON.parse).then(normalizePreset).catch(() => null))); return values.filter(Boolean) } catch { return [] } }
  async load(id) { try { return normalizePreset(JSON.parse(await readFile(this.file(id), 'utf8'))) } catch { return null } }
  save(input) { this.queue = this.queue.catch(() => {}).then(async () => { const preset = normalizePreset({ ...input, updatedAt: new Date() }); await mkdir(this.directory, { recursive: true }); const file = this.file(preset.id), temp = `${file}.${process.pid}.tmp`; try { await writeFile(temp, `${JSON.stringify(preset, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 }); await rename(temp, file) } finally { await unlink(temp).catch(() => {}) }; return preset }); return this.queue }
  async remove(id) { try { await unlink(this.file(id)); return true } catch { return false } }
  async activate(id, { relationship } = {}) {
    const preset = await this.load(id)
    if (!preset) throw new Error('Preset not found')
    if (!this.preferences) throw new Error('Workspace preference store is unavailable')
    const current = await this.preferences.load()
    const preferences = await this.preferences.patch({
      rp: preset.rp,
      companion: { expression: { ...current.companion.expression, ...preset.companion.expression } }
    })
    return { preset, preferences, relationship: structuredClone(relationship || {}) }
  }
}
