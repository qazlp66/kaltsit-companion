const ACTIVITIES = Object.freeze({ working: '工作', reading: '阅读', resting: '休息', organizing: '整理记录', solitude: '独处', waiting: '等待共同计划' })

export function sharedSpaceView(input = {}) {
  return {
    sections: { today: true, schedules: true, gifts: true, dates: true, timeline: true, journal: true, together: true },
    today: ACTIVITIES[input.life?.activity] || '安静生活',
    schedules: (input.schedules || []).map(item => String(item.title || '')).filter(Boolean),
    gifts: (input.gifts || []).map(item => ({ name: String(item.name || ''), meaning: String(item.meaning || ''), linkedEvent: String(item.linkedEventTitle || '') })),
    dates: (input.dates || []).map(item => ({ id: item.id, title: String(item.title || ''), status: item.status, canResume: item.status === 'paused' })),
    timeline: (input.timeline || input.events || []).map(item => String(item.title || '')).filter(Boolean),
    journal: (input.journal || []).map(item => String(item.title || '')).filter(Boolean),
    roomProjection: { roomLocation: input.life?.roomLocation || null, activityPose: input.life?.activityPose || null, ambientState: input.life?.ambientState || null }
  }
}

const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node }

export function mountSharedSpace(root, api) {
  root.innerHTML = `<div class="shared-space-head"><div><small>SHARED LIFE</small><h2>我们的空间</h2></div><p>卡片空间展示共同生活。房间字段仅作未来投影。</p></div><div class="shared-space-grid"><article class="space-card today-card"><h3>今日生活</h3><strong data-space-today>加载中</strong><div class="together-actions"><button data-together="work">一起工作</button><button data-together="rest">一起休息</button><button data-together="date">发起约会</button></div></article><article class="space-card"><h3>共同日程</h3><form id="schedule-form"><label>事项<input name="scheduleTitle" maxlength="160" required></label><label>时间<input name="scheduledAt" maxlength="120" placeholder="例如：周六下午"></label><button type="submit">添加日程</button></form><div data-space-list="schedules"></div></article><article class="space-card gift-card"><h3>礼物柜</h3><form id="gift-form"><label>名称<input name="giftName" maxlength="120" required></label><label>意义<input name="meaning" maxlength="500" required></label><label>留言<input name="message" maxlength="500"></label><button type="submit">保存礼物</button></form><div data-space-list="gifts"></div></article><article class="space-card date-card"><h3>约会</h3><form id="date-form"><label>主题<input name="dateTitle" maxlength="160" required></label><label>类型<select name="dateType"><option value="lightweight">轻量约会</option><option value="themed">主题约会</option><option value="reality-assisted">现实协同计划</option></select></label><button type="submit" data-date-action="invite">发出邀请</button></form><div data-space-list="dates"></div></article><article class="space-card"><h3>共同时间线</h3><div data-space-list="timeline"></div></article><article class="space-card"><h3>凯尔希日记</h3><div data-space-list="journal"></div></article><article class="space-card continuity-card"><h3>伴侣设定与连续性</h3><p>管理日常、任务与 RP 隔离的伴侣世界书。</p><div class="space-item-actions"><button data-worldbook-new>新建设定</button><button data-worldbook-import>导入 SillyTavern</button></div><div data-space-list="worldbooks"></div></article><article class="space-card preset-card"><h3>配置预设</h3><p>切换 RP 配置和表达策略，不改变长期关系。</p><div class="space-item-actions"><button data-preset-save>保存当前为预设</button></div><div data-space-list="presets"></div></article></div><p class="panel-error" role="status" hidden></p>`

  function line(text, actions = []) {
    const row = el('div', 'space-list-item'); row.append(el('span', '', text))
    if (actions.length) { const controls = el('div', 'space-item-actions'); for (const action of actions) { const button = el('button', '', action.label); for (const [key, value] of Object.entries(action.data)) button.dataset[key] = value; controls.append(button) } row.append(controls) }
    return row
  }
  function renderList(name, values, emptyText) {
    const target = root.querySelector(`[data-space-list="${name}"]`); target.replaceChildren()
    if (!values.length) target.append(el('p', 'empty-state', emptyText))
    else values.forEach(value => target.append(value))
  }
  async function refresh() {
    const [snapshot, journal, life, worldbooks, presets] = await Promise.all([api.getSharedLife(), api.listJournal(), api.getLifeSimulation(), api.listWorldbooks(), api.listPresets()])
    root.dataset.roomLocation = life.roomLocation || ''; root.dataset.activityPose = life.activityPose || ''; root.dataset.ambientState = life.ambientState || ''
    root.querySelector('[data-space-today]').textContent = ACTIVITIES[life.activity] || '安静生活'
    renderList('schedules', snapshot.schedules.map(item => line(item.title, [{ label: '删除', data: { removeSharedLife: 'schedules', entityId: item.id } }])), '还没有共同日程。')
    renderList('gifts', snapshot.gifts.map(item => line(`${item.name}：${item.meaning}${item.message ? ` / ${item.message}` : ''}`, [{ label: '编辑', data: { giftEdit: item.id } }, { label: '删除', data: { removeSharedLife: 'gifts', entityId: item.id } }])), '礼物的意义会显示在这里。')
    const dateActions = item => {
      const mapping = { invited: ['negotiate'], negotiating: ['plan', 'reschedule'], planned: ['prepare', 'reschedule'], preparing: ['start'], active: ['pause', 'finish'], paused: ['resume'], feedback: ['feedback'] }
      return (mapping[item.status] || []).map(action => ({ label: { negotiate: '协商', plan: '确认', reschedule: '改期', prepare: '准备', start: '开始', pause: '暂停', resume: '继续', finish: '结束', feedback: '反馈' }[action], data: { dateAction: action, dateId: item.id } })).concat([{ label: '删除', data: { removeSharedLife: 'dates', entityId: item.id } }])
    }
    renderList('dates', snapshot.dates.map(item => line(`${item.title} / ${item.status}`, dateActions(item))), '还没有约会计划。')
    renderList('timeline', (snapshot.timeline.length ? snapshot.timeline : snapshot.events).map(item => line(item.title, [{ label: '删除', data: { removeSharedLife: snapshot.timeline.length ? 'timeline' : 'events', entityId: item.id } }])), '重要共同经历会进入时间线。')
    renderList('journal', journal.map(item => { const row = line(`${item.title}：${item.text}`, [{ label: '删除', data: { journalRemove: item.id } }]); row.classList.add(`journal-type-${item.type || 'fragment'}`); return row }), '日记已开启，新的生活片段会出现在这里。')
    renderList('worldbooks', worldbooks.map(item => line(`${item.name} / ${item.type}`, [{ label: '删除', data: { worldbookRemove: item.id } }])), '还没有伴侣设定。')
    renderList('presets', presets.map(item => line(item.name, [{ label: '激活', data: { presetActivate: item.id } }, { label: '删除', data: { presetRemove: item.id } }])), '还没有配置预设。')
    return sharedSpaceView({ ...snapshot, journal, life })
  }
  const showError = error => { const node = root.querySelector('.panel-error'); node.hidden = false; node.textContent = String(error?.message || error).replace(/^Error:\s*/, '') }
  root.querySelector('#gift-form').addEventListener('submit', async event => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const name = String(data.get('giftName') || '').trim(); const meaning = String(data.get('meaning') || '').trim(); if (!name || !meaning) return showError('礼物需要名称和意义。')
    try { await api.createGift({ name, meaning, message: String(data.get('message') || '').trim() }); event.currentTarget.reset(); await refresh() } catch (error) { showError(error) }
  })
  root.querySelector('#schedule-form').addEventListener('submit', async event => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const title = String(data.get('scheduleTitle') || '').trim(); if (!title) return showError('日程需要事项。')
    try { await api.createSharedLife('schedules', { title, scheduledAt: String(data.get('scheduledAt') || '').trim() }); event.currentTarget.reset(); await refresh() } catch (error) { showError(error) }
  })
  root.querySelector('#date-form').addEventListener('submit', async event => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const title = String(data.get('dateTitle') || '').trim(); if (!title) return showError('约会需要主题。')
    try { await api.createDate({ title, type: data.get('dateType') }); event.currentTarget.reset(); await refresh() } catch (error) { showError(error) }
  })
  root.querySelector('[data-worldbook-new]').addEventListener('click', async () => {
    const name = window.prompt('设定名称'); if (!name) return
    const content = window.prompt('设定内容'); if (!content) return
    try { await api.saveWorldbook({ name, type: 'scene', scope: ['daily'], entries: [{ id: 'entry-1', mode: 'always', content, scope: ['daily'] }] }); await refresh() } catch (error) { showError(error) }
  })
  root.querySelector('[data-worldbook-import]').addEventListener('click', async () => {
    const json = window.prompt('粘贴 SillyTavern 世界书 JSON'); if (!json) return
    try { await api.importWorldbook(JSON.parse(json)); await refresh() } catch (error) { showError(error) }
  })
  root.querySelector('[data-preset-save]').addEventListener('click', async () => {
    const name = window.prompt('预设名称'); if (!name) return
    try { const preferences = await api.getWorkspacePreferences(); await api.savePreset({ name, rp: preferences.rp, companion: { expression: preferences.companion.expression } }); await refresh() } catch (error) { showError(error) }
  })
  root.addEventListener('click', async event => {
    const button = event.target.closest('button'); if (!button) return
    try {
      if (button.dataset.dateAction) {
        let action = button.dataset.dateAction
        if (action === 'feedback') action = 'complete'
        const payload = { type: action }
        if (action === 'reschedule') payload.scheduledAt = window.prompt('新的约会时间') || null
        await api.transitionDate(button.dataset.dateId, payload); await refresh()
      } else if (button.dataset.giftEdit) {
        const snapshot = await api.getSharedLife(); const gift = snapshot.gifts.find(item => item.id === button.dataset.giftEdit); if (!gift) return
        const name = window.prompt('礼物名称', gift.name); if (name === null) return
        const meaning = window.prompt('礼物意义', gift.meaning); if (meaning === null) return
        const message = window.prompt('礼物留言', gift.message || ''); if (message === null) return
        await api.updateSharedLife('gifts', gift.id, { name, meaning, message }); await refresh()
      } else if (button.dataset.removeSharedLife) { await api.removeSharedLife(button.dataset.removeSharedLife, button.dataset.entityId); await refresh() }
      else if (button.dataset.journalRemove) { await api.removeJournal(button.dataset.journalRemove); await refresh() }
      else if (button.dataset.worldbookRemove) { await api.removeWorldbook(button.dataset.worldbookRemove); await refresh() }
      else if (button.dataset.presetActivate) { await api.activatePreset(button.dataset.presetActivate); await refresh() }
      else if (button.dataset.presetRemove) { await api.removePreset(button.dataset.presetRemove); await refresh() }
      else if (button.dataset.together) api.onTogether?.(button.dataset.together)
    } catch (error) { showError(error) }
  })
  return { refresh }
}
