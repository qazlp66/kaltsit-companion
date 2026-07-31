import { readFile } from 'node:fs/promises'
import { parseEnvText } from './hermes-agent-client.js'

export async function loadOptionalHermesEnv(file, reader = readFile) {
  try {
    return parseEnvText(await reader(file, 'utf8'))
  } catch {
    return {}
  }
}
