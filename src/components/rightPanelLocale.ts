export type PanelLanguage = 'ja' | 'en'

export const launcherLabels = {
  ai: ['🤖 AI', '🤖 AI'],
  video: ['🎬 映像', '🎬 Video'],
  news: ['📰 ニュース', '📰 News'],
  books: ['📚 書籍', '📚 Books'],
  radio: ['📻 ラジオ', '📻 Radio'],
  transit: ['🚆 乗換', '🚆 Transit'],
  weather: ['🌤️ 天気', '🌤️ Weather'],
  daily: ['🛒 日常', '🛒 Daily'],
  music: ['🎵 音楽', '🎵 Music'],
  google: ['Google', 'Google'],
  popular: ['⭐ よく使う', '⭐ Favorites'],
} as const

const categories: Record<string, string> = {
  'SNS・連絡': 'Social & Messaging',
  '動画・エンタメ': 'Video & Entertainment',
  '音楽・ラジオ・音声': 'Music, Radio & Audio',
  'ニュース・天気': 'News & Weather',
  '乗換・地図・旅行': 'Transit, Maps & Travel',
  '買い物・フリマ・決済': 'Shopping, Resale & Payments',
  '金融・銀行・ポイント': 'Finance, Banking & Rewards',
  'グルメ・宅配': 'Food & Delivery',
  '仕事・AI・クラウド': 'Work, AI & Cloud',
  '学習・読書・語学': 'Learning, Reading & Languages',
  '健康・運動': 'Health & Fitness',
  'ゲーム・趣味': 'Games & Hobbies',
  '生活・行政・ツール': 'Everyday Services & Utilities',
}

export function categoryLabel(category: string, language: PanelLanguage) {
  return language === 'en' ? (categories[category] ?? category) : category
}
