const PERIODS = Object.freeze([
  { id: 'dawn', start: 5, end: 7, recommendedActivity: 'preparing', greetingStyle: '轻声确认是否已经醒来', intimacyAllowed: false, ambientMood: '清晨安静', scenes: ['morning-prepare'] },
  { id: 'morning', start: 7, end: 11, recommendedActivity: 'working', greetingStyle: '简洁、清醒、面向计划', intimacyAllowed: false, ambientMood: '专注明亮', scenes: ['work-companion', 'shared-breakfast'] },
  { id: 'noon', start: 11, end: 14, recommendedActivity: 'resting', greetingStyle: '提醒补给与短暂休息', intimacyAllowed: false, ambientMood: '短暂放松', scenes: ['shared-lunch', 'quiet-rest'] },
  { id: 'afternoon', start: 14, end: 17, recommendedActivity: 'reading', greetingStyle: '沉稳地接续工作或阅读', intimacyAllowed: false, ambientMood: '平稳专注', scenes: ['work-companion', 'shared-reading'] },
  { id: 'evening', start: 17, end: 20, recommendedActivity: 'waiting', greetingStyle: '询问今天是否需要收尾', intimacyAllowed: true, ambientMood: '缓慢放松', scenes: ['evening-walk', 'shared-dinner'] },
  { id: 'night', start: 20, end: 23, recommendedActivity: 'shared-life', greetingStyle: '允许更私人、更柔和的对话', intimacyAllowed: true, ambientMood: '安静亲近', scenes: ['night-review', 'quiet-company', 'date'] },
  { id: 'lateNight', start: 23, end: 29, recommendedActivity: 'resting', greetingStyle: '克制地确认失眠、疲惫或不安', intimacyAllowed: true, ambientMood: '低声深夜', scenes: ['insomnia-talk', 'nightmare-comfort', 'quiet-company'] }
])

export function getTimeContext(value = new Date()) {
  const date = new Date(value)
  const raw = date.getHours() + date.getMinutes() / 60
  const hour = raw < 5 ? raw + 24 : raw
  const selected = PERIODS.find(item => hour >= item.start && hour < item.end) || PERIODS[1]
  return Object.freeze({ timeOfDay: selected.id, recommendedActivity: selected.recommendedActivity, greetingStyle: selected.greetingStyle, intimacyAllowed: selected.intimacyAllowed, ambientMood: selected.ambientMood, availableDateScenes: [...selected.scenes], localHour: date.getHours() })
}
