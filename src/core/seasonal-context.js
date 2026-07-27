const SEASONS = Object.freeze({
  spring: { greeting: '春季气温仍可能反复，外出前确认衣物。', gifts: ['花与新茶', '轻薄围巾'], dateScenes: ['spring-flowers', 'park-reading'] },
  summer: { greeting: '天气偏热，先补充水分。', gifts: ['冷饮', '遮阳用品'], dateScenes: ['night-walk', 'seaside-evening'] },
  autumn: { greeting: '空气开始转凉，适合把未完成的计划整理一下。', gifts: ['热茶', '书签'], dateScenes: ['moon-viewing', 'autumn-reading'] },
  winter: { greeting: '气温较低，室内活动会更合适。', gifts: ['暖手物', '热饮'], dateScenes: ['indoor-reading', 'hot-spring-plan'] }
})
const FESTIVALS = Object.freeze({ '02-14': { id: 'valentines', label: '情人节' }, '12-25': { id: 'christmas', label: '圣诞节' } })

export function getSeasonalContext(value = new Date()) {
  const date = new Date(value)
  const month = date.getMonth() + 1
  const day = date.getDate()
  const code = month * 100 + day
  const season = code >= 321 && code <= 620 ? 'spring' : code >= 621 && code <= 922 ? 'summer' : code >= 923 && code <= 1220 ? 'autumn' : 'winter'
  const data = SEASONS[season]
  const key = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return Object.freeze({ season, greetingStyle: data.greeting, giftPreferences: [...data.gifts], dateScenes: [...data.dateScenes], festival: FESTIVALS[key] || null })
}
