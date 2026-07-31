export function completionCompanionEvent(input = {}) {
  const mode = input.mode === 'rp' ? 'rp' : 'task'
  return {
    type: input.tool ? 'task.completed' : input.voice ? 'voice.completed' : 'chat.completed',
    source: input.tool ? 'tool' : 'system',
    scope: mode === 'rp' ? 'rp-private' : 'task',
    metadata: { mode }
  }
}
