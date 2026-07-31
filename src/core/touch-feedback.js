const STAGE_INDEX = Object.freeze({ familiar: 0, flirting: 1, stirred: 2, partners: 3, 'deep-bond': 4 })
const ZONES = new Set(['head', 'hand', 'shoulder', 'face', 'body', 'intimate'])
const response = (reaction, dialogue, emotionDelta = {}, relationshipCandidate = {}) => ({ accepted: true, reaction, dialogue, emotionDelta, relationshipCandidate })

export function resolveTouchFeedback(input = {}) {
  const zone = ZONES.has(input.zone) ? input.zone : 'body'
  const scope = input.scope === 'rp-private' ? 'rp-private' : 'daily'
  if (zone === 'intimate' && scope !== 'rp-private') return { accepted: false, reason: 'rp-private-only' }
  const stage = STAGE_INDEX[input.stage] ?? 0
  const count = Math.max(1, Math.floor(Number(input.touchCount) || 1))
  if (count >= 4) return { ...response('cold', '次数已经足够了。先停一下。', { arousal: -2 }, {}), cooldownLimited: true }
  let result
  if (zone === 'intimate') result = response(stage >= 3 ? 'shy' : 'embarrassed', '这类接触只属于我们明确选择的私人时间。', { arousal: 2, security: stage >= 3 ? 1 : -1 })
  else if (zone === 'hand' && stage >= 3) result = response('reciprocal', '手给我。既然是你先伸过来的，就不要这么快松开。', { valence: 2, security: 2 }, { affection: 0.5 })
  else if (zone === 'head' && stage === 0) result = response('surprised', '……突然碰我的头做什么？至少先让我知道。', { arousal: 2, security: -1 })
  else if (zone === 'head' && stage >= 2) result = response('pleased', count > 1 ? '你似乎很喜欢这样。继续也不是不可以。' : '我知道了。动作轻一点。', { valence: 2, security: 1 }, { affection: 0.5 })
  else if (zone === 'face') result = response(stage >= 2 ? 'shy' : 'surprised', stage >= 2 ? '距离太近了……不过我没有拒绝。' : '保持一点距离。', { arousal: 2, security: stage >= 2 ? 1 : -1 })
  else result = response(stage >= 1 ? 'pleased' : 'cold', stage >= 1 ? '我注意到了。' : '有事就直接说。', { valence: stage >= 1 ? 1 : 0 })
  return { ...result, cooldownLimited: false, zone, touchCount: count }
}
