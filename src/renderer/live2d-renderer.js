export function live2dAvailability(globals = globalThis) {
  if (!globals.PIXI) return { available: false, reason: 'PixiJS is unavailable' }
  if (!globals.PIXI.live2d?.Live2DModel) return { available: false, reason: 'pixi-live2d-display is unavailable' }
  if (!globals.Live2DCubismCore) return { available: false, reason: 'Cubism Core is not configured' }
  return { available: true, reason: '' }
}

export function fitLive2DModel(modelSize, viewport) {
  const scale = Math.min(viewport.width / modelSize.width, viewport.height / modelSize.height)
  return { scale, x: viewport.width / 2, y: viewport.height }
}

const MOTION_PATTERNS = Object.freeze({
  touch: /tapbody|touch|tap|flickhead/i,
  feed: /tapbody|touch|tap/i,
  heart: /tapbody|touch|tap/i,
  paw: /flickhead|tapbody|touch/i,
  wave: /wave|flickhead|tapbody/i,
  work: /work|idle/i,
  stern: /flickhead|idle/i,
  cuddle: /tapbody|touch|idle/i,
  drink: /tapbody|touch|idle/i
})

export function pickMotionGroup(groups, action) {
  if (!Array.isArray(groups) || groups.length === 0) return null
  const pattern = MOTION_PATTERNS[action]
  if (pattern) {
    const match = groups.find(group => pattern.test(group))
    if (match) return match
  }
  return groups.find(group => /^idle$/i.test(group)) || groups[0]
}

const EXPRESSION_MAP = Object.freeze({
  happy: ['happy', 'smile', 'joy'],
  sad: ['sad', 'cry'],
  angry: ['angry', 'mad'],
  surprised: ['surprised', 'shock'],
  relaxed: ['relaxed', 'calm', 'idle'],
  shy: ['shy', 'blush'],
  default: ['default', 'normal', 'idle']
})

export function pickExpression(expressions, emotion) {
  if (!Array.isArray(expressions) || expressions.length === 0) return null
  const candidates = EXPRESSION_MAP[emotion] || EXPRESSION_MAP.default
  for (const candidate of candidates) {
    const match = expressions.find(expr => new RegExp(candidate, 'i').test(typeof expr === 'string' ? expr : (expr?.name || expr?.id || '')))
    if (match) return typeof match === 'string' ? match : (match?.name || match?.id)
  }
  return null
}

const LIP_SYNC_PARAMS = ['ParamMouthOpen', 'ParamMouthForm', 'PARAM_MOUTH_OPEN', 'PARAM_MOUTH_FORM']

export class LipSyncController {
  constructor(model) {
    this.model = model
    this.paramIds = []
    this.intensity = 0
    this.targetIntensity = 0
    this.rafId = 0
    this.enabled = false
    this._scanParams()
  }

  _scanParams() {
    if (!this.model?.internalModel) return
    const coreModel = this.model.internalModel.coreModel
    const paramCount = coreModel?.getParameterCount?.() || 0
    const paramIds = new Set()
    for (let i = 0; i < paramCount; i++) {
      const name = coreModel?.getParameterIds?.(i) || coreModel?.getParameterValueByIndex?.(i)
      if (name) paramIds.add(String(name))
    }
    this.paramIds = LIP_SYNC_PARAMS.filter(p => paramIds.has(p))
    if (this.paramIds.length === 0) {
      const ids = this.model.internalModel?.settings?.parameters
      if (Array.isArray(ids)) {
        this.paramIds = LIP_SYNC_PARAMS.filter(p => ids.includes(p))
      }
    }
  }

  start() {
    if (this.enabled || this.paramIds.length === 0) return
    this.enabled = true
    this._animate()
  }

  stop() {
    this.enabled = false
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.rafId = 0
    this._setMouth(0)
  }

  setIntensity(value) {
    this.targetIntensity = Math.max(0, Math.min(1, Number(value) || 0))
  }

  pulse() {
    this.targetIntensity = 0.8
  }

  _animate() {
    if (!this.enabled) return
    this.intensity += (this.targetIntensity - this.intensity) * 0.3
    this.targetIntensity *= 0.92
    const openAmount = this.intensity * (0.5 + 0.5 * Math.abs(Math.sin(Date.now() / 90)))
    const formAmount = this.intensity * 0.3
    this._setMouth(openAmount, formAmount)
    this.rafId = requestAnimationFrame(() => this._animate())
  }

  _setMouth(open, form = 0) {
    if (!this.model?.internalModel?.coreModel) return
    const core = this.model.internalModel.coreModel
    for (const param of this.paramIds) {
      if (param.toLowerCase().includes('form')) {
        core.setParameterValueById?.(param, form)
      } else {
        core.setParameterValueById?.(param, open)
      }
    }
  }

  destroy() {
    this.stop()
    this.model = null
    this.paramIds = []
  }
}

export class EyeTracker {
  constructor(model, container) {
    this.model = model
    this.container = container
    this.rafId = 0
    this.enabled = false
    this.currentX = 0
    this.currentY = 0
    this.targetX = 0
    this.targetY = 0
  }

  start() {
    if (this.enabled) return
    this.enabled = true
    this.container.addEventListener('mousemove', this._onMove)
    this._animate()
  }

  stop() {
    this.enabled = false
    this.container.removeEventListener('mousemove', this._onMove)
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  _onMove = (event) => {
    if (!this.container || !this.model) return
    const rect = this.container.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height * 0.4
    const dx = (event.clientX - cx) / (rect.width / 2)
    const dy = (event.clientY - cy) / (rect.height / 2)
    this.targetX = Math.max(-1, Math.min(1, dx))
    this.targetY = Math.max(-1, Math.min(1, dy))
  }

  _animate() {
    if (!this.enabled) return
    this.currentX += (this.targetX - this.currentX) * 0.08
    this.currentY += (this.targetY - this.currentY) * 0.08
    this.model?.focus(this.currentX, this.currentY, true)
    this.rafId = requestAnimationFrame(() => this._animate())
  }

  destroy() {
    this.stop()
    this.model = null
    this.container = null
  }
}

export class Live2DRenderer {
  constructor(container, globals = globalThis) {
    this.container = container
    this.globals = globals
    this.app = null
    this.model = null
    this.canvas = null
    this.lipSync = null
    this.eyeTracker = null
  }

  async load(modelUrl) {
    const availability = live2dAvailability(this.globals)
    if (!availability.available) throw new Error(availability.reason)
    await this.destroy()
    const PIXI = this.globals.PIXI
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'live2d-canvas'
    this.container.replaceChildren(this.canvas)
    this.app = new PIXI.Application({
      view: this.canvas,
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(this.globals.devicePixelRatio || 1, 2)
    })
    this.model = await PIXI.live2d.Live2DModel.from(modelUrl, { autoInteract: true })
    this.app.stage.addChild(this.model)
    this.model.anchor.set(0.5, 1)
    this.resize(this.container.clientWidth, this.container.clientHeight)
    this.lipSync = new LipSyncController(this.model)
    this.eyeTracker = new EyeTracker(this.model, this.container)
    this.eyeTracker.start()
    return this.model
  }

  resize(width, height) {
    if (!this.app || !this.model) return
    this.app.renderer.resize(width, height)
    const bounds = this.model.getLocalBounds()
    const fit = fitLive2DModel(
      { width: Math.max(1, bounds.width), height: Math.max(1, bounds.height) },
      { width, height }
    )
    this.model.scale.set(fit.scale)
    this.model.position.set(fit.x, fit.y)
  }

  playMotion(group, index = 0) {
    return this.model?.motion(group, index)
  }

  play(action) {
    const groups = Object.keys(this.model?.internalModel?.settings?.motions || {})
    const group = pickMotionGroup(groups, action)
    return group ? this.playMotion(group, 0) : null
  }

  setExpression(id = null) {
    return this.model?.expression(id)
  }

  setEmotion(emotion) {
    if (!this.model) return
    const expressions = this.model.internalModel?.settings?.expressions || []
    const id = pickExpression(expressions, emotion)
    if (id) this.model.expression(id)
  }

  startLipSync() { this.lipSync?.start() }
  stopLipSync() { this.lipSync?.stop() }
  setLipSyncIntensity(value) { this.lipSync?.setIntensity(value) }
  pulseLipSync() { this.lipSync?.pulse() }

  setFocus(x, y) {
    this.model?.focus(x, y)
  }

  async hitTest(x, y) {
    return this.model?.hitTest(x, y) || []
  }

  setVisible(visible) {
    if (!this.app) return
    if (visible) this.app.start()
    else this.app.stop()
  }

  async destroy() {
    this.lipSync?.destroy()
    this.eyeTracker?.destroy()
    this.lipSync = null
    this.eyeTracker = null
    if (this.model) this.model.destroy({ children: true })
    if (this.app) this.app.destroy(true, { children: true, texture: false, baseTexture: false })
    this.model = null
    this.app = null
    this.canvas = null
  }
}
