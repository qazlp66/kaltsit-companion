// Spine renderer for Arknights official extracted models
// Uses @pixi-spine/runtime-3.8 for Arknights' Spine 3.8.99 format
// Integrates with existing PIXI.Application from live2d-renderer.js
// NOTE: @pixi-spine/runtime-3.8 registers on PIXI.spine38 namespace

export function spineAvailability(globals = globalThis) {
  if (!globals.PIXI) return { available: false, reason: 'PixiJS is unavailable' }
  // @pixi-spine/runtime-3.8 registers on PIXI.spine38
  if (!globals.PIXI.spine38?.Spine) {
    return { available: false, reason: '@pixi-spine/runtime-3.8 is not loaded' }
  }
  return { available: true, reason: '' }
}

function loadRuntimeScript(globals, src) {
  if ([...globals.document.scripts].some(script => script.getAttribute?.('src') === src || script.src?.endsWith(src.replace('./', '/')))) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = globals.document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => reject(new Error(`Failed to load ${src}`))
    globals.document.head.append(script)
  })
}

// Animation mappings: action → spine animation name patterns
const SPINE_MOTION_PATTERNS = Object.freeze({
  idle: /idle|breath/i,
  touch: /touch|tap/i,
  feed: /touch|tap/i,
  heart: /touch|tap/i,
  paw: /touch|tap/i,
  wave: /wave|greet/i,
  work: /work|build/i,
  stern: /attack|skill/i,
  cuddle: /touch|tap/i,
  drink: /touch|tap/i,
  skill: /skill|attack/i,
  interact: /interact|touch/i,
  special: /special|rely/i
})

function pickSpineAnimation(animations, action) {
  if (!Array.isArray(animations) || animations.length === 0) return null
  const pattern = SPINE_MOTION_PATTERNS[action]
  if (pattern) {
    const match = animations.find(name => pattern.test(name))
    if (match) return match
  }
  return animations.find(name => /idle|breath/i.test(name)) || animations[0]
}

const SPINE_EXPRESSION_MAP = Object.freeze({
  happy: /happy|smile|joy/i,
  sad: /sad|cry/i,
  angry: /angry|mad/i,
  surprised: /surprised|shock/i,
  relaxed: /relaxed|calm|idle/i,
  shy: /shy|blush/i,
  default: /default|normal|idle/i
})

function pickSpineSkin(skins, emotion) {
  if (!Array.isArray(skins) || skins.length === 0) return null
  const candidates = SPINE_EXPRESSION_MAP[emotion] || SPINE_EXPRESSION_MAP.default
  for (const candidate of candidates) {
    const match = skins.find(name => candidate.test(name))
    if (match) return match
  }
  return skins[0] || null
}

function rounded(value) {
  return Math.round(value * 100) / 100
}

export function calculateSpineFit(bounds, width, height, subjectScale = 1) {
  const safeBottom = 18
  const scale = Math.min(width / bounds.width, height / bounds.height) * 0.85 * 1.02 * subjectScale
  return {
    scale: Math.round(scale * 10000) / 10000,
    x: rounded((width - bounds.width * scale) / 2 - bounds.x * scale + (subjectScale > 1 ? 16 : 4)),
    y: rounded(height - safeBottom - bounds.height * scale - bounds.y * scale)
  }
}

export function hideSpineSlotsByPrefix(skeleton, prefix, slotContainers = []) {
  const hidden = []
  for (const [index, slot] of (skeleton?.slots || []).entries()) {
    const name = slot.data?.name || slot.name || ''
    if (!name.startsWith(prefix)) continue
    if (slot.color) slot.color.a = 0
    if (typeof slot.setAttachment === 'function') slot.setAttachment(null)
    else if ('attachment' in slot) slot.attachment = null
    if (slotContainers[index]) {
      slotContainers[index].visible = false
      slotContainers[index].renderable = false
    }
    hidden.push(name)
  }
  return hidden
}

const SPINE_LIP_SYNC_PARAMS = ['mouth', 'MOUTH', 'mouth_open', 'MouthOpen', 'ParamMouthOpen', 'mouthSize']

export class SpineRenderer {
  constructor(container, globals = globalThis) {
    this.container = container
    this.globals = globals
    this.app = null
    this.spine = null
    this.canvas = null
    this.lipSync = null
    this._eyeRaf = 0
    this._animations = []
    this._skins = []
    this._loaded = false
  }

  /**
   * Load a Spine model from .skel + .atlas + .png files
   * @param {Object} modelDef - { skel: string, atlas: string }
   *   The .png texture must be in the same directory as the atlas file.
   */
  async load(modelDef) {
    const { PIXI } = this.globals
    if (!PIXI?.spine38?.Spine) {
      throw new Error('@pixi-spine/runtime-3.8 is not loaded. Call loadSpineRuntime() first.')
    }

    await this.destroy()

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'spine-canvas'
    this.container.replaceChildren(this.canvas)

    this.app = new PIXI.Application({
      view: this.canvas,
      width: this.container.clientWidth || 800,
      height: this.container.clientHeight || 600,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(this.globals.devicePixelRatio || 1, 2)
    })

    const { skel, atlas } = modelDef

    // Load via PIXI loader with spine plugin
    const spineData = await this._loadViaLoader(skel, atlas)
    this.spine = new PIXI.spine38.Spine(spineData)

    if (!this.spine) throw new Error('Failed to create Spine instance')

    this.app.stage.addChild(this.spine)

    // Cache animations and skins
    this._animations = this.spine.state?.data?.skeletonData?.animations?.map(a => a.name) || []
    this._skins = this.spine.skeleton?.data?.skins?.map(s => s.name) || []
    this._hiddenSlotPrefix = modelDef.hideSlotPrefix || ''
    this._subjectScale = Math.max(1, Math.min(2, Number(modelDef.subjectScale) || 1))

    // Default to idle animation
    const idleAnim = pickSpineAnimation(this._animations, 'idle')
    if (idleAnim && this.spine.state) {
      this.spine.state.setAnimation(0, idleAnim, true)
    }

    if (this._hiddenSlotPrefix) {
      this.spine.autoUpdate = false
      this._spineTick = () => {
        this.spine?.update?.(this.app?.ticker?.deltaMS ? this.app.ticker.deltaMS / 1000 : 1 / 60)
        hideSpineSlotsByPrefix(this.spine?.skeleton, this._hiddenSlotPrefix, this.spine?.slotContainers)
      }
      this.app.ticker.add(this._spineTick)
      this.spine.update?.(0)
      hideSpineSlotsByPrefix(this.spine.skeleton, this._hiddenSlotPrefix, this.spine.slotContainers)
    }

    this._fitToContainer()
    this._loaded = true

    this.lipSync = new SpineLipSyncController(this.spine)
    this._startEyeTracking()

    return this.spine
  }

  async _loadViaLoader(skelUrl, atlasUrl) {
    const { PIXI } = this.globals
    // Fetch skeleton binary
    const skelResp = await fetch(skelUrl)
    if (!skelResp.ok) throw new Error(`Failed to load skeleton: ${skelResp.status}`)
    const skelBuffer = await skelResp.arrayBuffer()

    // Fetch atlas text
    const atlasResp = await fetch(atlasUrl)
    if (!atlasResp.ok) throw new Error(`Failed to load atlas: ${atlasResp.status}`)
    const atlasText = await atlasResp.text()

    // Parse atlas using spine core
    const spineCore = PIXI.spine38
    const atlasObj = await new Promise((resolve, reject) => {
      const atlas = new PIXI.spine.TextureAtlas(atlasText, (line, callback) => {
        const texture = PIXI.BaseTexture.from(new URL(line, atlasUrl).href)
        if (texture.valid) callback(texture)
        else {
          texture.once('loaded', () => callback(texture))
          texture.once('error', error => reject(error instanceof Error ? error : new Error(`Failed to load Spine texture: ${line}`)))
        }
      }, value => value ? resolve(value) : reject(new Error('Failed to parse Spine atlas')))
      if (!atlasText.trim()) reject(new Error('Spine atlas is empty'))
      return atlas
    })

    // Read skeleton binary
    const binary = new Uint8Array(skelBuffer)
    const attachmentLoader = new spineCore.AtlasAttachmentLoader(atlasObj)
    const skeletonBinary = new spineCore.SkeletonBinary(attachmentLoader)
    skeletonBinary.scale = 1

    return skeletonBinary.readSkeletonData(binary)
  }

  _fitToContainer() {
    if (!this.spine || !this.app) return
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return

    this.app.renderer.resize(w, h)

    this.spine.scale.set(1)
    this.spine.position.set(0, 0)
    this.spine.pivot.set(0, 0)
    const bounds = this.spine.getLocalBounds()
    if (!bounds || bounds.width === 0 || bounds.height === 0) {
      this.spine.position.set(w / 2, h)
      return
    }

    const fit = calculateSpineFit(bounds, w, h, this._subjectScale)
    this.spine.scale.set(fit.scale)
    this.spine.position.set(fit.x, fit.y)
  }

  _startEyeTracking() {
    if (!this.container || !this.spine) return
    let currentX = 0, currentY = 0
    let targetX = 0, targetY = 0

    const onMove = (event) => {
      if (!this.container || !this.spine) return
      const rect = this.container.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height * 0.4
      targetX = Math.max(-1, Math.min(1, (event.clientX - cx) / (rect.width / 2)))
      targetY = Math.max(-1, Math.min(1, (event.clientY - cy) / (rect.height / 2)))
    }

    this.container.addEventListener('mousemove', onMove)
    this._onEyeMoveCleanup = () => this.container.removeEventListener('mousemove', onMove)

    const animate = () => {
      if (!this.spine || !this._loaded) {
        this._eyeRaf = 0
        return
      }
      currentX += (targetX - currentX) * 0.08
      currentY += (targetY - currentY) * 0.08
      // Arknights spine models often have eye IK bones
      // We try common parameter names
      try {
        const skeleton = this.spine.skeleton
        // Common eye tracking params in Arknights models
        skeleton.findBone?.('eye_l')?.setX?.(currentX * 5)
        skeleton.findBone?.('eye_r')?.setX?.(currentX * 5)
      } catch (e) { /* ignore */ }
      this._eyeRaf = requestAnimationFrame(animate)
    }
    this._eyeRaf = requestAnimationFrame(animate)
  }

  resize(width, height) {
    this._fitToContainer()
  }

  play(animationName, loop = false) {
    if (!this.spine?.state) return null
    return this.spine.state.setAnimation(0, animationName, loop)
  }

  playAction(action, duration = 2000) {
    const anim = pickSpineAnimation(this._animations, action)
    if (!anim) return null
    const track = this.spine?.state?.setAnimation(0, anim, false)
    if (track && duration > 0) {
      clearTimeout(this._actionTimer)
      const idleAnim = pickSpineAnimation(this._animations, 'idle')
      if (idleAnim) {
        this._actionTimer = setTimeout(() => {
          if (this.spine?.state) {
            this.spine.state.setAnimation(0, idleAnim, true)
          }
        }, duration)
      }
    }
    return track
  }

  setAction(action) { return this.playAction(action, 0) }

  setEmotion(emotion) {
    const skin = pickSpineSkin(this._skins, emotion)
    if (skin && this.spine?.skeleton) {
      this.spine.skeleton.setSkinByName(skin)
      this.spine.skeleton.setSlotsToSetupPose()
      if (this._hiddenSlotPrefix) hideSpineSlotsByPrefix(this.spine.skeleton, this._hiddenSlotPrefix, this.spine.slotContainers)
    }
  }

  setSkin(skinName) {
    if (!this.spine?.skeleton) return
    this.spine.skeleton.setSkinByName(skinName)
    this.spine.skeleton.setSlotsToSetupPose()
  }

  setFocus(x, y) { /* handled by eye tracking */ }

  startLipSync() { this.lipSync?.start() }
  stopLipSync() { this.lipSync?.stop() }
  setLipSyncIntensity(value) { this.lipSync?.setIntensity(value) }
  pulseLipSync() { this.lipSync?.pulse() }

  setVisible(visible) {
    if (this.spine) this.spine.visible = visible
  }

  get loaded() { return this._loaded }
  get animations() { return [...this._animations] }
  get skins() { return [...this._skins] }

  async destroy() {
    this._loaded = false
    clearTimeout(this._actionTimer)
    if (this._eyeRaf) cancelAnimationFrame(this._eyeRaf)
    this._eyeRaf = 0
    this._onEyeMoveCleanup?.()
    this._onEyeMoveCleanup = null
    if (this._spineTick && this.app?.ticker) this.app.ticker.remove(this._spineTick)
    this._spineTick = null
    this.lipSync?.destroy()
    this.lipSync = null
    if (this.spine) {
      this.spine.destroy({ children: true })
      this.spine = null
    }
    if (this.app) {
      this.app.destroy(true, { children: true, texture: false, baseTexture: false })
      this.app = null
    }
    this.canvas = null
    this._animations = []
    this._skins = []
    this._hiddenSlotPrefix = ''
    this._subjectScale = 1
  }
}

class SpineLipSyncController {
  constructor(spine) {
    this.spine = spine
    this.intensity = 0
    this.targetIntensity = 0
    this.rafId = 0
    this.enabled = false
    this._foundParams = []
    this._scanParams()
  }

  _scanParams() {
    if (!this.spine?.skeleton?.data) return
    this._foundParams = SPINE_LIP_SYNC_PARAMS
  }

  start() {
    if (this.enabled) return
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
    this._setMouth(openAmount)
    this.rafId = requestAnimationFrame(() => this._animate())
  }

  _setMouth(value) {
    if (!this.spine?.skeleton) return
    try {
      const skeleton = this.spine.skeleton
      // Try direct bone name lookup (common in Arknights)
      const mouthBone = skeleton.findBone?.('mouth') || skeleton.findBone?.('Mouth')
      if (mouthBone && mouthBone.data) {
        // Scale the mouth bone
        const baseScaleY = mouthBone.data.scaleY || 1
        mouthBone.scaleY = baseScaleY * (0.5 + value * 0.5)
      }
    } catch (e) { /* ignore */ }
  }

  destroy() {
    this.stop()
    this.spine = null
    this._foundParams = []
  }
}

/**
 * Load the spine runtime dist bundle via script tag.
 * Must be called before creating SpineRenderer.
 * The bundle registers on PIXI.spine38 globally.
 */
export async function loadSpineRuntime(globals = globalThis) {
  if (globals.PIXI?.spine38?.Spine) return true
  if (!globals.PIXI) throw new Error('PixiJS must be loaded first')
  await loadRuntimeScript(globals, './vendor/spine-base.js')
  await loadRuntimeScript(globals, './vendor/spine-runtime-3.8.js')
  if (!globals.PIXI.spine?.TextureAtlas || !globals.PIXI.spine38?.Spine) throw new Error('Spine 3.8 runtime did not register correctly')
  globals.__spineLoaded = true
  return true
}
