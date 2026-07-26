const SAFE_PROFILE = /^[A-Za-z0-9_-]{1,48}$/

export function parseProfileName(argv = [], environmentValue = '') {
  let candidate = environmentValue
  for (let index = 0; index < argv.length; index += 1) {
    const value = String(argv[index] || '')
    if (value.startsWith('--profile=')) candidate = value.slice('--profile='.length)
    if (value === '--profile' && argv[index + 1]) candidate = argv[index + 1]
  }
  return SAFE_PROFILE.test(String(candidate || '')) ? String(candidate) : 'default'
}

export function profileDescriptorName(profile) {
  return profile === 'default' ? 'bridge.json' : `bridge-${profile}.json`
}
