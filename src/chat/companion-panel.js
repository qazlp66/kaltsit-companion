const STAGES = Object.freeze({ familiar: '熟悉', flirting: '暧昧', stirred: '心动', partners: '恋人', 'deep-bond': '深度羁绊' })
const TRENDS = Object.freeze({ closer: '正在靠近', stable: '稳定相处', missing: '彼此想念', space: '需要空间' })
const ACTIVITIES = Object.freeze({ working: '工作', reading: '阅读', resting: '休息', organizing: '整理记录', solitude: '独处', waiting: '等待共同计划' })
const METRICS = Object.freeze(['affection', 'love', 'dependency', 'desire', 'possessiveness'])
const METRIC_LABELS = Object.freeze({ affection: '好感', love: '爱意', dependency: '依赖', desire: '欲望', possessiveness: '占有欲' })
const EXPRESSION_FIELDS = Object.freeze([
  ['independence', '独立度'], ['closeness', '亲密度'], ['initiative', '主动度'],
  ['possessivenessExpression', '占有欲表现'], ['dailyAttachmentExpression', '日常黏度'],
  ['physicalIntimacyExpression', '亲密表达'], ['emotionalCareExpression', '情绪关怀']
])

const names = values => (Array.isArray(values) ? values : []).slice(0, 6).map(item => String(item?.title || item?.label || '').slice(0, 120)).filter(Boolean)

export function companionPanelView(state = {}, { detailed = false } = {}) {
  const relationship = state.relationship || {}
  const emotion = state.emotion || {}
  const energyValue = Number(emotion.energy)
  const view = {
    stage: STAGES[relationship.stage] || STAGES.familiar,
    trend: TRENDS[relationship.trend] || TRENDS.stable,
    emotion: String(emotion.tone || '平静'),
    energy: energyValue >= 70 ? '精力充足' : energyValue >= 35 ? '精力尚可' : '需要休息',
    life: ACTIVITIES[state.life?.activity] || '安静生活',
    importantMoments: names(state.importantMoments),
    openTopics: names(state.openTopics)
  }
  if (detailed) {
    view.metrics = Object.fromEntries(METRICS.map(key => [key, Math.max(0, Math.min(100, Number(relationship[key]) || 0))]))
    view.sources = (Array.isArray(state.sources) ? state.sources : []).slice(-8).map(item => ({ label: String(item.label || item.type || '').slice(0, 120), at: String(item.at || '').slice(0, 80) }))
  }
  return view
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function mountCompanionPanel(root, api) {
  root.innerHTML = `<div class="companion-panel-head"><div><small>COMPANION CORE</small><h2>伴侣状态</h2></div><label class="detail-toggle"><input id="companion-detailed" type="checkbox">显示详细数值</label></div><div class="companion-summary" aria-live="polite"></div><section class="companion-lists"><div><h3>重要时刻</h3><div data-companion-list="moments"></div></div><div><h3>未完话题</h3><div data-companion-list="topics"></div></div></section><section class="companion-detail" hidden><h3>关系维度</h3><div class="relationship-metrics"></div><h3>表达调校</h3><div class="expression-controls"></div><div class="expression-selects"><label>跨模式影响<select data-expression-field="crossMode"><option value="isolated">隔离</option><option value="subtle">含蓄</option><option value="visible">可见</option><option value="shared">共享</option></select></label><label>关系波动<select data-expression-field="fluctuationMode"><option value="growth-only">只成长</option><option value="gentle-fluctuation">温和波动</option><option value="realistic">现实波动</option></select></label></div><h3>变化来源</h3><div class="companion-sources"></div></section><p class="panel-error" role="status" hidden></p>`
  const controls = root.querySelector('.expression-controls')
  for (const [field, label] of EXPRESSION_FIELDS) {
    const wrapper = element('label', 'expression-control')
    wrapper.append(element('span', '', label))
    const input = element('input')
    input.type = 'range'; input.min = '0'; input.max = '100'; input.step = '1'; input.dataset.expressionField = field
    wrapper.append(input)
    controls.append(wrapper)
  }

  async function refresh() {
    const preferences = await api.getWorkspacePreferences()
    const detailed = preferences.companion.expression.detailedView === true
    root.querySelector('#companion-detailed').checked = detailed
    const [core, shared] = await Promise.all([api.getCompanionCore({ scope: 'daily', detailed }), api.getSharedLife()])
    const raw = detailed && typeof api.getCompanionRaw === 'function' ? await api.getCompanionRaw() : core
    const sources = raw.sources || (raw.events || []).slice(-8).map(record => ({ label: record.event?.type || '', at: record.appliedAt || '' }))
    const view = companionPanelView({ ...raw, relationship: raw.relationship || core.relationship, emotion: raw.emotion || core.emotion, life: raw.life || core.life, importantMoments: shared.events, openTopics: shared.openTopics, sources }, { detailed })
    const summary = root.querySelector('.companion-summary'); summary.replaceChildren()
    for (const [label, value] of [['关系', view.stage], ['趋势', view.trend], ['心情', view.emotion], ['精力', view.energy], ['今日', view.life]]) {
      const card = element('article', 'companion-stat'); card.append(element('small', '', label), element('strong', '', value)); summary.append(card)
    }
    for (const [target, values] of [['moments', view.importantMoments], ['topics', view.openTopics]]) {
      const list = root.querySelector(`[data-companion-list="${target}"]`); list.replaceChildren()
      if (!values.length) list.append(element('p', 'empty-state', target === 'moments' ? '重要时刻会在共同经历后出现。' : '目前没有未完话题。'))
      else for (const value of values) list.append(element('p', 'companion-list-item', value))
    }
    const detail = root.querySelector('.companion-detail'); detail.hidden = !detailed
    if (detailed) {
      const metrics = root.querySelector('.relationship-metrics'); metrics.replaceChildren()
      for (const key of METRICS) { const row = element('div', 'relationship-metric'); row.append(element('span', '', METRIC_LABELS[key]), element('strong', '', String(view.metrics[key]))); metrics.append(row) }
      root.querySelectorAll('[data-expression-field]').forEach(input => { input.value = preferences.companion.expression[input.dataset.expressionField] })
      const sourceRoot = root.querySelector('.companion-sources'); sourceRoot.replaceChildren()
      if (!view.sources.length) sourceRoot.append(element('p', 'empty-state', '暂无可显示的变化来源。'))
      else for (const source of view.sources) sourceRoot.append(element('p', 'companion-list-item', `${source.label} ${source.at}`.trim()))
    }
    return view
  }

  root.querySelector('#companion-detailed').addEventListener('change', async event => {
    await api.setWorkspacePreferences({ companion: { expression: { detailedView: event.target.checked } } }); await refresh()
  })
  root.addEventListener('change', async event => {
    const field = event.target.dataset.expressionField
    if (!field) return
    const value = event.target.type === 'range' ? Number(event.target.value) : event.target.value
    await api.setWorkspacePreferences({ companion: { expression: { [field]: value } } })
  })
  return { refresh }
}
