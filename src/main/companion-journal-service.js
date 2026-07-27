export class CompanionJournalService {
  constructor({ store, generate = null } = {}) { this.store = store; this.generate = generate }
  promptFor(fragment = {}) {
    return `把以下结构化片段写成凯尔希的简短主观记录。明确它是角色内部连续性或共同经历，不得冒充现实外部行动。片段：${String(fragment.summary || fragment.title || '').slice(0, 500)}`
  }
  async recordLifeFragment(fragment = {}) {
    const fallback = `【模拟生活的主观记录】${String(fragment.summary || fragment.activity || '安静度过了一段时间').slice(0, 1000)}。这只是我的内部连续性记录。`
    let text = fallback
    if (typeof this.generate === 'function') {
      try { text = String(await this.generate(this.promptFor(fragment)) || fallback).trim().slice(0, 4000) || fallback } catch { text = fallback }
    }
    return this.store.add({ title: String(fragment.title || '今日片段').slice(0, 120), text, sourceFragmentId: fragment.id || null, sourceEventId: fragment.sourceEventId || null, simulated: true, createdAt: fragment.occurredAt || new Date() })
  }
  async recordSharedEvent(event = {}) {
    const fallback = `【共同经历的主观记录】${String(event.summary || event.title || '我们共同完成了一件事').slice(0, 1000)}`
    let text = fallback
    if (typeof this.generate === 'function') {
      try { text = String(await this.generate(this.promptFor(event)) || fallback).trim().slice(0, 4000) || fallback } catch { text = fallback }
    }
    return this.store.add({ title: event.title || '共同经历', text, sourceEventId: event.id || event.sourceEventId || null, simulated: false, createdAt: event.occurredAt || new Date() })
  }
}
