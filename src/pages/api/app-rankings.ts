import type { NextApiRequest, NextApiResponse } from 'next'
import type { AppPlatform } from '@/utils/catalogAvailability'

export type RankedStoreApp = {
  id: string
  name: string
  nameEn?: string
  url: string
  icon: string
  category?: string
  platforms: AppPlatform[]
  regions: string[]
  iosUrl: string
  rank: number
  priceType: 'free' | 'paid'
}

type RankingResponse = { apps: RankedStoreApp[] } | { error: string }

const cacheHeader = 'public, max-age=300, s-maxage=1800, stale-while-revalidate=600'

function categoryFromGenre(genre: string | undefined) {
  const value = genre?.toLowerCase() ?? ''
  if (value.includes('game')) return 'ゲーム'
  if (value.includes('social')) return 'SNS・連絡'
  if (value.includes('business') || value.includes('productivity'))
    return '仕事・AI・クラウド'
  if (value.includes('education') || value.includes('book'))
    return '学習・読書'
  if (value.includes('music')) return '音楽・ラジオ・音声'
  if (value.includes('entertainment') || value.includes('photo'))
    return '動画・エンタメ'
  if (value.includes('travel') || value.includes('navigation'))
    return '乗換・地図・旅行'
  if (value.includes('shopping')) return '買い物・フリマ・決済'
  if (value.includes('finance')) return '買い物・フリマ・決済'
  return '生活・行政・ツール'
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
  if (
    (type !== 'free' && type !== 'paid') ||
    !/^[a-z]{2}$/.test(country)
  )
    return res.status(400).json({ error: 'invalid-ranking-query' })

  const url = `https://rss.marketingtools.apple.com/api/v2/${country}/apps/top-${type}/100/apps.json`

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error('Apple rankings unavailable')

    const payload: { feed?: { results?: unknown } } = await response.json()
    if (!Array.isArray(payload.feed?.results))
      throw new Error('Invalid Apple rankings response')

    const apps: RankedStoreApp[] = []
    for (const value of payload.feed.results.slice(0, 100)) {
      if (!value || typeof value !== 'object') continue
      const item = value as Record<string, unknown>
      if (
        typeof item.id !== 'string' ||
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

      const firstGenre = Array.isArray(item.genres)
        ? item.genres.find(
            (genre): genre is { name: string } =>
              !!genre &&
              typeof genre === 'object' &&
              'name' in genre &&
              typeof genre.name === 'string'
          )
        : undefined

      apps.push({
        id: item.id,
        name: item.name.trim().slice(0, 200),
        nameEn:
          typeof item.nameEn === 'string'
            ? item.nameEn.trim().slice(0, 200)
            : undefined,
        url: appUrl.href,
        icon: '📱',
        category: categoryFromGenre(firstGenre?.name),
        platforms: ['ios'],
        regions: [country.toUpperCase()],
        iosUrl: appUrl.href,
        rank: apps.length + 1,
        priceType: type,
      })
    }

    if (!apps.length) throw new Error('No valid Apple ranking entries')
    res.setHeader('Cache-Control', cacheHeader)
    return res.status(200).json({ apps })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'ranking-source-unavailable' })
  }
}
