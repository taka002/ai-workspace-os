import type { NextApiRequest, NextApiResponse } from 'next'
import {
  appAvailability,
  catalogUrlKey,
  isRegionalService,
  officialAppAvailability,
} from '@/utils/catalogAvailability'
import type { AppAvailability } from '@/utils/catalogAvailability'

export type TrendingApp = AppAvailability & {
  id: string
  nameJa?: string
  nameEn?: string
  url: string
}

const ttl = 15 * 60 * 1000
const manualCooldown = 60 * 1000
type Discovery = {
  apps: TrendingApp[]
  checkedAppleIds: string[]
  updatedAt: number
}
let cached: { time: number; data: Discovery } | undefined
let pending: Promise<Discovery> | undefined

async function json(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5500) })
  if (!response.ok) throw new Error('Discovery source unavailable')
  return response.json()
}

type AppleListing = {
  trackId: number
  wrapperType: string
  trackName?: string
  primaryGenreName?: string
  sellerUrl?: string
}
type ChartCandidate = {
  name: string
  market?: string
  regions: string[]
  score: number
}

async function lookupApps(market: string, ids: string[]) {
  const payload = await json(
    `https://itunes.apple.com/lookup?country=${market}&entity=software&id=${ids.join(',')}`
  )
  if (!Array.isArray(payload?.results)) throw new Error('Invalid Apple lookup')
  return new Map(
    (payload.results as AppleListing[])
      .filter((entry) => entry?.wrapperType === 'software')
      .map((entry) => [String(entry.trackId), entry])
  )
}

function officialSite(address?: string) {
  try {
    const url = new URL(address ?? '')
    if (url.protocol === 'https:' && !url.username && !url.password)
      return appAvailability(url.href).webUrl
  } catch {
    return undefined
  }
}

async function appleApps() {
  const markets = ['jp', 'us', 'gb', 'au', 'ca', 'sg', 'fr']
  const charts = await Promise.allSettled(
    markets.map((market) =>
      json(
        `https://rss.marketingtools.apple.com/api/v2/${market}/apps/top-free/100/apps.json`
      )
    )
  )
  const candidates = new Map<string, ChartCandidate>()
  charts.forEach((chart, index) => {
    const entries =
      chart.status === 'fulfilled' ? chart.value?.feed?.results : null
    if (!Array.isArray(entries)) return
    entries.slice(0, 100).forEach((entry, rank) => {
      if (
        !/^\d{1,20}$/.test(entry?.id) ||
        typeof entry.name !== 'string' ||
        isRegionalService(entry.name)
      )
        return
      const id = String(entry.id)
      const candidate: ChartCandidate = candidates.get(id) ?? {
        name: entry.name,
        regions: [],
        score: 0,
      }
      if (markets[index] !== 'jp') candidate.market ??= markets[index]
      candidate.regions.push(
        markets[index] === 'gb' ? 'UK' : markets[index].toUpperCase()
      )
      candidate.score += (markets[index] === 'jp' ? 3 : 1) / (rank + 10)
      candidates.set(id, candidate)
    })
  })
  const ranked = [...candidates]
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 160)
  if (!ranked.length) throw new Error('Apple charts unavailable')
  const apps: TrendingApp[] = []
  const foreign = new Map<string, string[]>()
  const checkedAppleIds: string[] = []
  // Sequential batches limit request bursts against the public Lookup API.
  for (let offset = 0; offset < ranked.length; offset += 40) {
    const ids = ranked.slice(offset, offset + 40).map(([id]) => id)
    try {
      const entries = await lookupApps('jp', ids)
      checkedAppleIds.push(...ids)
      for (const id of ids) {
        const item = entries.get(id)
        const iosUrl = `https://apps.apple.com/jp/app/id${id}`
        const official = officialAppAvailability(iosUrl)
        const candidate = candidates.get(id)
        if (!item && official?.webUrl && candidate) {
          apps.push({
            id: `apple:${id}`,
            nameEn: candidate.name.slice(0, 200),
            url: official.webUrl,
            webUrl: official.webUrl,
            platforms: ['pc'],
            regions: candidate.regions.filter((region) => region !== 'JP'),
          })
          continue
        }
        if (!item && candidate?.market) {
          const list = foreign.get(candidate.market) ?? []
          list.push(id)
          foreign.set(candidate.market, list)
        }
        if (
          typeof item?.trackName !== 'string' ||
          isRegionalService(`${item.trackName} ${item.primaryGenreName ?? ''}`)
        )
          continue
        const regions = [
          ...new Set(['JP', ...(candidates.get(id)?.regions ?? [])]),
        ]
        const webUrl = official?.webUrl ?? officialSite(item.sellerUrl)
        apps.push({
          id: `apple:${id}`,
          nameJa: item.trackName.slice(0, 200),
          ...official,
          url: webUrl ?? iosUrl,
          webUrl,
          iosUrl,
          platforms: official?.platforms ?? (webUrl ? ['pc', 'ios'] : ['ios']),
          regions,
        })
      }
    } catch {
      // Failed batches provide no evidence of availability or removal.
    }
  }
  await Promise.allSettled(
    [...foreign].map(async ([market, ids]) => {
      const listings = await lookupApps(market, ids)
      for (const [id, item] of listings) {
        const webUrl = officialSite(item.sellerUrl)
        const candidate = candidates.get(id)
        if (
          !webUrl ||
          !candidate ||
          isRegionalService(
            `${item.trackName ?? candidate.name} ${item.primaryGenreName ?? ''}`
          )
        )
          continue
        apps.push({
          id: `apple:${id}`,
          nameEn: (item.trackName ?? candidate.name).slice(0, 200),
          url: webUrl,
          webUrl,
          platforms: ['pc'],
          regions: candidate.regions.filter((region) => region !== 'JP'),
        })
      }
    })
  )
  apps.sort(
    (a, b) =>
      (candidates.get(b.id.slice(6))?.score ?? 0) -
      (candidates.get(a.id.slice(6))?.score ?? 0)
  )
  return { apps, checkedAppleIds }
}

async function webApps(): Promise<TrendingApp[]> {
  const since = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60
  const feed = await json(
    `https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=100&numericFilters=created_at_i>${since}`
  )
  if (!Array.isArray(feed?.hits)) throw new Error('Web discovery unavailable')
  const now = Date.now() / 1000
  return feed.hits
    .filter(
      (hit: { title?: string; url?: string }) =>
        typeof hit?.title === 'string' &&
        typeof hit.url === 'string' &&
        /\b(app|tool|web|online|editor|dashboard|generator|builder|tracker)\b/i.test(
          hit.title
        ) &&
        !isRegionalService(hit.title)
    )
    .sort(
      (
        a: { points: number; created_at_i: number },
        b: { points: number; created_at_i: number }
      ) =>
        (b.points + 20) / (1 + (now - b.created_at_i) / 86400) -
        (a.points + 20) / (1 + (now - a.created_at_i) / 86400)
    )
    .flatMap((hit: { title: string; url: string }) => {
      try {
        const url = new URL(hit.url)
        if (
          url.protocol !== 'https:' ||
          /(^|\.)(github\.com|youtube\.com|youtu\.be|news\.ycombinator\.com)$/.test(
            url.hostname
          )
        )
          return []
        const availability = appAvailability(url.href)
        if (!availability.webUrl) return []
        return [
          {
            ...availability,
            id: catalogUrlKey(url.href),
            nameEn: hit.title.replace(/^Show HN:\s*/i, '').slice(0, 200),
            url: url.href,
          },
        ]
      } catch {
        return []
      }
    })
}

async function discover(): Promise<Discovery> {
  const [apple, web] = await Promise.allSettled([appleApps(), webApps()])
  const stores = apple.status === 'fulfilled' ? apple.value.apps : []
  const sites = web.status === 'fulfilled' ? web.value : []
  const storeUrls = new Set(stores.map((app) => catalogUrlKey(app.url)))
  const ranked = new Map<string, TrendingApp>()
  for (let index = 0; index < Math.max(stores.length, sites.length); index++) {
    const site = sites[index]
    for (const app of [
      stores[index],
      site && !storeUrls.has(catalogUrlKey(site.url)) ? site : undefined,
    ]) {
      if (app && !ranked.has(catalogUrlKey(app.url)))
        ranked.set(catalogUrlKey(app.url), app)
    }
  }
  if (!ranked.size) throw new Error('No discovery candidates')
  return {
    updatedAt: Date.now(),
    apps: [...ranked.values()],
    checkedAppleIds:
      apple.status === 'fulfilled' ? apple.value.checkedAppleIds : [],
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end()
  }
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (
      !cached ||
      Date.now() - cached.time >=
        (req.query.refresh === '1' ? manualCooldown : ttl)
    ) {
      pending ??= discover()
        .then((data) => {
          cached = { time: Date.now(), data }
          return data
        })
        .finally(() => {
          pending = undefined
        })
      return res.status(200).json(await pending)
    }
    return res.status(200).json(cached.data)
  } catch {
    return res.status(502).json({ apps: [] })
  }
}
