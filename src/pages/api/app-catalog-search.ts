import type { NextApiRequest, NextApiResponse } from 'next'
import { isRegionalService } from '@/utils/catalogAvailability'

export type StoreApp = { id: number; name: string; url: string }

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

  const country = 'jp'
  const url = new URL('https://itunes.apple.com/search')
  url.search = new URLSearchParams({
    term,
    country,
    lang: req.query.language === 'en' ? 'en_us' : 'ja_jp',
    entity: 'software',
    limit: '30',
    explicit: 'No',
  }).toString()

  try {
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
    for (const item of payload.results.slice(0, 30)) {
      if (
        !item ||
        !Number.isSafeInteger(item.trackId) ||
        item.trackId <= 0 ||
        typeof item.trackName !== 'string' ||
        !item.trackName.trim() ||
        isRegionalService(`${item.trackName} ${item.primaryGenreName ?? ''}`) ||
        seen.has(item.trackId)
      )
        continue

      seen.add(item.trackId)
      apps.push({
        id: item.trackId,
        name: item.trackName.trim().slice(0, 200),
        url: `https://apps.apple.com/${country}/app/id${item.trackId}`,
      })
    }

    res.setHeader('Cache-Control', cacheHeader)
    return res.status(200).json({ apps })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ apps: [] })
  }
}
