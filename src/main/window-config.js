export function createWindowOptions(preloadPath) {
  return {
    width: 360,
    height: 540,
    minWidth: 240,
    minHeight: 360,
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
      webSecurity: true
    }
  }
}

export function clampWindowPosition(saved, workArea) {
  const width = Math.min(saved.width, workArea.width)
  const height = Math.min(saved.height, workArea.height)
  return {
    x: Math.max(workArea.x, Math.min(saved.x, workArea.x + workArea.width - width)),
    y: Math.max(workArea.y, Math.min(saved.y, workArea.y + workArea.height - height))
  }
}
