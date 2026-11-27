export type LauncherOS = 'Android' | 'iOS' | 'PC'
type Browser = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  userAgentData?: { platform?: string }
}
type AppLink = { name: string; url: string }
export type LaunchDestination = {
  url: string
  kind: 'web' | 'google-play' | 'app-store' | 'device' | 'camera'
}

export const cameraUrl = 'aituberkit://camera'

export function detectLauncherOS({
  userAgent,
  userAgentData,
  maxTouchPoints,
}: Browser): LauncherOS {
  if (/Android/i.test(userAgent) || userAgentData?.platform === 'Android')
    return 'Android'
  if (
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  )
    return 'iOS'
  return 'PC'
}

// Match only the service's exact home URL, so a saved deep link keeps its destination.
const websites = {
  '443904275': 'https://www.line.me/ja/',
  '389801252': 'https://www.instagram.com/',
  '544007664': 'https://www.youtube.com/',
  '585027354': 'https://maps.google.com/',
  '422689480': 'https://mail.google.com/',
  '333903271': 'https://x.com/',
  '1235601864': 'https://www.tiktok.com/',
  '985746746': 'https://discord.com/',
  '6448311069': 'https://chatgpt.com/',
  '324684580': 'https://open.spotify.com/',
} as const
const websiteByStoreId = new Map<string, string>(Object.entries(websites))
const storeIdByWebsite = new Map<string, string>(
  Object.entries(websites).map(([id, website]) => [website, id])
)

websiteByStoreId.set('835599320', websites['1235601864'])

export function resolveLauncherDestination(
  app: AppLink,
  os: LauncherOS
): LaunchDestination {
  const url = new URL(app.url)
  if (url.href === cameraUrl) return { url: url.href, kind: 'camera' }

  const apple =
    url.hostname === 'apps.apple.com' || url.hostname === 'itunes.apple.com'
  const appleId =
    url.pathname.match(/\/id(\d+)(?:\/|$)/)?.[1] ?? url.searchParams.get('id')
  if (apple && os === 'Android') {
    const website = appleId ? websiteByStoreId.get(appleId) : undefined
    if (website) return { url: website, kind: 'web' }
    const params = new URLSearchParams({ q: app.name, c: 'apps' })
    return {
      url: `https://play.google.com/store/search?${params}`,
      kind: 'google-play',
    }
  }

  if (apple) return { url: url.href, kind: 'app-store' }
  if (url.protocol === 'ms-settings:' && os !== 'PC') {
    return {
      url:
        os === 'Android'
          ? 'https://support.google.com/android/'
          : 'https://support.apple.com/iphone',
      kind: 'web',
    }
  }
  const iosId = os === 'iOS' ? storeIdByWebsite.get(url.href) : undefined
  if (iosId)
    return {
      url: `https://apps.apple.com/jp/app/id${iosId}`,
      kind: 'app-store',
    }
  if (url.hostname === 'play.google.com')
    return { url: url.href, kind: 'google-play' }

  return {
    url: url.href,
    kind: /^(https?):$/.test(url.protocol) ? 'web' : 'device',
  }
}
