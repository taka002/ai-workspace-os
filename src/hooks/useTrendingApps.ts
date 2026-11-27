import { useCallback, useEffect, useRef, useState } from 'react'
import type { TrendingApp } from '@/pages/api/trending-apps'
import type { PopularApp } from '@/data/popularApps'
import { catalogUrlKey } from '@/utils/catalogAvailability'
import {
  emptyDiscovery,
  readDiscovery,
  saveDiscovery,
} from '@/utils/catalogDatabase'

const interval = 15 * 60 * 1000

export function useTrendingApps(
  loadCatalog: () => Promise<readonly PopularApp[]>,
  registeredUrls: readonly string[]
) {
  const [snapshot, setSnapshot] = useState(emptyDiscovery)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const active = useRef<AbortController | undefined>(undefined)

  const refresh = useCallback(
    async (force = false) => {
      if (active.current) return
      const controller = new AbortController()
      active.current = controller
      setStatus('loading')
      try {
        const [response, seeds] = await Promise.all([
          fetch(force ? '/api/trending-apps?refresh=1' : '/api/trending-apps', {
            signal: controller.signal,
          }),
          loadCatalog().catch(() => []),
        ])
        if (!response.ok) throw new Error('Discovery unavailable')
        const data: {
          apps: TrendingApp[]
          checkedAppleIds: string[]
          updatedAt: number
        } = await response.json()
        if (controller.signal.aborted) return
        const known = new Set(
          [...seeds.map((app) => app.url), ...registeredUrls].map(
            catalogUrlKey
          )
        )
        const next = await saveDiscovery(
          data.apps,
          data.checkedAppleIds,
          known,
          data.updatedAt
        )
        if (!controller.signal.aborted) {
          setSnapshot(next)
          setStatus('idle')
        }
      } catch {
        if (!controller.signal.aborted) setStatus('error')
      } finally {
        if (active.current === controller) active.current = undefined
      }
    },
    [loadCatalog, registeredUrls]
  )

  useEffect(() => {
    let mounted = true
    void readDiscovery()
      .then((saved) => {
        if (mounted)
          setSnapshot((current) => (current.updatedAt ? current : saved))
      })
      .catch(() => {})
    const initialRefresh = window.setTimeout(() => void refresh(), 0)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => void refresh(), interval)
    return () => {
      mounted = false
      active.current?.abort()
      active.current = undefined
      window.clearTimeout(initialRefresh)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [refresh])

  return { snapshot, status, refresh }
}
