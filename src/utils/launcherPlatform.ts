import { appAvailability } from './catalogAvailability'

export type LauncherOS = 'Android' | 'iOS' | 'PC'
export type EffectiveOS = 'android' | 'ios' | 'pc'
type Browser = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  userAgentData?: { platform?: string }
}
type AppLink = {
  name: string
  url: string
  webUrl?: string
  pcUrl?: string
  androidUrl?: string
  iosUrl?: string
}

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
  '389801252': 'https://www.instagram.com/',
  '333903271': 'https://x.com/',
  '1235601864': 'https://www.tiktok.com/',
  '985746746': 'https://discord.com/',
} as const
const storeIdByWebsite = new Map<string, string>(
  Object.entries(websites).map(([id, website]) => [website, id])
)

export function toEffectiveOS(os: LauncherOS): EffectiveOS {
  switch (os) {
    case 'Android':
      return 'android'
    case 'iOS':
      return 'ios'
    case 'PC':
      return 'pc'
  }
}

function isAppleStore(url: URL) {
  return url.hostname === 'apps.apple.com' || url.hostname === 'itunes.apple.com'
}

function isGooglePlay(url: URL) {
  return url.hostname === 'play.google.com' && url.pathname.startsWith('/store/')
}

function googlePlaySearch(name: string) {
  return `https://play.google.com/store/search?q=${encodeURIComponent(name)}&c=apps`
}

function appStoreSearch(name: string) {
  return `https://apps.apple.com/jp/search?term=${encodeURIComponent(name)}`
}

function webSearch(name: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(name)}`
}

export function resolveAppLaunchUrl(
  item: AppLink,
  effectiveOS: EffectiveOS
): string {
  const url = new URL(item.url)
  const availability = appAvailability(url.href)
  const webUrl = item.webUrl ?? availability.webUrl
  const pcUrl = item.pcUrl ?? availability.pcUrl
  const androidUrl = item.androidUrl ?? availability.androidUrl
  const iosUrl = item.iosUrl ?? availability.iosUrl
  const appleStoreUrl = isAppleStore(url)
  const googlePlayUrl = isGooglePlay(url)

  if (effectiveOS === 'android') {
    if (androidUrl) return androidUrl
    if (googlePlayUrl) return url.href
    if (appleStoreUrl) return googlePlaySearch(item.name)
    if (url.protocol === 'ms-settings:')
      return 'https://support.google.com/android/'
    return webUrl ?? pcUrl ?? url.href
  }

  if (effectiveOS === 'ios') {
    if (iosUrl) return iosUrl
    if (appleStoreUrl) return url.href
    if (googlePlayUrl)
      return webUrl && new URL(webUrl).href !== url.href
        ? webUrl
        : appStoreSearch(item.name)
    if (url.protocol === 'ms-settings:')
      return 'https://support.apple.com/iphone'
    const iosStoreId = storeIdByWebsite.get(url.href)
    if (iosStoreId) return `https://apps.apple.com/jp/app/id${iosStoreId}`
    return webUrl ?? pcUrl ?? url.href
  }

  if (webUrl) return webUrl
  if (pcUrl) return pcUrl
  if (appleStoreUrl || googlePlayUrl) return webSearch(item.name)
  return url.href
}
