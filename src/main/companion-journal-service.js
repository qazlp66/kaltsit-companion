import { composeJournalPrompt } from '../core/journal-prompt.js'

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
  async triggerJournalWrite(trigger = {}, context = {}) {
    const now = new Date(context.now || Date.now())
    const state = context.companionState || {}
    const journalScope = trigger.journalScope === 'rp-private' || context.journalScope === 'rp-private' ? 'rp-private' : 'daily'
    const existing = await this.store.list({ scope: journalScope })
    const prompt = composeJournalPrompt({ trigger, companionState: state, now, recentTitles: existing.slice(-3).map(entry => entry.title) })
    const fallback = `记录。${String(trigger.promptContext || '我仍在观察这段变化').slice(0, 500)}。这件事值得注意，但暂时不需要下结论。`
    let text = fallback
    if (context.allowGeneration !== false && typeof this.generate === 'function') {
      try { text = String(await this.generate(prompt) || fallback).trim().slice(0, 4000) || fallback } catch { text = fallback }
    }
    const hour = now.getHours()
    const timeOfDay = hour >= 22 || hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
    return this.store.add({
      title: { fragment: '生活片段', reflection: '共同经历', 'night-review': '夜间回顾', 'emotional-processing': '情绪记录', 'milestone-mark': '关系里程碑', 'dream-journal': '梦境记录' }[trigger.type] || '生活记录',
      text,
      type: trigger.type,
      moodSnapshot: state.emotion,
      stageSnapshot: state.relationship?.stage,
      timeOfDay,
      sourceRefs: trigger.sourceRefs,
      sourceEventId: trigger.sourceRefs?.[0] || null,
      simulated: trigger.type === 'fragment',
      journalScope,
      createdAt: now
    })
  }
}
