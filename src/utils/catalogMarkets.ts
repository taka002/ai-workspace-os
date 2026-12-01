export type CatalogMarket = {
  code: string
  label: string
  language: string
  group: string
}

export const catalogMarkets: CatalogMarket[] = [
  { code: 'JP', label: '日本', language: 'ja', group: '東アジア・東南アジア' },
  { code: 'KR', label: '韓国', language: 'ko', group: '東アジア・東南アジア' },
  { code: 'TW', label: '台湾', language: 'zh-TW', group: '東アジア・東南アジア' },
  { code: 'HK', label: '香港', language: 'zh-HK', group: '東アジア・東南アジア' },
  { code: 'SG', label: 'シンガポール', language: 'en', group: '東アジア・東南アジア' },
  { code: 'TH', label: 'タイ', language: 'th', group: '東アジア・東南アジア' },
  { code: 'VN', label: 'ベトナム', language: 'vi', group: '東アジア・東南アジア' },
  { code: 'ID', label: 'インドネシア', language: 'id', group: '東アジア・東南アジア' },
  { code: 'MY', label: 'マレーシア', language: 'ms', group: '東アジア・東南アジア' },
  { code: 'PH', label: 'フィリピン', language: 'en', group: '東アジア・東南アジア' },
  { code: 'IN', label: 'インド', language: 'en', group: '東アジア・東南アジア' },
  { code: 'US', label: 'アメリカ', language: 'en', group: '北米・オセアニア' },
  { code: 'CA', label: 'カナダ', language: 'en', group: '北米・オセアニア' },
  { code: 'AU', label: 'オーストラリア', language: 'en', group: '北米・オセアニア' },
  { code: 'NZ', label: 'ニュージーランド', language: 'en', group: '北米・オセアニア' },
  { code: 'GB', label: 'イギリス', language: 'en', group: 'ヨーロッパ' },
  { code: 'DE', label: 'ドイツ', language: 'de', group: 'ヨーロッパ' },
  { code: 'FR', label: 'フランス', language: 'fr', group: 'ヨーロッパ' },
  { code: 'IT', label: 'イタリア', language: 'it', group: 'ヨーロッパ' },
  { code: 'ES', label: 'スペイン', language: 'es', group: 'ヨーロッパ' },
  { code: 'NL', label: 'オランダ', language: 'nl', group: 'ヨーロッパ' },
  { code: 'SE', label: 'スウェーデン', language: 'sv', group: 'ヨーロッパ' },
  { code: 'CH', label: 'スイス', language: 'de', group: 'ヨーロッパ' },
  { code: 'BR', label: 'ブラジル', language: 'pt-BR', group: '中南米・中東' },
  { code: 'MX', label: 'メキシコ', language: 'es-MX', group: '中南米・中東' },
  { code: 'AE', label: 'アラブ首長国連邦', language: 'ar', group: '中南米・中東' },
  { code: 'SA', label: 'サウジアラビア', language: 'ar', group: '中南米・中東' },
  { code: 'TR', label: 'トルコ', language: 'tr', group: '中南米・中東' },
]

export const catalogRegionGroups = [
  { value: 'asia', label: 'アジア' },
  { value: 'europe', label: 'ヨーロッパ' },
  { value: 'americas', label: '北米・中南米' },
]

export function marketForRegion(region: string) {
  return catalogMarkets.find((market) => market.code === region)
}

export function itunesLocale(market: CatalogMarket) {
  const language = market.language.split('-')[0].toLowerCase()
  return `${language}_${market.code.toLowerCase()}`
}

export function normalizeMarketCode(region: string) {
  return region === 'UK' ? 'GB' : region.toUpperCase()
}

export function regionMatchesMarket(region: string, market: string) {
  const code = normalizeMarketCode(market)
  if (region === 'asia')
    return catalogMarkets.some(
      (entry) => entry.code === code && entry.group === '東アジア・東南アジア'
    )
  if (region === 'europe') return catalogMarkets.some((entry) => entry.code === code && entry.group === 'ヨーロッパ')
  if (region === 'americas')
    return ['US', 'CA', 'BR', 'MX'].includes(code)
  if (region === 'other') return code !== 'JP' && code !== 'US'
  if (region === 'global' || !region) return true
  return normalizeMarketCode(region) === code
}

export const rankingGenres = [
  { id: 'social', label: 'SNS・連絡', labelEn: 'Social & messaging', query: 'social networking', appleIds: ['6005'] },
  { id: 'video', label: '動画・エンタメ', labelEn: 'Video & entertainment', query: 'video streaming', appleIds: ['6016'] },
  { id: 'travel', label: '乗換・地図・旅行', labelEn: 'Travel & maps', query: 'maps travel', appleIds: ['6003', '6010'] },
  { id: 'shopping', label: '買い物・フリマ・決済', labelEn: 'Shopping & payments', query: 'shopping', appleIds: ['6024'] },
  { id: 'music', label: '音楽・ラジオ・音声', labelEn: 'Music & audio', query: 'music streaming', appleIds: ['6011'] },
  { id: 'work', label: '仕事・AI・クラウド', labelEn: 'Work & productivity', query: 'productivity business', appleIds: ['6007'] },
  { id: 'life', label: '生活・行政・ツール', labelEn: 'Lifestyle & utilities', query: 'utilities lifestyle', appleIds: ['6002', '6012'] },
  { id: 'news', label: 'ニュース・天気', labelEn: 'News & weather', query: 'news weather', appleIds: ['6009', '6001'] },
  { id: 'finance', label: '金融・銀行・ポイント', labelEn: 'Finance & banking', query: 'finance banking', appleIds: ['6015'] },
  { id: 'food', label: 'グルメ・宅配', labelEn: 'Food & delivery', query: 'food delivery', appleIds: ['6023'] },
  { id: 'education', label: '学習・読書・語学', labelEn: 'Education & books', query: 'education books language learning', appleIds: ['6018', '6017'] },
  { id: 'health', label: '健康・運動', labelEn: 'Health & fitness', query: 'health fitness', appleIds: ['6013'] },
  { id: 'games', label: 'ゲーム・趣味', labelEn: 'Games & hobbies', query: 'games', appleIds: ['6014'] },
  { id: 'photo', label: '写真・カメラ・編集', labelEn: 'Photo & editing', query: 'photo camera editor', appleIds: ['6008'] },
  { id: 'business', label: 'ビジネス・副業', labelEn: 'Business & freelance', query: 'business freelance', appleIds: ['6000'] },
  { id: 'design', label: 'デザイン・イラスト', labelEn: 'Design & illustration', query: 'graphic design drawing', appleIds: ['6027'] },
  { id: 'security', label: 'セキュリティ・VPN', labelEn: 'Security & VPN', query: 'security vpn privacy', appleIds: ['6002'] },
  { id: 'kids', label: 'キッズ・子育て', labelEn: 'Kids & parenting', query: 'kids parenting family', appleIds: ['6014', '6018'] },
  { id: 'emergency', label: '防災・ライフライン', labelEn: 'Disaster & utilities', query: 'emergency weather safety', appleIds: ['6001', '6002'] },
] as const

const categoryAliases: Record<string, string[]> = {
  social: ['sns', '連絡', 'social', 'messaging', 'communication'],
  video: ['動画', 'エンタメ', 'video', 'entertainment', 'streaming'],
  travel: ['乗換', '地図', '旅行', 'travel', 'navigation', 'maps'],
  shopping: ['買い物', 'フリマ', '決済', 'shopping', 'commerce', 'payment'],
  music: ['音楽', 'ラジオ', '音声', 'music', 'audio', 'radio'],
  work: ['仕事', 'ai', 'クラウド', 'productivity', 'business', 'developer'],
  life: ['生活', '行政', 'ツール', 'lifestyle', 'utilities', 'reference'],
  news: ['ニュース', '天気', 'news', 'weather'],
  finance: ['金融', '銀行', 'ポイント', 'finance', 'banking'],
  food: ['グルメ', '宅配', 'food', 'drink', 'delivery'],
  education: ['学習', '読書', '語学', 'education', 'books', 'learning'],
  health: ['健康', '運動', 'health', 'fitness', 'medical'],
  games: ['ゲーム', '趣味', 'games', 'game', 'hobbies'],
  photo: ['写真', 'カメラ', '編集', 'photo', 'camera', 'editing'],
  business: ['ビジネス', '副業', 'business', 'freelance'],
  design: ['デザイン', 'イラスト', 'design', 'graphics', 'drawing'],
  security: ['セキュリティ', 'vpn', 'security', 'privacy'],
  kids: ['キッズ', '子育て', 'kids', 'parenting', 'family'],
  emergency: ['防災', 'ライフライン', 'emergency', 'safety', 'utilities'],
}

export function genreForCategory(category?: string) {
  if (!category) return undefined
  const value = category.normalize('NFKC').toLowerCase()
  return rankingGenres.find((genre) =>
    categoryAliases[genre.id].some((alias) =>
      value.includes(alias.normalize('NFKC').toLowerCase())
    )
  )
}

export function genreForAppleId(id: unknown) {
  if (typeof id !== 'string' && typeof id !== 'number') return undefined
  const value = String(id)
  return rankingGenres.find((genre) =>
    genre.appleIds.some((appleId) => appleId === value)
  )
}

export function genreForAppleName(name?: string) {
  if (!name) return undefined
  const value = name.toLowerCase()
  return rankingGenres.find((genre) =>
    categoryAliases[genre.id].some((alias) => value.includes(alias.toLowerCase()))
  )
}

export function appMatchesGenre(
  app: { category?: string; keywords?: string; name?: string; genreId?: string | number },
  genreId: string
) {
  if (!genreId) return true
  const genre = rankingGenres.find((entry) => entry.id === genreId)
  if (!genre) return false
  if (
    app.genreId !== undefined &&
    genre.appleIds.some((appleId) => appleId === String(app.genreId))
  )
    return true
  const mapped = genreForCategory(app.category)
  if (mapped?.id === genre.id) return true
  const text = `${app.name ?? ''} ${app.category ?? ''} ${app.keywords ?? ''}`.toLowerCase()
  return categoryAliases[genre.id].some((alias) =>
    text.includes(alias.normalize('NFKC').toLowerCase())
  )
}
