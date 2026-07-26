export function createMiniWindowOptions(preloadPath) {
  return {
    width: 400,
    height: 300,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  }
}

export function miniWindowSize(collapsed) {
  return collapsed ? { width: 76, height: 76 } : { width: 620, height: 96 }
}

export function clampFloatingPosition(position, bounds, workArea) {
  return {
    x: Math.max(workArea.x, Math.min(position.x, workArea.x + workArea.width - bounds.width)),
    y: Math.max(workArea.y, Math.min(position.y, workArea.y + workArea.height - bounds.height)),
  }
}

export function positionMiniWindow(petBounds, miniBounds, workArea, gap = 10) {
  const left = petBounds.x - miniBounds.width - gap
  const right = petBounds.x + petBounds.width + gap
  const minX = workArea.x
  const maxX = workArea.x + workArea.width - miniBounds.width
  const preferredX = left >= minX ? left : right
  return {
    x: Math.max(minX, Math.min(preferredX, maxX)),
    y: Math.max(
      workArea.y,
      Math.min(petBounds.y + 64, workArea.y + workArea.height - miniBounds.height),
    ),
  }
}
