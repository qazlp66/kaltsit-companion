import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { normalizeCompanionWorldbook } from '../core/companion-worldbook.js'

const safeId = value => String(value || '').replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 100)

export class WorldbookStore {
  constructor(root, { profile = 'default', direct = false } = {}) {
    this.directory = direct ? join(root, 'worldbooks') : join(root, 'profiles', safeId(profile), 'worldbooks')
    this.queue = Promise.resolve()
  }
  file(id) { return join(this.directory, `${safeId(id)}.json`) }
  async list() {
    const { readdir } = await import('node:fs/promises')
    try {
      const names = (await readdir(this.directory)).filter(name => name.endsWith('.json')).slice(0, 500)
      const books = await Promise.all(names.map(name => readFile(join(this.directory, name), 'utf8').then(JSON.parse).then(normalizeCompanionWorldbook).catch(() => null)))
      return books.filter(Boolean).sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name))
    } catch { return [] }
  }
  async load(id) { try { return normalizeCompanionWorldbook(JSON.parse(await readFile(this.file(id), 'utf8'))) } catch { return null } }
  save(input) {
    this.queue = this.queue.catch(() => {}).then(async () => {
      const existing = await this.load(input?.id)
      if (existing?.source === 'builtin' && existing.editable === false) throw new Error('Built-in identity worldbook is read-only')
      const worldbook = normalizeCompanionWorldbook({ ...input, updatedAt: new Date() })
      if (!worldbook.id) throw new Error('Worldbook id is required')
      await mkdir(this.directory, { recursive: true })
      const file = this.file(worldbook.id); const temp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
      try { await writeFile(temp, `${JSON.stringify(worldbook, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 }); await rename(temp, file) } finally { await unlink(temp).catch(() => {}) }
      return worldbook
    })
    return this.queue
  }
  async remove(id) { const existing = await this.load(id); if (existing?.source === 'builtin' && existing.editable === false) throw new Error('Built-in identity worldbook is read-only'); try { await unlink(this.file(id)); return true } catch { return false } }
  importFromSillyTavern(input = {}) {
    const entries = Object.values(input.entries && typeof input.entries === 'object' ? input.entries : {})
    return this.save({
      id: safeId(input.id || input.name || `imported-${Date.now()}`), name: input.name || '导入的世界书', type: 'scene', source: 'imported', description: input.description || entries.map(entry => entry.comment).filter(Boolean).join('；'),
      entries: entries.map((entry, index) => ({ id: `entry-${entry.uid ?? index}`, keys: entry.key, content: entry.content, priority: entry.insertion_order, enabled: entry.enabled, mode: entry.constant ? 'always' : 'keyword', sourceRefs: [`st:${entry.uid ?? index}`], behavior: {} }))
    })
  }
}
