import { spawn } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electronPath = require('electron')
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const artifactRoot = join(projectRoot, 'artifacts')
await mkdir(artifactRoot, { recursive: true })

function capture(view, size = '980x640', suffix = view) {
  return new Promise((resolve, reject) => {
    const childEnv = { ...process.env }
    delete childEnv.ELECTRON_RUN_AS_NODE
    childEnv.COMPANION_PROFILE = `smoke-${view}-${Date.now()}`
    childEnv.COMPANION_USER_DATA_PATH = join(artifactRoot, 'electron-user-data')
    childEnv.LOCALAPPDATA = join(artifactRoot, 'electron-local-data')
    childEnv.COMPANION_ALLOW_MULTIPLE = '1'
    childEnv.COMPANION_SMOKE_WORKSPACE_VIEW = view
    childEnv.COMPANION_SMOKE_WORKSPACE_SIZE = size
    childEnv.COMPANION_SMOKE_WORKSPACE_SCREENSHOT = join(artifactRoot, `companion-core-${suffix}.png`)
    const child = spawn(electronPath, ['--disable-gpu', '--no-sandbox', projectRoot], { cwd: projectRoot, env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let errorText = ''
    child.stderr.on('data', chunk => { errorText += chunk })
    child.on('error', reject)
    child.on('close', async code => {
      if (code !== 0) return reject(new Error(errorText || `Electron smoke exited ${code}`))
      try { await access(childEnv.COMPANION_SMOKE_WORKSPACE_SCREENSHOT); resolve(childEnv.COMPANION_SMOKE_WORKSPACE_SCREENSHOT) } catch { reject(new Error(`Electron smoke did not create ${childEnv.COMPANION_SMOKE_WORKSPACE_SCREENSHOT}`)) }
    })
  })
}

const companion = await capture('companion')
const sharedSpace = await capture('shared-space')
const sharedSpaceMinimum = await capture('shared-space', '720x500', 'shared-space-720x500')
process.stdout.write(`${JSON.stringify({ ok: true, companion, sharedSpace, sharedSpaceMinimum })}\n`)
