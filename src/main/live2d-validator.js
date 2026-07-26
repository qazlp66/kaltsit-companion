import { access, readFile } from 'node:fs/promises'
import { dirname, isAbsolute, resolve, sep } from 'node:path'

const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024
const MAX_ENTRY_BYTES = 256 * 1024 * 1024

function isUnsafeRelativePath(value) {
  if (typeof value !== 'string' || !value) return true
  const normalized = value.replaceAll('\\', '/')
  return isAbsolute(value) || normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized) || normalized.split('/').includes('..')
}

function collectReferences(model) {
  const refs = model?.FileReferences || {}
  const output = []
  if (refs.Moc) output.push(refs.Moc)
  if (Array.isArray(refs.Textures)) output.push(...refs.Textures)
  for (const key of ['Physics', 'Pose', 'UserData']) if (refs[key]) output.push(refs[key])
  if (Array.isArray(refs.Expressions)) {
    for (const expression of refs.Expressions) if (expression?.File) output.push(expression.File)
  }
  if (refs.Motions && typeof refs.Motions === 'object') {
    for (const group of Object.values(refs.Motions)) {
      if (!Array.isArray(group)) continue
      for (const motion of group) {
        if (motion?.File) output.push(motion.File)
        if (motion?.Sound) output.push(motion.Sound)
      }
    }
  }
  return [...new Set(output)]
}

export async function validateModel3(modelFile) {
  const errors = []
  let model
  try {
    model = JSON.parse(await readFile(modelFile, 'utf8'))
  } catch (error) {
    return { valid: false, modelFile, references: [], errors: [`invalid model json: ${error.message}`] }
  }
  if (!modelFile.toLowerCase().endsWith('.model3.json')) errors.push('model file must end with .model3.json')
  if (![3, 4].includes(Number(model.Version))) errors.push('unsupported Cubism model version')
  const references = collectReferences(model)
  if (!model?.FileReferences?.Moc) errors.push('missing Moc reference')
  if (!Array.isArray(model?.FileReferences?.Textures) || model.FileReferences.Textures.length === 0) errors.push('missing textures')
  const root = resolve(dirname(modelFile))
  for (const reference of references) {
    if (isUnsafeRelativePath(reference)) {
      errors.push(`unsafe path: ${reference}`)
      continue
    }
    const full = resolve(root, reference)
    if (full !== root && !full.startsWith(`${root}${sep}`)) {
      errors.push(`unsafe path: ${reference}`)
      continue
    }
    try {
      await access(full)
    } catch {
      errors.push(`missing referenced file: ${reference}`)
    }
  }
  return { valid: errors.length === 0, modelFile, references, errors }
}

export function validateArchiveEntries(entries) {
  const errors = []
  let total = 0
  let modelCount = 0
  for (const entry of entries || []) {
    const name = entry?.name || ''
    const size = Number(entry?.size) || 0
    total += size
    if (isUnsafeRelativePath(name)) errors.push(`unsafe path: ${name}`)
    if (size > MAX_ENTRY_BYTES) errors.push(`entry too large: ${name}`)
    if (name.toLowerCase().endsWith('.model3.json')) modelCount += 1
  }
  if (total > MAX_ARCHIVE_BYTES) errors.push('archive too large')
  if (modelCount < 1) errors.push('archive has no .model3.json')
  return { valid: errors.length === 0, errors, modelCount, totalBytes: total }
}
