import type { NextApiRequest, NextApiResponse } from 'next'
import {
  catalogMarkets,
  genreForAppleId,
  genreForAppleName,
  itunesLocale,
} from '@/utils/catalogMarkets'

export type StoreApp = {
  id: number | string
  name: string
  url: string
  nameEn?: string
  description?: string
  category?: string
  genreId?: string
  platforms?: ('pc' | 'android' | 'ios')[]
  regions?: string[]
  iosUrl?: string
  androidUrl?: string
  webUrl?: string
  priceType?: 'free' | 'paid'
  price?: string
}

const cacheHeader =
  'public, max-age=120, s-maxage=600, stale-while-revalidate=60'

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end()
  }

  const term = typeof req.query.term === 'string' ? req.query.term.trim() : ''
  if (!term || term.length > 100) return res.status(400).json({ apps: [] })

  const country =
    typeof req.query.country === 'string'
      ? req.query.country.toUpperCase()
      : 'JP'
  const platform =
    req.query.platform === 'ios' ||
    req.query.platform === 'android' ||
    req.query.platform === 'pc'
      ? req.query.platform
      : ''
  const market = catalogMarkets.find((entry) => entry.code === country)
  if (!market) return res.status(400).json({ apps: [], error: 'invalid-country' })

  const shortcuts: StoreApp[] = []
  if (platform === 'android' || !platform) {
    const url = new URL('https://play.google.com/store/search')
    url.search = new URLSearchParams({
      q: term,
      c: 'apps',
      gl: country,
      hl: market.language,
    }).toString()
    shortcuts.push({
      id: `play-search:${country}:${term}`,
      name: `${term} · Google Play`,
      url: url.href,
      androidUrl: url.href,
      platforms: ['android'],
      regions: [country],
    })
  }
  if (platform === 'pc' || !platform) {
    const url = new URL('https://www.google.com/search')
    url.search = new URLSearchParams({
      q: term,
      gl: country.toLowerCase(),
      hl: market.language,
    }).toString()
    shortcuts.push({
      id: `web-search:${country}:${term}`,
      name: `${term} · Web検索`,
      url: url.href,
      webUrl: url.href,
      platforms: ['pc'],
      regions: [country],
    })
  }

  const url = new URL('https://itunes.apple.com/search')
  url.search = new URLSearchParams({
    term,
    country,
    lang: itunesLocale(market),
    entity: 'software',
    limit: '50',
    explicit: 'No',
  }).toString()

  try {
    if (platform === 'android' || platform === 'pc')
      return res.status(200).json({ apps: shortcuts })

    const upstream = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    })
    if (!upstream.ok) throw new Error('App Store search failed')

    const payload: { results?: unknown } = await upstream.json()
    if (!Array.isArray(payload.results))
      throw new Error('Invalid App Store response')

    const apps: StoreApp[] = []
    const seen = new Set<number>()
    for (const item of payload.results.slice(0, 50)) {
      if (
        !item ||
        !Number.isSafeInteger(item.trackId) ||
        item.trackId <= 0 ||
        typeof item.trackName !== 'string' ||
        !item.trackName.trim() ||
        seen.has(item.trackId) ||
        (platform === 'ios' && item.wrapperType !== 'software')
      )
        continue

      seen.add(item.trackId)
      const iosUrl = `https://apps.apple.com/${country.toLowerCase()}/app/id${item.trackId}`
      const genre =
        genreForAppleId(item.primaryGenreId) ??
        genreForAppleName(item.primaryGenreName)
      const price =
        typeof item.price === 'number' && Number.isFinite(item.price)
          ? item.price
          : undefined
      apps.push({
        id: item.trackId,
        name: item.trackName.trim().slice(0, 200),
        nameEn: item.trackName.trim().slice(0, 200),
        url: iosUrl,
        iosUrl,
        category: genre?.label ?? item.primaryGenreName,
        genreId:
          typeof item.primaryGenreId === 'number'
            ? String(item.primaryGenreId)
            : undefined,
        platforms: ['ios'],
        regions: [country],
        priceType: price !== undefined
          ? price === 0
            ? 'free'
            : 'paid'
          : undefined,
        price:
          typeof item.formattedPrice === 'string'
            ? item.formattedPrice
            : undefined,
      })
    }

    res.setHeader('Cache-Control', cacheHeader)
    return res.status(200).json({ apps: [...apps, ...shortcuts] })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ apps: [] })
  }
}
