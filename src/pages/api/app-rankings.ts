import type { NextApiRequest, NextApiResponse } from 'next'
import type { AppPlatform } from '@/utils/catalogAvailability'
import {
  catalogMarkets,
  genreForAppleId,
  genreForAppleName,
  rankingGenres,
} from '@/utils/catalogMarkets'

export type RankedStoreApp = {
  id: string
  name: string
  nameEn?: string
  url: string
  icon: string
  category?: string
  genreId?: string
  platforms: AppPlatform[]
  regions: string[]
  iosUrl: string
  rank: number
  priceType: 'free' | 'paid'
  price?: string
}

type RankingResponse = { apps: RankedStoreApp[] } | { error: string }

const cacheHeader = 'public, max-age=300, s-maxage=1800, stale-while-revalidate=600'
const requestTimeout = 4500

type AppleFeedEntry = {
  id?: unknown
  name?: unknown
  nameEn?: unknown
  url?: unknown
  genres?: unknown
}

function genreIds(id: string) {
  return [
    ...(rankingGenres.find((genre) => genre.id === id)?.appleIds ?? []),
  ]
}

async function fetchFeed(country: string, type: 'free' | 'paid', genre?: string) {
  const url = new URL(
    `https://rss.marketingtools.apple.com/api/v2/${country.toLowerCase()}/apps/top-${type}/100/apps.json`
  )
  if (genre) url.searchParams.set('genre', genre)
  const response = await fetch(url, {
    signal: AbortSignal.timeout(requestTimeout),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error('Apple rankings unavailable')
  const payload: { feed?: { results?: unknown } } = await response.json()
  if (!Array.isArray(payload.feed?.results))
    throw new Error('Invalid Apple rankings response')
  return payload.feed.results as AppleFeedEntry[]
}

async function fetchFeeds(
  country: string,
  type: 'free' | 'paid',
  genres: string[],
  includeBase: boolean
) {
  const queue: Array<string | undefined> = [
    ...(includeBase ? [undefined] : []),
    ...genres,
  ]
  const results: AppleFeedEntry[][] = []
  for (let offset = 0; offset < queue.length; offset += 8) {
    const batch = await Promise.allSettled(
      queue
        .slice(offset, offset + 8)
        .map((genre) => fetchFeed(country, type, genre))
    )
    for (const result of batch) {
      if (result.status === 'fulfilled') results.push(result.value)
    }
  }
  return results
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<RankingResponse>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end()
  }

  const type = req.query.type
  const country =
    typeof req.query.country === 'string' ? req.query.country.toLowerCase() : 'jp'
  const requestedLimit =
    typeof req.query.limit === 'string' ? Number(req.query.limit) : 100
  const requestedGenre =
    typeof req.query.genre === 'string' ? req.query.genre : ''
  const market = catalogMarkets.find(
    (entry) => entry.code.toLowerCase() === country
  )
  const selectedGenre = rankingGenres.find(
    (genre) => genre.id === requestedGenre
  )
  if (
    (type !== 'free' && type !== 'paid' && type !== 'all') ||
    !market ||
    ![100, 500, 1000].includes(requestedLimit) ||
    (requestedGenre && !selectedGenre)
  )
    return res.status(400).json({ error: 'invalid-ranking-query' })

  const genres = selectedGenre
    ? genreIds(selectedGenre.id)
    : requestedLimit > 100
      ? [...new Set(rankingGenres.flatMap((genre) => genre.appleIds))].slice(
          0,
          requestedLimit === 500 ? 10 : undefined
        )
      : []
  const types: Array<'free' | 'paid'> =
    type === 'all' ? ['free', 'paid'] : [type]
  const settled = await Promise.allSettled(
    types.map(async (priceType) => ({
      priceType,
      feeds: await fetchFeeds(
        country,
        priceType,
        genres,
        !selectedGenre && requestedLimit === 100
      ),
    }))
  )
  const byType = new Map<'free' | 'paid', AppleFeedEntry[][]>()
  for (const result of settled) {
    if (result.status === 'fulfilled')
      byType.set(result.value.priceType, result.value.feeds)
  }
  if (byType.size === 0) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'ranking-source-unavailable' })
  }

  const collect = (priceType: 'free' | 'paid') => {
    const unique = new Map<string, Omit<RankedStoreApp, 'rank'>>()
    for (const feed of byType.get(priceType) ?? []) {
      for (const item of feed) {
        if (
          (typeof item.id !== 'string' && typeof item.id !== 'number') ||
          typeof item.name !== 'string' ||
          !item.name.trim() ||
          typeof item.url !== 'string'
        )
          continue
        let appUrl: URL
        try {
          appUrl = new URL(item.url)
        } catch {
          continue
        }
        if (
          appUrl.protocol !== 'https:' ||
          appUrl.hostname !== 'apps.apple.com' ||
          !/\/id\d+(?:\/|$)/.test(appUrl.pathname)
        )
          continue
        const genreEntry = Array.isArray(item.genres)
          ? item.genres.find(
              (entry): entry is { name: string; genreId?: string } =>
                !!entry &&
                typeof entry === 'object' &&
                'name' in entry &&
                typeof entry.name === 'string'
            )
          : undefined
        const genre =
          genreForAppleId(genreEntry?.genreId) ??
          genreForAppleName(genreEntry?.name)
        const id = String(item.id)
        if (!unique.has(id))
          unique.set(id, {
            id,
            name: item.name.trim().slice(0, 200),
            nameEn:
              typeof item.nameEn === 'string'
                ? item.nameEn.trim().slice(0, 200)
                : undefined,
            url: appUrl.href,
            icon: '📱',
            category: genre?.label ?? genreEntry?.name,
            genreId: genreEntry?.genreId,
            platforms: ['ios'],
            regions: [market.code],
            iosUrl: appUrl.href,
            priceType,
          })
      }
    }
    return [...unique.values()]
  }
  const free = collect('free')
  const paid = collect('paid')
  let apps: RankedStoreApp[]
  if (type === 'all') {
    apps = []
    const seen = new Set<string>()
    const max = Math.max(free.length, paid.length)
    for (let index = 0; index < max && apps.length < requestedLimit; index++) {
      for (const app of [free[index], paid[index]]) {
        if (!app || seen.has(app.id)) continue
        seen.add(app.id)
        apps.push({ ...app, rank: apps.length + 1 })
        if (apps.length >= requestedLimit) break
      }
    }
  } else {
    apps = (type === 'free' ? free : paid)
      .slice(0, requestedLimit)
      .map((app, index) => ({ ...app, rank: index + 1 }))
  }
  if (!apps.length) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'ranking-source-unavailable' })
  }
    res.setHeader('Cache-Control', cacheHeader)
    return res.status(200).json({ apps })
}
