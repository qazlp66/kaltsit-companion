export function createAudioTurnDetector({ threshold = 0.025, minSpeechMs = 250, silenceMs = 900, prerollMs = 260 } = {}) {
  let speechStartedAt = null
  let lastLoudAt = null
  let hasSpeech = false

  return {
    update(rms, now = Date.now()) {
      const loud = Number(rms) >= threshold
      if (loud) {
        if (speechStartedAt === null) speechStartedAt = now
        lastLoudAt = now
        if (now - speechStartedAt >= minSpeechMs) hasSpeech = true
      } else if (!hasSpeech) {
        speechStartedAt = null
        lastLoudAt = null
      }
      const shouldSubmit = Boolean(
        hasSpeech &&
        lastLoudAt !== null &&
        !loud &&
        now - lastLoudAt >= silenceMs
      )
      return { loud, hasSpeech, shouldSubmit, speechStartedAt, prerollMs }
    },
    reset() {
      speechStartedAt = null
      lastLoudAt = null
      hasSpeech = false
    }
  }
}
