export const SPRITE_ACTIONS = Object.freeze({
  idle: { asset: 'mascot.webp', single: true },
  stern: { asset: 'mascot-actions.webp', col: 0, row: 0, contentScale: 1.04 },
  wave: { asset: 'mascot-actions.webp', col: 1, row: 0, contentScale: 1.04 },
  work: { asset: 'mascot-actions.webp', col: 0, row: 1, contentScale: 1.04 },
  sleep: { asset: 'mascot-actions.webp', col: 1, row: 1, contentScale: 1.04 },
  heart: { asset: 'mascot-actions-cute.webp', col: 0, row: 0, contentScale: 1.033 },
  paw: { asset: 'mascot-actions-cute.webp', col: 1, row: 0, contentScale: 1.033 },
  drink: { asset: 'mascot-actions-cute.webp', col: 0, row: 1, contentScale: 1.033 },
  cuddle: { asset: 'mascot-actions-cute.webp', col: 1, row: 1, contentScale: 1.093 },
  walkLeft: { asset: 'mascot-actions-move.webp', col: 0, row: 0, contentScale: 1.05 },
  walkRight: { asset: 'mascot-actions-move.webp', col: 1, row: 0, contentScale: 1.05 },
  jump: { asset: 'mascot-actions-move.webp', col: 0, row: 1, contentScale: 1.05 },
  land: { asset: 'mascot-actions-move.webp', col: 1, row: 1, contentScale: 1.05 }
})

const CELL_WIDTH = 443
const CELL_HEIGHT = 768

function px(value) {
  return `${Math.round(value * 1000) / 1000}px`
}

export function spriteFrame(action, url, viewport = { width: CELL_WIDTH, height: CELL_HEIGHT }) {
  if (action.single) {
    return {
      backgroundImage: `url("${url}")`,
      backgroundSize: 'contain',
      backgroundPosition: 'center bottom',
      transform: 'translateX(-50%)',
      width: '100%',
      height: '100%'
    }
  }
  const width = Math.max(1, Number(viewport.width) || CELL_WIDTH)
  const height = Math.max(1, Number(viewport.height) || CELL_HEIGHT)
  const scale = Math.min(width / CELL_WIDTH, height / CELL_HEIGHT)
  const frameWidth = CELL_WIDTH * scale
  const frameHeight = CELL_HEIGHT * scale
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: '200% 200%',
    backgroundPosition: `${action.col * 100}% ${action.row * 100}%`,
    transform: `translateX(-50%) scale(${Number(action.contentScale || 1)})`,
    width: px(frameWidth),
    height: px(frameHeight)
  }
}

export class SpriteRenderer {
  constructor(element, assetUrls) {
    this.element = element
    this.assetUrls = assetUrls
    this.surface = this.element.ownerDocument.createElement('div')
    this.surface.className = 'sprite-surface'
    this.element.replaceChildren(this.surface)
    this.timer = null
    this.walkTimer = null
    this.currentAction = 'idle'
    this.resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => this.renderCurrentAction())
      : null
    this.resizeObserver?.observe(this.element)
  }

  setAction(name = 'idle') {
    const action = SPRITE_ACTIONS[name] || SPRITE_ACTIONS.idle
    this.currentAction = SPRITE_ACTIONS[name] ? name : 'idle'
    const rect = this.element.getBoundingClientRect?.() || {}
    const style = spriteFrame(action, this.assetUrls[action.asset], {
      width: rect.width || this.element.clientWidth,
      height: rect.height || this.element.clientHeight
    })
    Object.assign(this.surface.style, style)
    this.element.dataset.action = this.currentAction
  }

  renderCurrentAction() {
    this.setAction(this.currentAction)
  }

  play(name, durationMs = 1800) {
    this.stopAnimation()
    this.setAction(name)
    this.timer = setTimeout(() => this.setAction('idle'), durationMs)
  }

  playWalk(durationMs = 2200) {
    this.stopAnimation()
    let right = false
    this.setAction('walkLeft')
    this.walkTimer = setInterval(() => {
      right = !right
      this.setAction(right ? 'walkRight' : 'walkLeft')
    }, 420)
    this.timer = setTimeout(() => {
      this.stopAnimation()
      this.setAction('idle')
    }, durationMs)
  }

  stopAnimation() {
    if (this.timer) clearTimeout(this.timer)
    if (this.walkTimer) clearInterval(this.walkTimer)
    this.timer = null
    this.walkTimer = null
  }

  destroy() {
    this.stopAnimation()
    this.resizeObserver?.disconnect()
    this.surface.remove()
  }
}
