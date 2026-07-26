import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const PRIVACY_HIDE = new Set([
  'WeChat.exe', 'Telegram.exe', 'Discord.exe', 'Outlook.exe', 'Thunderbird.exe',
  '1Password.exe', 'KeePass.exe', 'Bitwarden.exe', 'Authy.exe',
  'Keybase.exe', 'Signal.exe', 'Element.exe', 'Slack.exe'
])
const PRIVACY_SECRET = new Set([
  'mstsc.exe', 'powershell.exe', 'cmd.exe', 'WindowTerminal.exe', 'wt.exe',
  'Taskmgr.exe', 'regedit.exe', ' mmc.exe'
])
const BROWSER_PROCESSES = new Set(['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'vivaldi.exe', 'opera.exe'])

function classifyApp(processName, title) {
  const proc = String(processName || '').toLowerCase()
  if (PRIVACY_SECRET.has(processName) || PRIVACY_SECRET.has(proc)) {
    return { tier: 'secret', name: '私密应用', statusText: '正在处理私密事务' }
  }
  if (PRIVACY_HIDE.has(processName) || PRIVACY_HIDE.has(proc)) {
    return { tier: 'hide', name: '隐私应用', statusText: '正在使用通讯工具' }
  }
  if (BROWSER_PROCESSES.has(proc)) {
    return { tier: 'browser', name: '浏览器', statusText: stripBrowserSuffix(title) || '正在浏览网页' }
  }
  return { tier: 'show', name: stripExeSuffix(processName), statusText: title || `正在使用 ${stripExeSuffix(processName)}` }
}

function stripExeSuffix(name) {
  return String(name || '').replace(/\.exe$/i, '')
}

function stripBrowserSuffix(title) {
  return String(title || '')
    .replace(/\s*[-–—]\s*(Google Chrome|Microsoft Edge|Mozilla Firefox|Brave|Opera|Vivaldi)\s*$/i, '')
    .replace(/\s*[-–—]\s*\d+\s*个页面.*$/i, '')
    .replace(/\s*[_—]\s*哔哩哔哩.*$/i, '')
    .trim()
}

const APP_LABELS = {
  'code.exe': 'VS Code',
  'devenv.exe': 'Visual Studio',
  'idea64.exe': 'IntelliJ IDEA',
  'pycharm64.exe': 'PyCharm',
  'webstorm64.exe': 'WebStorm',
  'notepad.exe': '记事本',
  'explorer.exe': '文件资源管理器',
  'Hermes.exe': 'Hermes',
  'electron.exe': 'Electron',
  'steam.exe': 'Steam',
  'wechat.exe': '微信',
  'QQ.exe': 'QQ',
  'CloudMusic.exe': '网易云音乐',
  'Spotify.exe': 'Spotify',
  'Photoshop.exe': 'Photoshop',
  'Illustrator.exe': 'Illustrator',
  'blender.exe': 'Blender',
  'unity.exe': 'Unity',
  'Godot.exe': 'Godot',
  'gimp-2.10.exe': 'GIMP'
}

export class ActivityTracker {
  constructor({ root, intervalMs = 15_000, spawnImpl = spawn } = {}) {
    this.script = join(root, 'scripts', 'active_window.py')
    this.intervalMs = intervalMs
    this.spawnImpl = spawnImpl
    this.timer = 0
    this.lastActivity = null
    this.history = []
    this.maxHistory = 20
  }

  start(onChange) {
    if (this.timer) return
    this.onChange = onChange
    this.timer = setInterval(() => this._poll(), this.intervalMs)
    this._poll()
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = 0
    this.onChange = null
  }

  async _poll() {
    if (!existsSync(this.script)) return
    try {
      const result = await this._runScript()
      if (!result) return
      const classified = classifyApp(result.process, result.title)
      const label = APP_LABELS[result.process] || classified.name
      const activity = {
        process: result.process,
        title: classified.tier === 'show' || classified.tier === 'browser' ? result.title : '',
        label,
        tier: classified.tier,
        statusText: classified.statusText,
        timestamp: Date.now()
      }
      const changed = !this.lastActivity || this.lastActivity.process !== activity.process || this.lastActivity.title !== activity.title
      if (changed) {
        this.history.push(activity)
        if (this.history.length > this.maxHistory) this.history.shift()
      }
      this.lastActivity = activity
      if (changed && this.onChange) this.onChange(activity)
    } catch {}
  }

  _runScript() {
    return new Promise((resolve, reject) => {
      const child = this.spawnImpl('python', [this.script], { windowsHide: true, timeout: 5_000 })
      let stdout = ''
      let stderr = ''
      child.stdout?.on('data', chunk => { stdout += chunk })
      child.stderr?.on('data', chunk => { stderr += chunk })
      child.on('error', reject)
      child.on('close', code => {
        if (code === 0) {
          try {
            const line = stdout.trim().split(/\r?\n/).at(-1)
            resolve(JSON.parse(line || '{}'))
          } catch { resolve(null) }
        } else reject(new Error(stderr || `exit ${code}`))
      })
    })
  }

  getStatus() {
    return this.lastActivity || { label: '未知', statusText: '无活动', tier: 'idle' }
  }

  getHistory() {
    return [...this.history]
  }
}
