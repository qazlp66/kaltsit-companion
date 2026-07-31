import { normalizeRelationshipState } from './relationship-state.js'
import { normalizeEmotionState } from './emotion-state.js'
import { normalizeCompanionExpressionProfile } from './companion-expression-profile.js'

const TASK_PHASES = new Set(['listening', 'thinking', 'tool', 'speaking'])

export function companionPresentation(input = {}) {
  const relationship = normalizeRelationshipState(input.relationship)
  const emotion = normalizeEmotionState(input.emotion)
  const expressionProfile = normalizeCompanionExpressionProfile(input.expression)
  const noticeType = ['error', 'privacy', 'tool-confirmation'].includes(input.noticeType) ? input.noticeType : null
  const taskPhase = TASK_PHASES.has(input.taskPhase) ? input.taskPhase : null

  let tone = emotion.fatigue >= 70 ? '疲惫而克制' : emotion.valence >= 70 ? '温和亲密' : emotion.valence < 40 ? '低落而平静' : '冷静温和'
  if (relationship.stage === 'familiar') tone = emotion.valence >= 70 ? '温和但保持分寸' : '冷静专业'
  let ttsEmotion = emotion.valence >= 70 ? 'happy' : emotion.valence < 35 ? 'sad' : emotion.security < 30 ? 'fearful' : 'calm'
  let speed = 0.96 + (emotion.arousal - 50) / 500 - Math.max(0, emotion.fatigue - 60) / 500
  speed = Math.max(0.8, Math.min(1.2, Number(speed.toFixed(2))))
  let pitch = emotion.valence >= 70 ? 1 : emotion.valence < 35 ? -1 : 0
  let expression = emotion.security < 35 ? 'guarded' : emotion.valence >= 70 ? 'soft' : emotion.valence < 40 ? 'concerned' : 'neutral'
  let motion = expressionProfile.closeness >= 75 && relationship.stage !== 'familiar' ? 'touch' : emotion.valence >= 70 ? 'proactive' : 'idle'

  if (taskPhase) motion = taskPhase
  if (noticeType === 'error') {
    motion = 'error'; expression = 'concerned'; ttsEmotion = 'calm'; speed = 0.94; pitch = -1; tone = '清晰严肃'
  } else if (noticeType) {
    motion = 'idle'; expression = 'neutral'; ttsEmotion = 'calm'; speed = 0.96; pitch = 0; tone = '清晰克制'
  }
  return { tone, tts: { emotion: ttsEmotion, speed, pitch, vol: 1 }, expression, motion }
}
