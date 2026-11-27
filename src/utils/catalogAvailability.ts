export type AppPlatform = 'pc' | 'android' | 'ios'

export type AppAvailability = {
  platforms?: AppPlatform[]
  regions?: string[]
  webUrl?: string
  pcUrl?: string
  androidUrl?: string
  iosUrl?: string
}

// Exact product links from the services' Japanese distribution channels.
const officialApps = [
  {
    id: '443904275',
    webUrl: 'https://www.line.me/ja/',
    android: 'jp.naver.line.android',
    pcUrl: 'https://www.line.me/ja/download',
  },
  {
    id: '544007664',
    webUrl: 'https://www.youtube.com/',
    android: 'com.google.android.youtube',
  },
  {
    id: '422689480',
    webUrl: 'https://mail.google.com/',
    android: 'com.google.android.gm',
  },
  {
    id: '585027354',
    webUrl: 'https://maps.google.com/',
    android: 'com.google.android.apps.maps',
  },
  {
    id: '6448311069',
    webUrl: 'https://chatgpt.com/',
    android: 'com.openai.chatgpt',
    pcUrl: 'https://chatgpt.com/download/',
  },
  {
    id: '324684580',
    webUrl: 'https://open.spotify.com/',
    android: 'com.spotify.music',
    pcUrl: 'https://www.spotify.com/jp/download/',
  },
]

const officialByUrl = new Map(
  officialApps.flatMap((app) => [
    [`apple:${app.id}`, app] as const,
    [catalogUrlKey(app.webUrl), app] as const,
  ])
)

export function officialAppAvailability(
  address: string
): AppAvailability | undefined {
  const app = officialByUrl.get(catalogUrlKey(address))
  if (!app) return undefined
  return {
    webUrl: app.webUrl,
    pcUrl: app.pcUrl,
    androidUrl: `https://play.google.com/store/apps/details?id=${app.android}&gl=JP`,
    iosUrl: `https://apps.apple.com/jp/app/id${app.id}`,
    platforms: ['pc', 'android', 'ios'],
    regions: ['JP'],
  }
}

export function catalogUrlKey(address: string) {
  const url = new URL(address)
  const appleId = /^(apps|itunes)\.apple\.com$/.test(url.hostname)
    ? url.pathname.match(/\/id(\d+)(?:\/|$)/)?.[1]
    : undefined
  if (appleId) return `apple:${appleId}`
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('utm_')) url.searchParams.delete(key)
  }
  url.searchParams.sort()
  return url.href.replace(/\/$/, '')
}

export function appAvailability(address: string): AppAvailability {
  const url = new URL(address)
  const official = officialAppAvailability(address)
  if (official) return official
  if (/^(apps|itunes)\.apple\.com$/.test(url.hostname)) {
    const key = catalogUrlKey(address)
    return url.pathname.startsWith('/jp/') && key.startsWith('apple:')
      ? {
          platforms: ['ios'],
          regions: ['JP'],
          iosUrl: `https://apps.apple.com/jp/app/id${key.slice(6)}`,
        }
      : { platforms: [] }
  }
  if (url.hostname === 'play.google.com' && url.pathname.startsWith('/store/'))
    return { platforms: [] }
  if (url.protocol === 'ms-settings:')
    return { platforms: ['pc'], pcUrl: address }
  if (url.protocol === 'https:' || url.protocol === 'http:')
    return { platforms: ['pc'], webUrl: address }
  return {}
}

export function isRegionalService(name: string) {
  return /\b(bank(?:ing)?|pay(?:ment)?|wallet|telecom|mobile carrier|government|tax filing|live tv)\b|銀行|決済|行政|自治体|マイナンバー|電子申請|放送|クレジットカード/i.test(
    name
  )
}
