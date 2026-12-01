import { useEffect, useMemo, useRef, useState } from 'react'
import type { PopularApp } from '@/data/popularApps'
import {
  cameraUrl,
  detectLauncherOS,
  resolveAppLaunchUrl,
  toEffectiveOS,
} from '@/utils/launcherPlatform'
import type {
  EffectiveOS,
  LauncherOS,
  LaunchDestination,
} from '@/utils/launcherPlatform'
import { GuideButton } from './RightPanelGuideButton'
import {
  LauncherAppBadge,
  LauncherIconPicker,
  appIcons,
  folderIcons,
} from './RightPanelIcons'
import type { StoreApp } from '@/pages/api/app-catalog-search'
import { useTrendingApps } from '@/hooks/useTrendingApps'
import { appAvailability, catalogUrlKey } from '@/utils/catalogAvailability'
import type { AppAvailability, AppPlatform } from '@/utils/catalogAvailability'
import {
  catalogCapacity,
  readCatalogMetadata,
  writeCatalogMetadata,
} from '@/utils/catalogDatabase'
import { categoryLabel, launcherLabels } from './rightPanelLocale'
import type { PanelLanguage } from './rightPanelLocale'
import { folderColorsFor } from '@/utils/folderThemes'
import type { FolderThemeSettings } from '@/utils/folderThemes'
import { saleSources } from '@/data/saleSources'
import type { RankedStoreApp } from '@/pages/api/app-rankings'
import {
  appMatchesGenre,
  catalogMarkets,
  catalogRegionGroups,
  marketForRegion,
  normalizeMarketCode,
  rankingGenres,
  regionMatchesMarket,
} from '@/utils/catalogMarkets'
import type { CSSProperties, FormEvent, PointerEvent, ReactNode } from 'react'

export type CatalogApp = AppAvailability & {
  name: string
  nameEn?: string
  icon: string
  iconOverride?: string
  url: string
  description?: string
  rank?: number
  priceType?: 'free' | 'paid'
  price?: string
  genreId?: string
  isSale?: boolean
}
type SearchableApp = CatalogApp & {
  kana?: string
  category?: string
  keywords?: string
}
type CatalogMode = 'search' | 'trends' | 'rankings' | 'sales'
type PriceFilter = 'all' | 'free' | 'paid'
type RankingLimit = 100 | 500 | 1000
type RankingResponseState = {
  key: string
  status: 'ready' | 'partial' | 'fallback'
  apps: SearchableApp[]
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (letter) =>
      String.fromCharCode(letter.charCodeAt(0) - 0x60)
    )
    .replace(/[^\p{L}\p{N}]/gu, '')
}
type Folder = {
  id: string
  parent: string | null
  name: string
  icon: string
  items: CatalogApp[]
}
type Usage = { count: number; lastUsed: number; app?: CatalogApp }
type Data = {
  folders: Folder[]
  active: string | null
  registered: CatalogApp[]
  catalogUpdates?: CatalogApp[]
  presetOverrides?: Record<string, { items: CatalogApp[] }>
  unfiledItems: CatalogApp[]
  usage: Record<string, Usage>
}
type Target = { folder: string; url?: string; unfiled?: boolean }
type View =
  | 'catalog'
  | 'folder'
  | 'actions'
  | 'move'
  | 'camera'
  | 'add-to'
  | 'edit-icon'
  | null

const emptyCatalog: readonly PopularApp[] = []
const storeId = (url: string) =>
  /^https:\/\/apps\.apple\.com\/.+\/id(\d+)(?:[?#]|$)/.exec(url)?.[1]
const TOP_LIMIT = 30
const catalogPlatforms: {
  value: AppPlatform | ''
  label: string
  labelEn: string
}[] = [
  { value: '', label: 'すべて', labelEn: 'All' },
  { value: 'ios', label: 'iOS', labelEn: 'iOS' },
  { value: 'android', label: 'Android', labelEn: 'Android' },
  { value: 'pc', label: 'PC', labelEn: 'PC' },
]
const globalServiceDomains = [
  'youtube.com',
  'youtu.be',
  'x.com',
  'twitter.com',
  'instagram.com',
  'facebook.com',
  'threads.com',
  'whatsapp.com',
  'telegram.org',
  'discord.com',
  'tiktok.com',
  'chatgpt.com',
  'openai.com',
  'gemini.google.com',
  'google.com',
  'gmail.com',
  'microsoft.com',
  'copilot.microsoft.com',
  'claude.ai',
  'spotify.com',
  'netflix.com',
  'amazon.com',
]

function appIdentity(app: CatalogApp) {
  return catalogUrlKey(app.url)
}

function marketSearchShortcuts(
  country: string,
  platform: AppPlatform | '',
  term: string,
  genreId: string
): SearchableApp[] {
  const market = catalogMarkets.find((entry) => entry.code === country)
  const genre = rankingGenres.find((entry) => entry.id === genreId)
  const searchTerm = term || genre?.query || 'popular apps'
  const platforms: AppPlatform[] = platform
    ? [platform]
    : ['ios', 'android', 'pc']
  return platforms.map((targetPlatform) => {
    let url: URL
    if (targetPlatform === 'ios') {
      url = new URL(
        `https://apps.apple.com/${country.toLowerCase()}/search`
      )
      url.searchParams.set('term', searchTerm)
    } else if (targetPlatform === 'android') {
      url = new URL('https://play.google.com/store/search')
      url.search = new URLSearchParams({
        q: searchTerm,
        c: 'apps',
        gl: country,
        hl: market?.language ?? 'en',
      }).toString()
    } else {
      url = new URL('https://www.google.com/search')
      url.search = new URLSearchParams({
        q: searchTerm,
        gl: country.toLowerCase(),
        hl: market?.language ?? 'en',
      }).toString()
    }
    return {
      name: `${genre?.label ?? searchTerm} · ${market?.label ?? country} ${
        targetPlatform === 'ios'
          ? 'App Store'
          : targetPlatform === 'android'
            ? 'Google Play'
            : 'Web'
      }`,
      nameEn: `${genre?.labelEn ?? searchTerm} · ${country} ${
        targetPlatform === 'ios'
          ? 'App Store'
          : targetPlatform === 'android'
            ? 'Google Play'
            : 'Web'
      }`,
      icon:
        targetPlatform === 'ios'
          ? '🍎'
          : targetPlatform === 'android'
            ? '▶️'
            : '🌐',
      url: url.href,
      iosUrl: targetPlatform === 'ios' ? url.href : undefined,
      androidUrl: targetPlatform === 'android' ? url.href : undefined,
      webUrl: targetPlatform === 'pc' ? url.href : undefined,
      platforms: [targetPlatform],
      regions: [country],
      category: genre?.label,
      keywords: searchTerm,
      description: `選択した地域（${country}）のストア・Web検索を開きます。`,
    }
  })
}

function appIsGlobalService(app: Pick<CatalogApp, 'url'>) {
  try {
    const host = new URL(app.url).hostname.toLowerCase().replace(/^www\./, '')
    return globalServiceDomains.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    )
  } catch {
    return false
  }
}

function appMatchesRegion(app: CatalogApp, region: string) {
  if (region === 'global') return true
  const info = app.platforms ? app : appAvailability(app.url)
  if (region === 'web') return !!info.webUrl
  if (region === 'install')
    return !!(info.pcUrl || info.androidUrl || info.iosUrl)
  const regions = (info.regions ?? []).map(normalizeMarketCode)
  if (regions.some((code) => regionMatchesMarket(region, code))) return true
  try {
    const url = new URL(app.url)
    const host = url.hostname.toLowerCase()
    if (host === 'apps.apple.com') {
      const storeCountry = url.pathname.split('/')[1]?.toUpperCase()
      if (storeCountry && !regionMatchesMarket(region, storeCountry))
        return false
    }
    if (host === 'play.google.com') {
      const storeCountry = url.searchParams.get('gl')
      if (storeCountry && !regionMatchesMarket(region, storeCountry))
        return false
    }
  } catch {
    return false
  }
  if (appIsGlobalService(app)) return true
  if (regions.length > 0) return false
  try {
    const tld = new URL(app.url).hostname.toLowerCase().split('.').pop()
    const tldMarket = {
      jp: 'JP',
      kr: 'KR',
      tw: 'TW',
      hk: 'HK',
      sg: 'SG',
      th: 'TH',
      vn: 'VN',
      id: 'ID',
      my: 'MY',
      ph: 'PH',
      in: 'IN',
      uk: 'GB',
      de: 'DE',
      fr: 'FR',
      it: 'IT',
      es: 'ES',
      nl: 'NL',
      se: 'SE',
      ch: 'CH',
      br: 'BR',
      mx: 'MX',
      tr: 'TR',
    }[tld ?? '']
    return tldMarket ? regionMatchesMarket(region, tldMarket) : false
  } catch {
    return false
  }
}

function appMatchesPlatform(app: CatalogApp, platform: AppPlatform | '') {
  const info = app.platforms ? app : appAvailability(app.url)
  return !platform || info.platforms?.includes(platform)
}

function marketPriority(
  app: CatalogApp,
  region: string,
  country: string
) {
  if (region === 'global') return 1
  const appRegions = (app.regions ?? []).map(normalizeMarketCode)
  if (appRegions.includes(country)) return 0
  if (appRegions.some((market) => regionMatchesMarket(region, market))) return 1
  if (appMatchesRegion(app, region) && !appIsGlobalService(app)) return 1
  if (appIsGlobalService(app)) return 2
  return 3
}

const storageKey = 'ai_shain_right_panel_catalog_v1'
const usageKey = 'ai_shain_right_panel_catalog_usage_v1'
export const launcherColumns = 3
const previousKey = 'ai_shain_right_panel_folders_v1'
const initial: Data = {
  folders: [],
  active: null,
  unfiledItems: [],
  registered: [],
  usage: {},
}
const button =
  'min-h-[42px] max-w-full break-words rounded-md border border-[#c7aa72]/55 bg-slate-800/90 px-3.5 py-2 text-sm text-slate-100 shadow-sm transition hover:border-[#e4ce9f]/80 hover:bg-slate-700/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d6bb82] disabled:opacity-50'
const input =
  'min-h-[42px] w-full rounded-md border border-slate-500 bg-slate-900/80 px-3 text-slate-50 placeholder:text-slate-400 focus:border-[#d6bb82] focus:outline-none'

function currentTimestamp() {
  return Date.now()
}

function newFolderId() {
  return (
    globalThis.crypto.randomUUID?.() ??
    `folder-${Date.now()}-${Math.random().toString(36).slice(2)}`
  )
}

function parseApp(value: unknown): CatalogApp {
  if (!value || typeof value !== 'object') throw new Error()
  const { name, nameEn, icon, iconOverride, url } = value as Partial<CatalogApp>
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof icon !== 'string' ||
    typeof url !== 'string'
  )
    throw new Error()
  const address = url.trim()
  if (
    (!/^[a-z][a-z\d+.-]*:\/\//i.test(address) && address !== 'ms-settings:') ||
    /[\u0000-\u001f\u007f]/.test(address)
  )
    throw new Error()
  const parsed = new URL(address)
  if (
    /^(javascript|vbscript|data|blob|file|filesystem|about|chrome|chrome-extension|edge|intent):$/.test(
      parsed.protocol
    )
  )
    throw new Error()
  return {
    name: name.trim(),
    ...(typeof nameEn === 'string' && nameEn.trim()
      ? { nameEn: nameEn.trim() }
      : {}),
    icon: icon.trim() || '🔗',
    iconOverride: appIcons.find((choice) => choice === iconOverride),
    url: parsed.href,
  }
}

function mergeApps(base: CatalogApp[], added: CatalogApp[]) {
  return [...new Map([...base, ...added].map((app) => [app.url, app])).values()]
}

function putApp(items: CatalogApp[], app: CatalogApp) {
  const saved = items.find((item) => item.url === app.url)
  return mergeApps(items, [
    { ...app, iconOverride: app.iconOverride ?? saved?.iconOverride },
  ])
}

export type FolderPopup = {
  title: string
  items: CatalogApp[]
  onHold: (app: CatalogApp) => void
}

function normalizeFolderName(name: string) {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function storedApps(values: unknown): CatalogApp[] {
  if (!Array.isArray(values)) return []
  return values.flatMap((value: unknown) => {
    if (!value || typeof value !== 'object') return []
    const app = value as Partial<CatalogApp> & { emoji?: string }
    try {
      const parsed = parseApp({ ...app, icon: app.icon ?? app.emoji ?? '🔗' })
      return [{ ...app, ...parsed }]
    } catch {
      return []
    }
  })
}

function migrateFolders(
  saved: Partial<Data> & { apps?: unknown; items?: unknown }
): Data {
  const byName = new Map<string, Folder>()
  const ids = new Map<string, string>()
  const originalFolders = Array.isArray(saved.folders) ? saved.folders : []
  const rootItems = Array.isArray(saved.items) ? saved.items : []
  const unfiled = mergeApps(storedApps(saved.unfiledItems), [
    ...storedApps(saved.apps),
    ...storedApps(rootItems),
    ...storedApps(originalFolders),
  ])
  for (const value of [...originalFolders, ...rootItems] as unknown[]) {
    if (!value || typeof value !== 'object') continue
    const folder = value as Partial<Folder> & {
      apps?: unknown
      url?: unknown
      emoji?: string
    }
    if (
      folder.url ||
      typeof folder.id !== 'string' ||
      typeof folder.name !== 'string'
    )
      continue
    const key = normalizeFolderName(folder.name)
    if (!key) continue
    const items = mergeApps(storedApps(folder.apps), storedApps(folder.items))
    const existing = byName.get(key)
    ids.set(folder.id, existing?.id ?? folder.id)
    if (existing) {
      existing.items = mergeApps(existing.items, items)
    } else {
      byName.set(key, {
        id: folder.id,
        parent: typeof folder.parent === 'string' ? folder.parent : null,
        icon:
          typeof folder.icon === 'string'
            ? folder.icon
            : (folder.emoji ?? '📁'),
        name: folder.name.trim(),
        items,
      })
    }
  }

  const folders = [...byName.values()].map((folder) => ({
    ...folder,
    parent: folder.parent ? (ids.get(folder.parent) ?? null) : null,
  }))
  const folderById = new Map(folders.map((folder) => [folder.id, folder]))
  for (const folder of folders) {
    const visited = new Set([folder.id])
    let parent = folder.parent
    while (parent) {
      if (visited.has(parent)) {
        folder.parent = null
        break
      }
      visited.add(parent)
      parent = folderById.get(parent)?.parent ?? null
    }
  }

  const presetOverrides: NonNullable<Data['presetOverrides']> = {}
  for (const key of Object.keys(launcherLabels)) {
    const entry = saved.presetOverrides?.[key]
    if (entry) {
      presetOverrides[key] = {
        items: storedApps(Array.isArray(entry) ? entry : entry.items),
      }
    }
  }

  return {
    folders,
    active: saved.active ? (ids.get(saved.active) ?? null) : null,
    unfiledItems: unfiled,
    presetOverrides,
    registered: storedApps(saved.registered),
    catalogUpdates: storedApps(saved.catalogUpdates),
    usage: saved.usage ?? {},
  }
}

function resolveStoredApps(data: Data, effectiveOS: EffectiveOS): Data {
  const resolve = (app: CatalogApp): CatalogApp => ({
    ...app,
    url: resolveAppLaunchUrl(app, effectiveOS),
  })

  return {
    ...data,
    folders: data.folders.map((folder) => ({
      ...folder,
      items: folder.items.map(resolve),
    })),
    registered: data.registered.map(resolve),
    ...(data.catalogUpdates
      ? { catalogUpdates: data.catalogUpdates.map(resolve) }
      : {}),
    unfiledItems: data.unfiledItems.map(resolve),
    ...(data.presetOverrides
      ? {
          presetOverrides: Object.fromEntries(
            Object.entries(data.presetOverrides).map(([key, entry]) => [
              key,
              { ...entry, items: entry.items.map(resolve) },
            ])
          ),
        }
      : {}),
  }
}

function shift<T>(items: T[], index: number, offset: number) {
  const next = [...items]
  ;[next[index], next[index + offset]] = [next[index + offset], next[index]]
  return next
}

function descendants(folders: Folder[], id: string) {
  const ids = new Set([id])
  for (const parent of ids) {
    for (const folder of folders) {
      if (folder.parent === parent) ids.add(folder.id)
    }
  }
  return ids
}

export function HoldButton({
  children,
  onPress,
  onHold,
  selected,
  className = button,
  guide,
  style,
}: {
  children: ReactNode
  onPress: () => void
  onHold: () => void
  selected?: boolean
  className?: string
  guide?: string
  style?: CSSProperties
}) {
  const press = useRef<
    { id: number; x: number; y: number; timer: number } | undefined
  >(undefined)
  const suppress = useRef(false)
  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (press.current?.id !== event.pointerId) return
    window.clearTimeout(press.current.timer)
    press.current = undefined
  }
  useEffect(() => () => window.clearTimeout(press.current?.timer), [])

  return (
    <GuideButton
      type="button"
      guide={guide}
      aria-pressed={selected}
      style={{ ...style, WebkitTouchCallout: 'none', userSelect: 'none' }}
      className={`${className} touch-manipulation select-none ${selected ? 'ring-2 ring-[#d6bb82]' : ''}`}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        suppress.current = false
        press.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          timer: window.setTimeout(() => {
            suppress.current = true
            onHold()
          }, 500),
        }
      }}
      onPointerMove={(event) => {
        const current = press.current
        if (
          current &&
          Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 8
        ) {
          suppress.current = true
          cancel(event)
        }
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (
          event.key === 'ContextMenu' ||
          (event.shiftKey && event.key === 'F10')
        ) {
          event.preventDefault()
          onHold()
        }
      }}
      onClick={() => {
        if (!suppress.current) onPress()
        suppress.current = false
      }}
    >
      {children}
    </GuideButton>
  )
}

function CatalogList({
  name,
  apps,
  featured = false,
  language,
  trendStatus,
  trendUpdatedAt,
  trendAdded,
  onRefresh,
  appGuide,
  appLabel,
  onLaunch,
  onAdd,
  activeUrls,
  emptyMessage,
}: {
  name: string
  apps: SearchableApp[]
  featured?: boolean
  language: PanelLanguage
  trendStatus: 'idle' | 'loading' | 'error'
  trendUpdatedAt: number
  trendAdded: number
  onRefresh: () => void
  appGuide: (app: CatalogApp, featured?: boolean) => string
  appLabel: (app: CatalogApp) => string
  onLaunch: (app: CatalogApp) => void
  onAdd: (app: CatalogApp) => void
  activeUrls: ReadonlySet<string>
  emptyMessage?: string
}) {
  const t = (jp: string, en: string) => (language === 'en' ? en : jp)
  return (
    <section className="space-y-1" aria-label={featured ? name : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-bold">{name}</h3>
        {featured && (
          <button
            type="button"
            className={`${button} text-xs`}
            disabled={trendStatus === 'loading'}
            onClick={onRefresh}
          >
            {t('最新探索', 'Discover now')}
          </button>
        )}
      </div>
      {featured && trendUpdatedAt > 0 && (
        <p className="text-xs text-slate-300">
          {t('最終更新', 'Last updated')}{' '}
          {new Date(trendUpdatedAt).toLocaleString(
            language === 'en' ? 'en' : 'ja-JP'
          )}{' '}
          · {t('新規追加', 'New')} {trendAdded}
        </p>
      )}
      {featured && trendStatus !== 'idle' && (
        <p role="status" className="text-xs text-slate-300">
          {trendStatus === 'loading'
            ? t('最新アプリを取得中…', 'Fetching the latest charts…')
            : t(
                '最新リストを取得できませんでした。保存済みの候補を表示しています。',
                'Could not refresh the charts. Showing saved suggestions.'
              )}
        </p>
      )}
      {apps.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {apps.map((app) => {
            const info = app.platforms ? app : appAvailability(app.url)
            const added = activeUrls.has(app.url)
            return (
              <HoldButton
                key={app.url}
                className="relative flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-[#c7aa72]/35 bg-slate-800/90 px-2 pb-3 pt-7 text-center text-slate-100 shadow-sm transition hover:border-[#d6bb82]/70 hover:bg-slate-700/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d6bb82]"
                guide={appGuide(app, true)}
                onPress={() => onLaunch(app)}
                onHold={() => onAdd(app)}
              >
                {app.rank !== undefined && (
                  <span className="absolute left-1.5 top-1.5 rounded-full border border-[#d6bb82]/70 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-[#f3dfa9]">
                    {app.rank}
                  </span>
                )}
                {app.isSale && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[9px] font-bold text-white">
                    SALE情報
                  </span>
                )}
                <LauncherAppBadge app={app} label={appLabel(app)} />
                <span className="w-full truncate text-xs font-bold">
                  {appLabel(app)}
                  {added && ' ✓'}
                </span>
                {app.description && (
                  <span className="line-clamp-2 w-full text-left text-[11px] leading-snug text-slate-300">
                    {app.description}
                  </span>
                )}
                {app.category && (
                  <span className="block max-w-full truncate text-[10px] text-slate-300">
                    {categoryLabel(app.category, language)}
                  </span>
                )}
                <span className="flex flex-wrap justify-center gap-1 text-xs text-slate-300">
                  {[
                    ...(info.platforms ?? []).map(
                      (item) =>
                        ({ pc: 'PC', android: 'Android', ios: 'iOS' })[item]
                    ),
                    ...(info.regions ?? []),
                  ].map((badge) => (
                    <span
                      key={badge}
                      className="rounded border border-white/10 bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-100"
                    >
                      {badge}
                    </span>
                  ))}
                  {!app.isSale && (
                    <span className="rounded border border-[#d6bb82]/35 bg-slate-900 px-1.5 py-0.5 text-[10px] text-[#f3dfa9]">
                      {app.priceType === 'free'
                        ? t('無料 · FREE', 'FREE')
                        : app.priceType === 'paid'
                          ? `${t('有料', 'PAID')}${app.price ? ` · ${app.price}` : ''}`
                          : t('価格未確認', 'Price unverified')}
                    </span>
                  )}
                </span>
                {featured && info.webUrl && (
                  <span className="text-xs">
                    {t('Web版を開く', 'Open web version')}
                  </span>
                )}
              </HoldButton>
            )
          })}
        </div>
      ) : (
        <p className="col-span-full text-sm text-slate-300">
          {emptyMessage ?? t('一致するアプリがありません。', 'No matching apps.')}
        </p>
      )}
    </section>
  )
}

export default function RightPanelAppCatalog({
  loadCatalog,
  language,
  os,
  presets,
  folderThemeSettings,
  onEditFolderTheme,
  onFolderOpen,
  onUnfiledOpen,
  editMode = false,
  children,
}: {
  loadCatalog: () => Promise<readonly PopularApp[]>
  language: PanelLanguage
  os?: LauncherOS | null
  presets: Record<string, CatalogApp[]>
  folderThemeSettings: FolderThemeSettings
  onEditFolderTheme: (key: string, label: string) => void
  onFolderOpen?: (open: boolean) => void
  onUnfiledOpen?: () => void
  editMode?: boolean
  children: (
    controls: ReactNode,
    launcher: {
      popular: CatalogApp[]
      presetApps: (key: string) => CatalogApp[]
      launch: (app: CatalogApp) => void
      holdApp: (app: CatalogApp, preset?: string) => void
      appLabel: (app: CatalogApp) => string
      appGuide: (app: CatalogApp) => string
      folderPopup?: FolderPopup
      unfiledPopup?: FolderPopup
    }
  ) => ReactNode
}) {
  const [data, setData] = useState(initial)
  const [loaded, setLoaded] = useState(false)
  const [view, setView] = useState<View>(null)
  const registeredUrls = useMemo(
    () => data.registered.map((app) => app.url),
    [data.registered]
  )
  const {
    snapshot: trendSnapshot,
    status: trendStatus,
    refresh: refreshTrends,
  } = useTrendingApps(
    loadCatalog,
    registeredUrls
  )
  const [trendLimit, setTrendLimit] = useState<60 | 100>(60)
  const [catalogMode, setCatalogMode] = useState<CatalogMode>('search')
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all')
  const [rankingLimit, setRankingLimit] = useState<RankingLimit>(500)
  const [visibleRankings, setVisibleRankings] = useState(25)
  const [selectedGenre, setSelectedGenre] = useState('')
  const [platform, setPlatform] = useState<AppPlatform | ''>('')
  const [region, setRegion] = useState('global')
  const [rankingResponse, setRankingResponse] =
    useState<RankingResponseState | null>(null)
  const rankingMarket = marketForRegion(region)
  const rankingCountry =
    rankingMarket?.code ??
    (region === 'asia'
      ? 'KR'
      : region === 'europe'
        ? 'GB'
        : region === 'americas'
          ? 'US'
          : region === 'other'
            ? 'GB'
            : 'US')
  const marketChartKey = `${rankingCountry}:${priceFilter}:${
    catalogMode === 'rankings' ? rankingLimit : 100
  }:${selectedGenre}`
  const needsMarketChart =
    catalogMode === 'rankings' ||
    (catalogMode === 'trends' &&
      (region !== 'global' || priceFilter !== 'all'))
  const isLoadingIosRankings = view === 'catalog' && needsMarketChart
  const rankingStatus =
    isLoadingIosRankings && rankingResponse?.key !== marketChartKey
      ? 'loading'
      : isLoadingIosRankings
        ? rankingResponse?.status ?? 'loading'
        : 'idle'
  const iosRankings =
    rankingResponse?.key === marketChartKey ? rankingResponse.apps : []
  function matchesPlatform(app: CatalogApp) {
    return appMatchesPlatform(app, platform)
  }
  function matchesAvailability(app: CatalogApp) {
    return matchesPlatform(app) && appMatchesRegion(app, region)
  }
  const [target, setTarget] = useState<Target>()
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState(emptyCatalog)
  const [catalogFailed, setCatalogFailed] = useState(false)
  const [pendingApp, setPendingApp] = useState<CatalogApp>()
  const [appIcon, setAppIcon] = useState<string>()
  const [shortcutIcon, setShortcutIcon] = useState<string>()
  const [folderIcon, setFolderIcon] = useState<string>(folderIcons[0])
  const [remote, setRemote] = useState<{ key: string; apps: StoreApp[] }>({
    key: '',
    apps: [],
  })
  const remoteCache = useRef(new Map<string, StoreApp[]>())
  const t = (jp: string, en: string) => (language === 'en' ? en : jp)
  const [message, setMessage] = useState('')
  const [storageError, setStorageError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const camera = useRef<HTMLVideoElement>(null)
  const importFile = useRef<HTMLInputElement>(null)
  const usage = useRef<Data['usage']>({})

  useEffect(() => {
    const effectiveOS = toEffectiveOS(detectLauncherOS(navigator))
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) {
        const saved = resolveStoredApps(
          migrateFolders(JSON.parse(stored)),
          effectiveOS
        )
        usage.current = saved.usage
        const recent = localStorage.getItem(usageKey)
        if (recent) usage.current = JSON.parse(recent)
        setData({ ...saved, usage: usage.current })
      } else {
        const old: unknown = JSON.parse(
          localStorage.getItem(previousKey) ?? '[]'
        )
        if (Array.isArray(old)) {
          const folders = old
            .filter((name): name is string => typeof name === 'string')
            .map((name, index) => ({
              id: `legacy-${index}`,
              parent: null,
              name,
              icon: '📁',
              items: [],
            }))
          setData(
            resolveStoredApps(
              migrateFolders({ folders, active: folders[0]?.id ?? null }),
              effectiveOS
            )
          )
        }
      }
    } catch {
      setStorageError(true)
    }
    let mounted = true
    void readCatalogMetadata<Pick<Data, 'catalogUpdates' | 'registered'>>(
      'imports'
    )
      .then((imports) => {
        if (mounted && imports)
          setData((current) =>
            resolveStoredApps({ ...current, ...imports }, effectiveOS)
          )
      })
      .catch(() => setStorageError(true))
      .finally(() => {
        if (mounted) setLoaded(true)
      })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!loaded) return
    try {
      const raw = localStorage.getItem(storageKey)
      const legacy = raw ? (JSON.parse(raw) as Partial<Data>) : {}
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...data,
          registered: legacy.registered,
          catalogUpdates: legacy.catalogUpdates,
        })
      )
    } catch {
      queueMicrotask(() => setStorageError(true))
    }
  }, [data, loaded])

  useEffect(() => {
    if (!loaded) return
    void writeCatalogMetadata('imports', {
      registered: data.registered,
      catalogUpdates: data.catalogUpdates,
    })
      .then(() => {
        const raw = localStorage.getItem(storageKey)
        if (!raw) return
        const folders = JSON.parse(raw) as Partial<Data>
        if (!folders.registered && !folders.catalogUpdates) return
        delete folders.registered
        delete folders.catalogUpdates
        localStorage.setItem(storageKey, JSON.stringify(folders))
      })
      .catch(() => setStorageError(true))
  }, [data.registered, data.catalogUpdates, loaded])

  useEffect(() => {
    const element = dialog.current
    if (view && element && !element.open) element.showModal()
    if (!view && element?.open) element.close()
  }, [view])

  useEffect(() => {
    if (view !== 'camera') return
    let ended = false
    let stream: MediaStream | undefined
    const video = camera.current
    async function startCamera() {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        })
        if (ended || !video) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        video.srcObject = stream
      } catch {
        if (!ended)
          setMessage(
            language === 'en'
              ? 'Could not open the camera. Check the connection and browser permissions.'
              : 'カメラを開けませんでした。ブラウザのカメラ許可と接続を確認してください。'
          )
      }
    }
    void startCamera()
    return () => {
      ended = true
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [view, language])

  const shouldLoadCatalog =
    view === 'catalog' || view === 'add-to' || language === 'en'
  const hasCatalog = catalog !== emptyCatalog
  useEffect(() => {
    if (!shouldLoadCatalog || hasCatalog) return
    let cancelled = false
    loadCatalog()
      .then((apps) => {
        if (!cancelled) setCatalog(apps)
      })
      .catch(() => {
        if (!cancelled) setCatalogFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [shouldLoadCatalog, hasCatalog, loadCatalog])

  const active = data.folders.find((folder) => folder.id === data.active)
  const branch = active?.parent ?? null
  const tabs = data.folders.filter((folder) => folder.parent === branch)
  const childTabs = data.folders.filter(
    (folder) => folder.parent === active?.id
  )
  function presetApps(key: string) {
    return data.presetOverrides?.[key]?.items ?? presets[key] ?? []
  }

  const selectedPreset = target?.folder.startsWith('preset:')
    ? target.folder.slice(7)
    : undefined
  const selectedPresetLabel = Object.entries(launcherLabels).find(
    ([key]) => key === selectedPreset
  )?.[1][language === 'en' ? 1 : 0]
  const selected = data.folders.find((folder) => folder.id === target?.folder)
  const selectedList = target?.unfiled
    ? data.unfiledItems
    : selectedPreset
      ? presetApps(selectedPreset)
      : (selected?.items ?? [])
  const selectedApp = selectedList.find((app) => app.url === target?.url)
  const historyApp = target?.url ? data.usage[target.url]?.app : undefined
  const actionApp = selectedApp ?? historyApp
  const siblings = data.folders.filter(
    (folder) => folder.parent === selected?.parent
  )
  const position = selectedApp
    ? selectedList.indexOf(selectedApp)
    : siblings.findIndex((folder) => folder.id === selected?.id)
  const total = selectedApp ? selectedList.length : siblings.length
  const blocked =
    selected && !selectedApp
      ? descendants(data.folders, selected.id)
      : new Set<string>()
  const destinations = data.folders.filter(
    (folder) =>
      !blocked.has(folder.id) &&
      folder.id !== (selectedApp ? selected?.id : selected?.parent)
  )
  const builtIns = useMemo<SearchableApp[]>(() => {
    const updates = new Map(data.catalogUpdates?.map((app) => [app.url, app]))
    return catalog.map(
      ({ nameJa, nameEn, kana, category, emoji, url, keywords }) => ({
        name: nameJa,
        nameEn,
        kana,
        category,
        icon: emoji,
        url,
        keywords,
        ...updates.get(url),
      })
    )
  }, [catalog, data.catalogUpdates])
  const trendApps = useMemo(
    () =>
      new Map(
        trendSnapshot.apps.map((entry): [string, SearchableApp] => [
          entry.id,
          {
            ...entry,
            name: entry.nameJa ?? entry.nameEn ?? '',
            nameEn: entry.nameEn,
            icon: '📱',
            category: entry.iosUrl ? 'App Store' : undefined,
          },
        ])
      ),
    [trendSnapshot.apps]
  )
  const dictionary = useMemo(() => {
    const unavailable = new Set(trendSnapshot.unavailable)
    const apps = new Map<string, SearchableApp>()
    for (const app of builtIns) {
      const id = appIdentity(app)
      if (!unavailable.has(id))
        apps.set(id, { ...appAvailability(app.url), ...app })
    }
    for (const [id, trend] of trendApps) {
      const key = appIdentity(trend)
      const seed = apps.get(id) ?? apps.get(key)
      if (id !== key) apps.delete(id)
      apps.set(key, {
        ...seed,
        webUrl: undefined,
        pcUrl: undefined,
        androidUrl: undefined,
        iosUrl: undefined,
        ...trend,
      })
    }
    return [...apps.values()]
  }, [builtIns, trendApps, trendSnapshot.unavailable])
  const allApps = useMemo(
    () => mergeApps(dictionary, data.registered),
    [dictionary, data.registered]
  )
  const saleApps = useMemo<SearchableApp[]>(
    () =>
      saleSources.map((source) => ({
        name: source.name,
        icon: source.icon,
        url: source.url,
        description: source.description,
        category: 'セール情報',
        isSale: true,
        platforms: [source.platform],
        regions: ['JP'],
      })),
    []
  )
  const fallbackRankings = useMemo<SearchableApp[]>(() => {
    let candidates = allApps
      .filter((app) => appMatchesRegion(app, region))
      .filter((app) => appMatchesGenre(app, selectedGenre))
    if (platform === 'ios') {
      candidates = candidates.filter((app) => app.platforms?.includes('ios'))
    } else if (platform === 'android') {
      candidates = candidates.filter(
        (app) =>
          app.platforms?.includes('android') ||
          (app.platforms?.includes('pc') && Boolean(app.webUrl))
      )
    } else if (platform === 'pc') {
      candidates = candidates.filter(
        (app) => app.platforms?.includes('pc') || Boolean(app.webUrl)
      )
    }

    const market = catalogMarkets.find(
      (entry) => entry.code === rankingCountry
    )
    return candidates
      .sort(
        (left, right) =>
          marketPriority(left, region, rankingCountry) -
          marketPriority(right, region, rankingCountry)
      )
      .slice(0, 1000)
      .map((app, index) => {
      if (
        platform === 'android' &&
        !app.platforms?.includes('android') &&
        app.webUrl
      ) {
        const androidSearch = new URL(
          'https://play.google.com/store/search'
        )
        androidSearch.search = new URLSearchParams({
          q: app.name,
          c: 'apps',
          gl: rankingCountry,
          hl: market?.language ?? 'en',
        }).toString()
        const androidUrl = androidSearch.href
        return {
          ...app,
          url: androidUrl,
          androidUrl,
          platforms: ['android'],
          regions: [rankingCountry],
          rank: index + 1,
          priceType: app.priceType,
        }
      }
      return {
        ...app,
        rank: index + 1,
        priceType: app.priceType,
      }
      })
  }, [allApps, platform, region, rankingCountry, selectedGenre])
  const knownApps = useMemo(
    () =>
      new Map(
        mergeApps(Object.values(presets).flat(), allApps).map((app) => [
          app.url,
          app,
        ])
      ),
    [presets, allApps]
  )

  const appNames = useMemo(
    () => new Map(builtIns.map((app) => [appIdentity(app), app])),
    [builtIns]
  )
  function appLabel(app: CatalogApp) {
    return language === 'en'
      ? app.nameEn || appNames.get(appIdentity(app))?.nameEn || app.name
      : app.name
  }

  const searchingCatalog = view === 'catalog' && catalogMode === 'search'
  const searchIndex = useMemo(() => {
    if (!searchingCatalog) return []
    const catalogIds = new Set(dictionary.map(appIdentity))
    const candidates: SearchableApp[] = [
      ...dictionary,
      ...data.registered.filter((app) => !catalogIds.has(appIdentity(app))),
    ]
    return candidates.map((app) => {
      const name = normalizeSearch(app.name)
      const english = normalizeSearch(app.nameEn ?? '')
      const kana = normalizeSearch(app.kana ?? '')
      const category = app.category ?? ''
      const keywords = (app.keywords ?? '')
        .split(/\s+/)
        .map(normalizeSearch)
        .filter(Boolean)
      return {
        app,
        names: [name, english, kana, ...keywords],
        fields: [
          name,
          english,
          kana,
          normalizeSearch(category),
          normalizeSearch(categoryLabel(category, 'en')),
          ...keywords,
        ],
      }
    })
  }, [dictionary, data.registered, searchingCatalog])
  const searchText = query.trim()
  const queryKey = normalizeSearch(searchText)
  const terms = searchText.split(/\s+/).map(normalizeSearch).filter(Boolean)
  const activeGenre = rankingGenres.find((genre) => genre.id === selectedGenre)
  const matches =
    view !== 'catalog' || catalogMode !== 'search'
      ? []
      : searchIndex.filter(
          ({ app, fields }) =>
            appMatchesGenre(app, selectedGenre) &&
            (!terms.length ||
              terms.every((term) =>
                fields.some((field) => field.includes(term))
              ))
        )
  const remoteTerm =
    searchText ||
    activeGenre?.query ||
    (region !== 'global' || priceFilter !== 'all' ? 'popular apps' : '')
  const remoteKey =
    view === 'catalog' &&
    catalogMode === 'search' &&
    remoteTerm &&
    remoteTerm.length <= 100
      ? `${language}:${region}:${rankingCountry}:${platform}:${selectedGenre}:${remoteTerm}`
      : ''

  useEffect(() => {
    if (!remoteKey) return
    const cached = remoteCache.current.get(remoteKey)
    if (cached) {
      setRemote({ key: remoteKey, apps: cached })
      return
    }

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          term: remoteTerm,
          language,
          country: rankingCountry.toLowerCase(),
          platform,
        })
        if (selectedGenre) params.set('genre', selectedGenre)
        const response = await fetch(`/api/app-catalog-search?${params}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('App Store search unavailable')
        const { apps }: { apps: StoreApp[] } = await response.json()
        if (controller.signal.aborted) return
        const cache = remoteCache.current
        cache.set(remoteKey, apps)
        if (cache.size > 24) {
          const oldest = cache.keys().next().value
          if (oldest !== undefined) cache.delete(oldest)
        }
        setRemote({ key: remoteKey, apps })
      } catch {
        if (!controller.signal.aborted) setRemote({ key: remoteKey, apps: [] })
      }
    }, 450)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [
    language,
    platform,
    rankingCountry,
    region,
    remoteKey,
    remoteTerm,
    selectedGenre,
  ])

  useEffect(() => {
    if (view !== 'catalog' || !needsMarketChart) return

    const controller = new AbortController()
    const requestKey = marketChartKey
    const country = rankingCountry
    const limit = catalogMode === 'rankings' ? rankingLimit : 100
    const types: Array<'free' | 'paid'> =
      priceFilter === 'all' ? ['free', 'paid'] : [priceFilter]
    void Promise.allSettled(
      types.map(async (type) => {
        const params = new URLSearchParams({
          country: country.toLowerCase(),
          type,
          limit: String(limit),
        })
        if (selectedGenre) params.set('genre', selectedGenre)
        const response = await fetch(`/api/app-rankings?${params}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('Ranking source unavailable')
        const payload = (await response.json()) as {
          apps: RankedStoreApp[]
        }
        if (!Array.isArray(payload.apps) || payload.apps.length === 0)
          throw new Error('Ranking response is empty')
        return payload.apps.map((app) => ({
          name: app.name,
          nameEn: app.nameEn,
          url: app.url,
          icon: app.icon,
          category: app.category,
          genreId: app.genreId,
          platforms: app.platforms,
          regions: app.regions,
          iosUrl: app.iosUrl,
          rank: app.rank,
          priceType: app.priceType,
          price: app.price,
        }))
      })
    ).then((settled) => {
      if (controller.signal.aborted) return
      const lists = settled.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : []
      )
      if (lists.length === 0) {
        setRankingResponse({
          key: requestKey,
          status: 'fallback',
          apps: [],
        })
        return
      }
      const apps: SearchableApp[] = []
      const seen = new Set<string>()
      for (let index = 0; index < limit && apps.length < limit; index++) {
        for (const list of lists) {
          const app = list[index]
          if (!app || apps.length >= limit) continue
          const identity = appIdentity(app)
          if (seen.has(identity)) continue
          seen.add(identity)
          apps.push({ ...app, rank: apps.length + 1 })
        }
      }
      setRankingResponse({
        key: requestKey,
        status: lists.length < types.length ? 'partial' : 'ready',
        apps,
      })
    })

    return () => controller.abort()
  }, [
    catalogMode,
    needsMarketChart,
    priceFilter,
    rankingCountry,
    rankingLimit,
    marketChartKey,
    selectedGenre,
    view,
  ])

  const localApps =
    view === 'catalog' && catalogMode === 'search'
      ? matches
          .map(({ app }) => app)
          .filter(matchesAvailability)
          .filter((app) => priceFilter === 'all' || app.priceType === priceFilter)
      : []
  const localStoreIds = new Set(localApps.map((app) => storeId(app.url)))
  const remoteApps: SearchableApp[] =
    remoteKey && remote.key === remoteKey
      ? remote.apps
          .filter((app) => !localStoreIds.has(String(app.id)))
          .filter(
            (app) => priceFilter === 'all' || app.priceType === priceFilter
          )
          .filter((app) => appMatchesGenre(app, selectedGenre))
          .map((app) => ({
            name: app.name,
            nameEn: app.nameEn,
            description: app.description,
            category: app.category,
            genreId: app.genreId,
            icon: '📱',
            url: app.url,
            platforms: app.platforms,
            regions: app.regions,
            iosUrl: app.iosUrl,
            androidUrl: app.androidUrl,
            webUrl: app.webUrl,
            priceType: app.priceType,
            price: app.price,
          }))
          .filter(matchesAvailability)
      : []
  const sortedResults = [...remoteApps, ...localApps].sort(
    (left, right) =>
      marketPriority(left, region, rankingCountry) -
      marketPriority(right, region, rankingCountry)
  )
  const searching = Boolean(remoteKey) && remote.key !== remoteKey
  const regionalSearchFallback =
    region !== 'global' && !searching
      ? marketSearchShortcuts(
          rankingCountry,
          platform,
          searchText,
          selectedGenre
        ).filter(
          (app) =>
            matchesAvailability(app) &&
            appMatchesGenre(app, selectedGenre) &&
            (priceFilter === 'all' || app.priceType === priceFilter) &&
            terms.every((term) =>
              normalizeSearch(
                `${app.name} ${app.nameEn ?? ''} ${app.description ?? ''} ${app.keywords ?? ''}`
              ).includes(term)
            )
        )
      : []
  const results =
    sortedResults.length > 0 ? sortedResults : regionalSearchFallback
  const canAddName =
    Boolean(queryKey) &&
    !selectedGenre &&
    !searching &&
    !matches.some(({ names }) => names.includes(queryKey)) &&
    !remoteApps.some((app) => normalizeSearch(app.name) === queryKey)
  const localTrendApps =
    trendSnapshot.featuredIds.flatMap((id) => {
      const app = trendApps.get(id)
      return app && matchesAvailability(app) ? [app] : []
    })
  const marketChartApps =
    (rankingStatus === 'ready' || rankingStatus === 'partial')
      ? iosRankings.map((app) => {
          if (platform === 'android') {
            const url = new URL('https://play.google.com/store/search')
            url.search = new URLSearchParams({
              q: app.name,
              c: 'apps',
              gl: rankingCountry,
              hl:
                catalogMarkets.find((market) => market.code === rankingCountry)
                  ?.language ?? 'en',
            }).toString()
            return {
              ...app,
              url: url.href,
              androidUrl: url.href,
              platforms: ['android'] as AppPlatform[],
              regions: [rankingCountry],
            }
          }
          if (platform === 'pc') {
            const url = new URL('https://www.google.com/search')
            url.search = new URLSearchParams({
              q: app.name,
              gl: rankingCountry.toLowerCase(),
              hl:
                catalogMarkets.find((market) => market.code === rankingCountry)
                  ?.language ?? 'en',
            }).toString()
            return {
              ...app,
              url: url.href,
              webUrl: url.href,
              platforms: ['pc'] as AppPlatform[],
              regions: [rankingCountry],
            }
          }
          return app
        })
      : []
  const marketChartIdentities = new Set(marketChartApps.map(appIdentity))
  const rankingSource =
    marketChartApps.length > 0
      ? [
          ...marketChartApps,
          ...fallbackRankings.filter(
              (fallback) => !marketChartIdentities.has(appIdentity(fallback))
          ),
        ]
      : fallbackRankings
  const rankingHasPriceData = rankingSource.some((app) => app.priceType)
  const matchesSearchTerms = (app: SearchableApp) => {
    const fields = [
      app.name,
      app.nameEn ?? '',
      app.category ?? '',
      app.keywords ?? '',
      app.description ?? '',
    ].map(normalizeSearch)
    return terms.every((term) => fields.some((field) => field.includes(term)))
  }
  const rankingResults = rankingSource
    .filter(matchesAvailability)
    .filter(
      (app) =>
        appMatchesGenre(app, selectedGenre) &&
        matchesSearchTerms(app) &&
        (priceFilter === 'all' || app.priceType === priceFilter)
    )
    .slice(0, rankingLimit)
    .map((app, index) => ({ ...app, rank: index + 1 }))
  const rankingSearchFallback =
    rankingResults.length === 0 &&
    priceFilter === 'all' &&
    (rankingStatus === 'fallback' || rankingStatus === 'partial')
      ? marketSearchShortcuts(
          rankingCountry,
          platform,
          searchText,
          selectedGenre
        ).filter(
          (app) =>
            matchesAvailability(app) &&
            appMatchesGenre(app, selectedGenre) &&
            matchesSearchTerms(app)
        )
      : []
  const filteredTrendResults = (region === 'global'
    ? localTrendApps
    : marketChartApps.length > 0
      ? marketChartApps
      : localTrendApps
  )
    .filter(matchesAvailability)
    .filter((app) => appMatchesGenre(app, selectedGenre))
    .filter(matchesSearchTerms)
    .filter((app) => priceFilter === 'all' || app.priceType === priceFilter)
    .slice(0, trendLimit)
  const trendResults =
    filteredTrendResults.length > 0
      ? filteredTrendResults
      : region !== 'global' && priceFilter === 'all'
        ? marketSearchShortcuts(
            rankingCountry,
            platform,
            searchText,
            selectedGenre
          ).filter(
            (app) =>
              matchesAvailability(app) &&
              appMatchesGenre(app, selectedGenre) &&
              matchesSearchTerms(app)
          )
        : filteredTrendResults
  const salesResults = saleApps
    .filter(matchesPlatform)
    .filter(matchesSearchTerms)

  function updateQuery(value: string) {
    setShortcutIcon(undefined)
    setQuery(value)
    setMessage('')
  }

  const folderCountLabel = (folder: Folder) =>
    `${folder.name} (${folder.items.length})`

  function folderPath(folder: Folder) {
    const names = [folder.name]
    let parent = data.folders.find((entry) => entry.id === folder.parent)
    while (parent) {
      names.unshift(parent.name)
      const parentId = parent.parent
      parent = data.folders.find((entry) => entry.id === parentId)
    }
    return `${names.join(' / ')} (${folder.items.length})`
  }
  const popular = useMemo(
    () =>
      Object.entries(data.usage)
        .filter(([, entry]) => entry.count > 0)
        .sort(
          ([, left], [, right]) =>
            right.count - left.count || right.lastUsed - left.lastUsed
        )
        .flatMap(([url, entry]) => {
          const app = entry.app ?? knownApps.get(url)
          return app ? [app] : []
        }),
    [data.usage, knownApps]
  )

  const featuredApps = useMemo(() => {
    const selected: SearchableApp[] = []
    const seen = new Set<string>()
    const append = (app: SearchableApp | undefined) => {
      if (!app || selected.length >= TOP_LIMIT) return
      const key = appIdentity(app)
      if (seen.has(key)) return
      seen.add(key)
      selected.push(app)
    }
    for (const app of popular) {
      append(app)
      if (selected.length === TOP_LIMIT) return selected
    }
    const featuredIds = trendSnapshot.featuredIds
    for (
      let index = 0;
      index < Math.max(featuredIds.length, builtIns.length) &&
      selected.length < TOP_LIMIT;
      index++
    ) {
      append(trendApps.get(featuredIds[index]))
      append(builtIns[index])
    }
    return selected
  }, [popular, builtIns, trendApps, trendSnapshot.featuredIds])

  function select(id: string | null) {
    onFolderOpen?.(id !== null)
    setData((current) => ({ ...current, active: id }))
  }

  function open(next: View) {
    if (next === 'folder' || next === 'move') setFolderIcon(folderIcons[0])
    setMessage('')
    setView(next)
  }

  function recordUse(app: CatalogApp) {
    const key = new URL(app.url).href
    const next = {
      ...usage.current,
      [key]: {
        count: (usage.current[key]?.count ?? 0) + 1,
        lastUsed: currentTimestamp(),
        app: { ...app, url: key },
      },
    }
    saveUsage(next)
  }

  function saveUsage(next: Data['usage']) {
    usage.current = next
    try {
      localStorage.setItem(usageKey, JSON.stringify(next))
    } catch {
      setStorageError(true)
    }
    setData((current) => ({ ...current, usage: next }))
  }

  function appGuide(app: CatalogApp, adding = false) {
    const operation = adding
      ? t(
          'タップで開く / 長押しでフォルダに追加',
          'Tap to open / Long-press to add to a folder'
        )
      : t(
          'タップで開く / 長押しで操作メニュー',
          'Tap to open / Long-press for options'
        )
    const platform = os ?? 'PC'
    const launchTarget = destinationFor(app, platform)
    const { kind } = launchTarget
    const destination = {
      web: t('Webサイト', 'Website'),
      'google-play': 'Google Play',
      'app-store': 'App Store',
      device: t('端末のアプリ', 'Device app'),
      camera: t('カメラ', 'Camera'),
    }[kind]
    return `${operation} · ${platform} / ${destination}`
  }

  function destinationFor(
    app: CatalogApp,
    deviceOS: LauncherOS
  ): LaunchDestination {
    const url = resolveAppLaunchUrl(app, toEffectiveOS(deviceOS))
    if (url === cameraUrl) return { url, kind: 'camera' }
    const parsed = new URL(url)
    if (
      parsed.hostname === 'apps.apple.com' ||
      parsed.hostname === 'itunes.apple.com'
    )
      return { url, kind: 'app-store' }
    if (parsed.hostname === 'play.google.com')
      return { url, kind: 'google-play' }
    return {
      url,
      kind: /^(https?):$/.test(parsed.protocol) ? 'web' : 'device',
    }
  }

  function launch(app: CatalogApp) {
    const destination = destinationFor(app, os ?? detectLauncherOS(navigator))
    recordUse(app)
    if (destination.kind === 'camera') {
      open('camera')
    } else if (destination.kind === 'device') {
      window.location.assign(destination.url)
    } else {
      window.open(destination.url, '_blank', 'noopener,noreferrer')
    }
  }

  function holdApp(app: CatalogApp, preset?: string) {
    const url = new URL(app.url).href
    if (
      preset &&
      (preset !== 'popular' ||
        presetApps(preset).some((item) => item.url === url))
    ) {
      actions(`preset:${preset}`, url)
      return
    }
    const folder = data.folders.find((entry) =>
      entry.items.some((item) => item.url === url)
    )
    const source = Object.keys(presets).find((key) =>
      presetApps(key).some((item) => item.url === url)
    )
    actions(folder?.id ?? (source ? `preset:${source}` : ''), url)
  }

  function changePreset(current: Data, key: string, apps: CatalogApp[]) {
    return {
      ...current,
      presetOverrides: { ...current.presetOverrides, [key]: { items: apps } },
    }
  }

  function addToPreset(current: Data, key: string, app: CatalogApp) {
    return changePreset(
      current,
      key,
      putApp(current.presetOverrides?.[key]?.items ?? presets[key] ?? [], app)
    )
  }

  function addApp(app: CatalogApp, register = false, folder = active) {
    if (!folder) return
    onFolderOpen?.(true)
    setData((current) => ({
      ...current,
      active: folder.id,
      registered: register
        ? mergeApps(current.registered, [app])
        : current.registered,
      folders: current.folders.map((entry) =>
        entry.id === folder.id
          ? { ...entry, items: putApp(entry.items, app) }
          : entry
      ),
    }))
    setMessage(
      t(
        `${appLabel(app)} を「${folder.name}」に追加しました。`,
        `Added ${appLabel(app)} to ${folder.name}.`
      )
    )
  }

  function chooseCatalogDestination(key: keyof typeof launcherLabels | Folder) {
    if (!pendingApp) return
    const app = { ...pendingApp, iconOverride: appIcon }
    if (view !== 'add-to') return
    open('catalog')
    if (typeof key !== 'string') {
      addApp(app, false, key)
      return
    }
    const label = launcherLabels[key][language === 'en' ? 1 : 0]
    setData((current) => addToPreset(current, key, app))
    setMessage(
      t(
        `${appLabel(app)} を「${label}」に追加しました。`,
        `Added ${appLabel(app)} to ${label}.`
      )
    )
  }

  function addSearchShortcut() {
    if (!canAddName || !active) return
    const app = {
      name: searchText,
      icon: '🔎',
      iconOverride: shortcutIcon,
      url: `https://www.google.com/search?${new URLSearchParams({ q: searchText })}`,
    }
    updateQuery('')
    recordUse(app)
    addApp(app, true)
  }

  function addFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const key = normalizeFolderName(name)
    if (!key) return
    const existing = data.folders.find(
      (folder) => normalizeFolderName(folder.name) === key
    )
    if (view === 'move' && existing) {
      if (destinations.some((folder) => folder.id === existing.id)) {
        moveTo(existing.id)
      } else {
        setMessage(
          t(
            'この名前のフォルダは移動先にできません。',
            'The existing folder with this name cannot be used as a destination.'
          )
        )
      }
      return
    }
    const id = newFolderId()
    const folder: Folder = {
      id,
      parent: view === 'move' ? null : branch,
      name,
      icon: folderIcon,
      items: [],
    }
    if (view === 'move') {
      moveTo(id, folder)
      return
    }
    onFolderOpen?.(true)
    setData((current) => {
      const match = current.folders.find(
        (entry) => normalizeFolderName(entry.name) === key
      )
      return match
        ? { ...current, active: match.id }
        : { ...current, active: id, folders: [...current.folders, folder] }
    })
    open(null)
  }

  function actions(folder: string, url?: string, unfiled = false) {
    setTarget({ folder, url, unfiled })
    open('actions')
  }

  function reorder(offset: number) {
    if (
      (!selected && !selectedPreset && !target?.unfiled) ||
      position < 0 ||
      position + offset < 0 ||
      position + offset >= total
    )
      return
    setData((current) => {
      if (target?.unfiled)
        return {
          ...current,
          unfiledItems: shift(current.unfiledItems, position, offset),
        }
      if (selectedPreset)
        return changePreset(
          current,
          selectedPreset,
          shift(selectedList, position, offset)
        )
      if (!selected) return current
      if (selectedApp) {
        return {
          ...current,
          folders: current.folders.map((folder) =>
            folder.id === selected.id
              ? { ...folder, items: shift(folder.items, position, offset) }
              : folder
          ),
        }
      }
      const indices = siblings.map((folder) =>
        current.folders.findIndex((entry) => entry.id === folder.id)
      )
      const folders = [...current.folders]
      folders[indices[position]] = siblings[position + offset]
      folders[indices[position + offset]] = selected
      return { ...current, folders }
    })
    open(null)
  }

  function updateAppSource(
    current: Data,
    update: (items: CatalogApp[]) => CatalogApp[]
  ) {
    if (target?.unfiled)
      return { ...current, unfiledItems: update(current.unfiledItems) }
    if (selectedPreset) {
      return changePreset(
        current,
        selectedPreset,
        update(
          current.presetOverrides?.[selectedPreset]?.items ??
            presets[selectedPreset] ??
            []
        )
      )
    }
    if (!selected) return current
    return {
      ...current,
      folders: current.folders.map((folder) =>
        folder.id === selected.id
          ? { ...folder, items: update(folder.items) }
          : folder
      ),
    }
  }

  function removeAppFromSource(current: Data, app: CatalogApp) {
    return updateAppSource(current, (items) =>
      items.filter((item) => item.url !== app.url)
    )
  }

  function saveAppIcon() {
    if (!actionApp) return
    const updated = { ...actionApp, iconOverride: appIcon }
    if (selectedApp) {
      setData((current) =>
        updateAppSource(current, (items) =>
          items.map((item) => (item.url === updated.url ? updated : item))
        )
      )
    }
    const entry = usage.current[updated.url]
    if (entry)
      saveUsage({
        ...usage.current,
        [updated.url]: {
          ...entry,
          app: { ...(entry.app ?? updated), iconOverride: appIcon },
        },
      })
    open(null)
  }

  function moveTo(destination: string | null, newFolder?: Folder) {
    if (!selected && !actionApp) return
    if (destination === null && actionApp) return
    if (
      destination !== null &&
      !newFolder &&
      !destinations.some((folder) => folder.id === destination)
    )
      return

    onFolderOpen?.(true)
    setData((current) => {
      const next = actionApp ? removeAppFromSource(current, actionApp) : current
      const folders = newFolder ? [...next.folders, newFolder] : next.folders
      return {
        ...next,
        active: actionApp ? destination : (selected?.id ?? null),
        folders: folders.map((folder) => {
          if (actionApp) {
            return folder.id === destination
              ? { ...folder, items: putApp(folder.items, actionApp) }
              : folder
          }
          return folder.id === selected?.id
            ? { ...folder, parent: destination }
            : folder
        }),
      }
    })
    open(null)
  }

  function moveToPreset(key: keyof typeof launcherLabels) {
    if (!actionApp || selectedPreset === key) return
    setData((current) =>
      addToPreset(removeAppFromSource(current, actionApp), key, actionApp)
    )
    open(null)
  }

  function remove() {
    if (actionApp) {
      const label = appLabel(actionApp)
      if (
        !window.confirm(t(`「${label}」を削除しますか？`, `Delete “${label}”?`))
      )
        return
      if (selectedApp) {
        setData((current) => removeAppFromSource(current, actionApp))
      } else {
        const next = { ...usage.current }
        delete next[actionApp.url]
        saveUsage(next)
      }
      open(null)
      return
    }
    if (!selected) return
    const label = selected.name
    if (
      !window.confirm(
        t(
          `「${label}」を配下のフォルダとアプリも含めて削除しますか？`,
          `Delete “${label}” and everything in it?`
        )
      )
    )
      return
    setData((current) => ({
      ...current,
      active:
        current.active && blocked.has(current.active)
          ? selected.parent
          : current.active,
      folders: current.folders.filter((folder) => !blocked.has(folder.id)),
    }))
    open(null)
  }

  async function importCatalog(file: File) {
    try {
      const payload = JSON.parse(await file.text())
      if (payload?.version !== 1 || !Array.isArray(payload.apps))
        throw new Error()
      const apps = payload.apps.map(parseApp) as CatalogApp[]
      if (apps.length > catalogCapacity) throw new Error()
      const builtInUrls = new Set(builtIns.map((app) => app.url))
      const updates = apps.filter((app) => builtInUrls.has(app.url))
      const registered = apps.filter((app) => !builtInUrls.has(app.url))
      setData((current) => ({
        ...current,
        catalogUpdates: mergeApps(current.catalogUpdates ?? [], updates).slice(
          -catalogCapacity
        ),
        registered: mergeApps(current.registered, registered).slice(
          -catalogCapacity
        ),
      }))
      setMessage(
        t(
          `${apps.length}件のカタログ情報を取り込みました。`,
          `Imported ${apps.length} catalog entries.`
        )
      )
    } catch {
      setMessage(
        t(
          'インポートできませんでした。エクスポートと同じ形式のJSONファイルを選んでください。',
          'Import failed. Choose a JSON file in the exported format.'
        )
      )
    }
  }

  function exportCatalog() {
    const contents = JSON.stringify({ version: 1, apps: allApps }, null, 2)
    const url = URL.createObjectURL(
      new Blob([contents], { type: 'application/json' })
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'app-catalog.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const activeUrls = new Set(active?.items.map((item) => item.url) ?? [])
  function queueCatalogApp(app: CatalogApp) {
    setPendingApp(app)
    setAppIcon(app.iconOverride)
    open('add-to')
  }
  const catalogListProps = {
    language,
    trendStatus,
    trendUpdatedAt: trendSnapshot.updatedAt,
    trendAdded: trendSnapshot.added,
    onRefresh: () => {
      void refreshTrends(true)
    },
    appGuide,
    appLabel,
    onLaunch: launch,
    onAdd: queueCatalogApp,
    activeUrls,
  }

  const tileLabelClass =
    'w-full max-w-[76px] truncate rounded-md bg-white/90 px-1 text-center text-[11px] font-semibold leading-5 text-slate-950 shadow-sm'

  const controls = (
    <>
      {branch !== null && (
        <div className="flex min-w-0 flex-col items-center gap-1">
          <GuideButton
            type="button"
            aria-label={t('上のフォルダ', 'Parent folder')}
            className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border border-white/40 bg-slate-800/90 text-2xl text-white shadow-md transition hover:bg-slate-700"
            guide={t(
              'タップで上のフォルダを表示',
              'Tap to show the parent folder'
            )}
            onClick={() => select(branch)}
          >
            ⬆️
          </GuideButton>
          <span className={tileLabelClass}>{t('上のフォルダ', 'Parent')}</span>
        </div>
      )}
      {[...tabs, ...childTabs].map((folder) => {
        const colors = folderColorsFor(
          folderThemeSettings,
          `folder:${folder.id}`
        )
        return (
          <div
            key={folder.id}
            className="flex min-w-0 flex-col items-center gap-1"
          >
            <HoldButton
              selected={active?.id === folder.id}
              style={colors}
              className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border shadow-md transition hover:brightness-95"
              guide={
                editMode
                  ? t(
                      'タップして並び替え・削除などを選択',
                      'Tap to reorder, delete, or manage this folder'
                    )
                  : t(
                      'タップでフォルダを表示 / 長押しで操作メニュー',
                      'Tap to show folder / Long-press for options'
                    )
              }
              onPress={() =>
                editMode ? actions(folder.id) : select(folder.id)
              }
              onHold={() => actions(folder.id)}
            >
              <span aria-hidden="true" className="text-2xl">
                {folder.icon}
              </span>
              <span className="sr-only">{folder.name}</span>
              {folder.items.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow">
                  {folder.items.length > 99 ? '99+' : folder.items.length}
                </span>
              )}
            </HoldButton>
            <span className={tileLabelClass} title={folder.name}>
              {folder.name}
            </span>
          </div>
        )
      })}
      <div className="flex min-w-0 flex-col items-center gap-1">
        <GuideButton
          type="button"
          aria-label={t('フォルダを追加', 'Add folder')}
          className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border border-dashed border-white/70 bg-slate-900/65 text-3xl font-light text-white shadow-md transition hover:bg-slate-800"
          guide={t(
            '名前と絵文字を選んでフォルダを作成',
            'Create a folder with a name and emoji'
          )}
          onClick={() => open('folder')}
        >
          ＋
        </GuideButton>
        <span className={tileLabelClass}>{t('フォルダ追加', 'Add folder')}</span>
      </div>
      <div className="flex min-w-0 flex-col items-center gap-1">
        <GuideButton
          type="button"
          aria-label={t('アプリを追加', 'Add app')}
          className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border border-dashed border-white/70 bg-slate-900/65 text-2xl text-white shadow-md transition hover:bg-slate-800"
          guide={t('アプリカタログを表示', 'Open the app catalog')}
          onClick={() => open('catalog')}
        >
          ＋📱
        </GuideButton>
        <span className={tileLabelClass}>{t('アプリ追加', 'Add app')}</span>
      </div>
      {data.unfiledItems.length > 0 && (
        <div className="flex min-w-0 flex-col items-center gap-1">
          <GuideButton
            type="button"
            aria-label={t('未分類アプリ', 'Unfiled apps')}
            className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border border-amber-200/70 bg-slate-900/75 text-2xl text-white shadow-md transition hover:bg-slate-800"
            guide={t(
              '長押しでフォルダへ移動、または削除できます。',
              'Long-press an app to move or delete it.'
            )}
            onClick={onUnfiledOpen}
          >
            ⚠️
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow">
              {data.unfiledItems.length > 99
                ? '99+'
                : data.unfiledItems.length}
            </span>
          </GuideButton>
          <span className={tileLabelClass}>
            {t('未分類', 'Unfiled')}
          </span>
        </div>
      )}
      {storageError && (
        <p role="alert" className="col-span-full w-full text-sm text-red-700">
          {t(
            'ブラウザの保存領域にアクセスできませんでした。',
            'Browser storage is unavailable.'
          )}
        </p>
      )}
    </>
  )

  return (
    <>
      {children(controls, {
        popular: mergeApps(popular, presetApps('popular')),
        presetApps,
        launch,
        holdApp,
        appLabel,
        appGuide,
        folderPopup: active
          ? {
              title: `${active.icon} ${folderCountLabel(active)}`,
              items: active.items,
              onHold: (app) => actions(active.id, app.url),
            }
          : undefined,
        unfiledPopup: data.unfiledItems.length
          ? {
              title: `⚠️ ${t('未分類アプリ', 'Unfiled apps')} (${data.unfiledItems.length})`,
              items: data.unfiledItems,
              onHold: (app) => actions('', app.url, true),
            }
          : undefined,
      })}
      <dialog
        ref={dialog}
        aria-labelledby="right-panel-catalog-title"
        onCancel={(event) => {
          event.preventDefault()
          open(null)
        }}
        className="m-auto max-h-[85dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-2xl border border-[#d6bb82]/70 bg-slate-950/90 p-4 text-slate-100 shadow-2xl shadow-black/40 backdrop-blur-xl backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2
            id="right-panel-catalog-title"
            className="min-w-0 break-words font-bold"
          >
            {view === 'catalog'
              ? t('アプリカタログ', 'App catalog')
              : view === 'folder'
                ? t('新しいフォルダ', 'New folder')
                : view === 'camera'
                  ? t('カメラ', 'Camera')
                  : view === 'add-to'
                    ? t('追加先を選択', 'Choose a destination')
                    : view === 'edit-icon'
                      ? t('アプリアイコンを編集', 'Edit app icon')
                      : actionApp
                        ? appLabel(actionApp)
                        : selected?.name}
          </h2>
          <button type="button" className={button} onClick={() => open(null)}>
            {t('閉じる', 'Close')}
          </button>
        </div>
        {view === 'add-to' && pendingApp && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <LauncherAppBadge
                app={{ ...pendingApp, iconOverride: appIcon }}
                label={appLabel(pendingApp)}
              />
              <span>{appLabel(pendingApp)}</span>
            </div>
            <details>
              <summary className="min-h-[42px] cursor-pointer py-2">
                {t('アイコンを選ぶ', 'Choose app icon')}
              </summary>
              <LauncherIconPicker
                label={t('アプリアイコン', 'App icon')}
                options={appIcons}
                selected={appIcon}
                onSelect={setAppIcon}
                automaticLabel={t('自動', 'Auto')}
              />
            </details>
            <div className="flex gap-2">
              {(
                Object.keys(launcherLabels) as (keyof typeof launcherLabels)[]
              ).map((key) => (
                <GuideButton
                  key={key}
                  type="button"
                  className={button}
                  guide={t('タップでここに追加', 'Tap to add here')}
                  onClick={() => chooseCatalogDestination(key)}
                >
                  {launcherLabels[key][language === 'en' ? 1 : 0]}
                </GuideButton>
              ))}
              {data.folders.map((folder) => (
                <GuideButton
                  key={folder.id}
                  type="button"
                  className={button}
                  guide={t(
                    'タップでこのフォルダに追加',
                    'Tap to add to this folder'
                  )}
                  onClick={() => chooseCatalogDestination(folder)}
                >
                  {folder.icon} {folderPath(folder)}
                </GuideButton>
              ))}
            </div>
            <button
              type="button"
              className={button}
              onClick={() => open('catalog')}
            >
              {t('カタログに戻る', 'Back to catalog')}
            </button>
          </div>
        )}
        {view === 'edit-icon' && actionApp && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <LauncherAppBadge
                app={{ ...actionApp, iconOverride: appIcon }}
                label={appLabel(actionApp)}
              />
              <span>{appLabel(actionApp)}</span>
            </div>
            <LauncherIconPicker
              label={t('アプリアイコン', 'App icon')}
              options={appIcons}
              selected={appIcon}
              onSelect={setAppIcon}
              automaticLabel={t('自動', 'Auto')}
            />
            <button type="button" className={button} onClick={saveAppIcon}>
              {t('保存', 'Save')}
            </button>
          </div>
        )}
        {view === 'camera' && (
          <>
            <video
              ref={camera}
              autoPlay
              playsInline
              muted
              className="w-full rounded-lg bg-slate-900"
            />
            {message && (
              <p role="alert" className="mt-2 text-sm">
                {message}
              </p>
            )}
          </>
        )}
        {(view === 'folder' || view === 'move') && (
          <form onSubmit={addFolder} className="space-y-2">
            {view === 'move' && (
              <h3 className="font-bold">
                {t('新しい移動先フォルダ', 'Create a destination folder')}
              </h3>
            )}
            <label className="block">
              {t('フォルダ名', 'Folder name')}
              <input name="name" required className={input} />
            </label>
            <LauncherIconPicker
              label={t('フォルダアイコン', 'Folder icon')}
              options={folderIcons}
              selected={folderIcon}
              onSelect={(icon) => setFolderIcon(icon ?? folderIcons[0])}
            />
            <button className={button}>
              {view === 'move'
                ? t('作成して移動', 'Create and move')
                : t('作成', 'Create')}
            </button>
          </form>
        )}
        {view === 'catalog' && (
          <div className="space-y-3">
            <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label className="block min-w-0 text-xs font-semibold text-slate-200">
                {t('追加先フォルダ', 'Destination folder')}
                <select
                  value={active?.id ?? ''}
                  className={`${input} mt-1 text-sm`}
                  onChange={(event) => {
                    select(event.target.value || null)
                    setMessage('')
                  }}
                >
                  <option value="" disabled>
                    {t('フォルダを選択', 'Select a folder')}
                  </option>
                  {data.folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.icon} {folderPath(folder)}
                    </option>
                  ))}
                </select>
              </label>
              {!data.folders.length && (
                <button
                  type="button"
                  className={`${button} w-full sm:w-auto`}
                  onClick={() => open('folder')}
                >
                  {t('＋フォルダ', '+ Folder')}
                </button>
              )}
            </div>
            {message && (
              <p role="status" className="break-words text-sm text-slate-200">
                {message}
              </p>
            )}
            <div
              role="group"
              aria-label={t('カタログ表示モード', 'Catalog view mode')}
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  ['search', '🔎 カタログ検索', '🔎 Catalog'],
                  ['trends', '✨ 最新トレンド', '✨ Trending'],
                  ['rankings', '🏆 ランキング TOP500 / 1000', '🏆 Rankings'],
                  ['sales', '🏷️ セール情報', '🏷️ Sales'],
                ] as const
              ).map(([mode, label, labelEn]) => (
                <button
                  key={mode}
                  type="button"
                  className={`${button} min-h-9 rounded-full px-3 py-1.5 text-xs ${
                    catalogMode === mode
                      ? 'border-[#d6bb82] bg-[#c7aa72] font-bold text-slate-950'
                      : ''
                  }`}
                  aria-pressed={catalogMode === mode}
                  onClick={() => setCatalogMode(mode)}
                >
                  {t(label, labelEn)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label={t('OSで絞り込む', 'Filter by OS')}
                className="flex flex-wrap gap-1"
              >
                {catalogPlatforms.map((option) => (
                  <button
                    key={option.value || 'all'}
                    type="button"
                    className={`${button} min-h-9 rounded-full px-3 py-1.5 text-xs ${
                      platform === option.value
                        ? 'border-[#d6bb82] bg-[#c7aa72] font-bold text-slate-950'
                        : ''
                    }`}
                    aria-pressed={platform === option.value}
                    onClick={() => {
                      setPlatform(option.value)
                      setVisibleRankings(25)
                    }}
                  >
                    {t(option.label, option.labelEn)}
                  </button>
                ))}
              </div>
              {catalogMode !== 'sales' && (
                <div
                  role="group"
                  aria-label={t('価格タイプ', 'Price type')}
                  className="flex flex-wrap gap-1"
                >
                  {(
                    [
                      ['all', 'すべて', 'All'],
                      ['free', '無料', 'Free'],
                      ['paid', '有料', 'Paid'],
                    ] as const
                  ).map(([value, label, labelEn]) => (
                    <button
                      key={value}
                      type="button"
                      className={`${button} min-h-9 rounded-full px-3 py-1.5 text-xs ${
                        priceFilter === value
                          ? 'border-[#d6bb82] bg-[#c7aa72] font-bold text-slate-950'
                          : ''
                      }`}
                      aria-pressed={priceFilter === value}
                      onClick={() => {
                        setPriceFilter(value)
                        setVisibleRankings(25)
                      }}
                    >
                      {t(label, labelEn)}
                    </button>
                  ))}
                </div>
              )}
              {catalogMode === 'rankings' && (
                <div
                  role="group"
                  aria-label={t('ランキング件数', 'Ranking size')}
                  className="flex flex-wrap gap-1"
                >
                  {([100, 500, 1000] as const).map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      className={`${button} min-h-9 rounded-full px-3 py-1.5 text-xs ${
                        rankingLimit === limit
                          ? 'border-[#d6bb82] bg-[#c7aa72] font-bold text-slate-950'
                          : ''
                      }`}
                      aria-pressed={rankingLimit === limit}
                      onClick={() => {
                        setRankingLimit(limit)
                        setVisibleRankings(25)
                      }}
                    >
                      TOP {limit}
                    </button>
                  ))}
                </div>
              )}
              <select
                aria-label={t('地域・起動方法', 'Region and availability')}
                className={`${button} min-h-9 w-full px-3 py-1.5 text-xs sm:w-auto`}
                value={region}
                onChange={(event) => {
                  setRegion(event.target.value)
                  setVisibleRankings(25)
                }}
              >
                <optgroup label={t('広域', 'Regions')}>
                  <option value="global">{t('全世界（Global）', 'Worldwide (Global)')}</option>
                  <option value="other">{t('日米以外の海外', 'Outside Japan and the US')}</option>
                  {catalogRegionGroups.map((group) => (
                    <option key={group.value} value={group.value}>
                      {group.label}
                    </option>
                  ))}
                </optgroup>
                {[
                  '東アジア・東南アジア',
                  '北米・オセアニア',
                  'ヨーロッパ',
                  '中南米・中東',
                ].map((group) => (
                  <optgroup key={group} label={group}>
                    {catalogMarkets
                      .filter((market) => market.group === group)
                      .map((market) => (
                        <option key={market.code} value={market.code}>
                          {market.label} ({market.code} · {market.language})
                        </option>
                      ))}
                  </optgroup>
                ))}
                <optgroup label={t('表示条件', 'Display options')}>
                  <option value="web">{t('Web版あり', 'Web version')}</option>
                  <option value="install">
                    {t('インストール可', 'Installable')}
                  </option>
                </optgroup>
              </select>
            </div>

            {catalogMode !== 'sales' && (
              <label className="block text-xs font-semibold text-slate-200">
                {t('アプリを検索', 'Search apps')}
                <input
                  type="search"
                  value={query}
                  onChange={(event) => updateQuery(event.target.value)}
                  aria-describedby="right-panel-app-search-hint"
                  placeholder={t(
                    '例：楽天銀行、らいん、行政',
                    'e.g. LINE, Finance, travel'
                  )}
                  className={`${input} mt-1 text-base`}
                />
              </label>
            )}

            {catalogMode === 'trends' && (
              <>
                <div className="flex flex-wrap gap-2">
                  {([60, 100] as const).map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      className={`${button} min-h-9 rounded-full px-3 py-1.5 text-xs ${trendLimit === limit ? 'ring-2 ring-[#d6bb82]' : ''}`}
                      aria-pressed={trendLimit === limit}
                      onClick={() => setTrendLimit(limit)}
                    >
                      Top {limit}
                    </button>
                  ))}
                </div>
                <CatalogList
                  {...catalogListProps}
                  name={`${t('最新トレンド', 'Latest trends')} Top ${trendLimit}`}
                  apps={trendResults}
                  featured
                />
              </>
            )}

            {(catalogMode === 'search' ||
              catalogMode === 'rankings' ||
              catalogMode === 'trends') && (
              <div className="space-y-2">
                <p id="right-panel-app-search-hint" className="text-xs text-slate-300">
                  {t(
                    'タップで開く・長押しでフォルダに追加できます。',
                    'Tap to open / Long-press to add to a folder'
                  )}
                </p>
                <div
                  role="group"
                  aria-label={t('ジャンル', 'Genres')}
                  className="flex flex-wrap gap-1"
                >
                  {[
                    { id: '', label: 'すべて', labelEn: 'All' },
                    ...rankingGenres,
                  ].map((category) => (
                    <button
                      key={category.id || 'all'}
                      type="button"
                      aria-pressed={category.id === selectedGenre}
                      className={`${button} min-h-8 rounded-full px-2.5 py-1 text-[11px] ${
                        category.id === selectedGenre
                          ? 'border-[#d6bb82] bg-[#c7aa72] font-bold text-slate-950'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedGenre(category.id)
                        setVisibleRankings(25)
                        setMessage('')
                      }}
                    >
                      {t(category.label, category.labelEn)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {catalogMode === 'rankings' && (
              <>
                {rankingStatus === 'loading' && (
                  <p role="status" className="text-xs text-slate-300">
                    {t(
                      `${rankingCountry} のランキングを取得中…`,
                      `Loading ${rankingCountry} charts…`
                    )}
                  </p>
                )}
                {rankingStatus === 'fallback' && (
                  <p role="status" className="text-xs text-amber-200">
                    {t(
                      '選択地域のランキングに接続できません。地域条件に合う保存済み候補を表示しています。',
                      'Regional charts are unavailable. Showing saved picks that match this region.'
                    )}
                  </p>
                )}
                {rankingStatus === 'partial' && (
                  <p role="status" className="text-xs text-amber-200">
                    {t(
                      '無料・有料チャートの一部を取得できませんでした。取得できた順位と保存済み候補を表示しています。',
                      'Some free or paid charts were unavailable. Showing fetched ranks and saved picks.'
                    )}
                  </p>
                )}
                {platform === 'android' || platform === 'pc' ? (
                  <p role="status" className="text-xs text-slate-300">
                    {t(
                      'ランキング候補は選択地域のApp Storeチャートを基準にしています。Android / PC は地域設定済みの検索先を開きます。',
                      'Ranked picks are based on the selected region’s App Store chart; Android / PC opens localized search links.'
                    )}
                  </p>
                ) : null}
                {priceFilter !== 'all' && !rankingHasPriceData && (
                  <p className="text-xs text-amber-200">
                    {t(
                      'このランキング候補には確認済みの価格情報がありません。「すべて」を選ぶと候補を表示できます。',
                      'These ranking picks have no verified price data. Select All to view the available picks.'
                    )}
                  </p>
                )}
                <CatalogList
                  {...catalogListProps}
                  name={t(
                    `🏆 ランキング TOP${rankingLimit}`,
                    `🏆 Rankings TOP${rankingLimit}`
                  )}
                  apps={rankingResults.slice(0, visibleRankings)}
                  emptyMessage={
                    rankingSearchFallback.length
                      ? undefined
                      : t(
                          '条件に一致するランキング候補がありません。',
                          'No ranked apps match these filters.'
                        )
                  }
                />
                {rankingSearchFallback.length > 0 && (
                  <CatalogList
                    {...catalogListProps}
                    name={t(
                      '🌐 地域別ストア検索（ランキング未取得）',
                      '🌐 Regional store search (charts unavailable)'
                    )}
                    apps={rankingSearchFallback}
                  />
                )}
                {rankingResults.length > visibleRankings && (
                  <button
                    type="button"
                    className={`${button} w-full`}
                    onClick={() =>
                      setVisibleRankings((count) =>
                        Math.min(count + 25, rankingLimit)
                      )
                    }
                  >
                    {t('さらに25件表示', 'Show 25 more')}
                  </button>
                )}
              </>
            )}

            {catalogMode === 'sales' && (
              <>
                <p className="text-xs text-slate-300">
                  {t(
                    '信頼できる公式・定番セール情報源を開きます。',
                    'Open established and official sale-information sources.'
                  )}
                </p>
                <CatalogList
                  {...catalogListProps}
                  name={t(
                    `🏷️ セール情報（${salesResults.length}件）`,
                    `🏷️ Sale sources (${salesResults.length})`
                  )}
                  apps={salesResults}
                  emptyMessage={t(
                    '条件に一致するセール情報源がありません。',
                    'No sale sources match these filters.'
                  )}
                />
              </>
            )}

            {catalogMode === 'search' && (
              <>
                {!queryKey &&
                  !platform &&
                  region === 'global' &&
                  (
                  <CatalogList
                    {...catalogListProps}
                    name={t(
                      '🔥 よく使う・注目アプリ TOP30',
                      '🔥 Top 30: Frequently used & trending'
                    )}
                    apps={featuredApps
                      .filter(matchesAvailability)
                      .filter(
                        (app) =>
                          priceFilter === 'all' ||
                          app.priceType === priceFilter
                      )}
                    featured
                  />
                  )}
                {canAddName && (
                  <div className="space-y-1">
                    <details>
                      <summary className="min-h-[42px] cursor-pointer py-2">
                        {t('アイコンを選ぶ', 'Choose app icon')}
                      </summary>
                      <LauncherIconPicker
                        label={t('アプリアイコン', 'App icon')}
                        options={appIcons}
                        selected={shortcutIcon}
                        onSelect={setShortcutIcon}
                        automaticLabel={t('自動', 'Auto')}
                      />
                    </details>
                    <button
                      type="button"
                      className={button}
                      disabled={!active}
                      onClick={addSearchShortcut}
                    >
                      {t(
                        `「${searchText}」をそのまま追加`,
                        `Add “${searchText}” as entered`
                      )}
                    </button>
                    <p className="text-xs text-slate-300">
                      {t(
                        'Google検索へのショートカットとして追加します。',
                        'Adds a shortcut to Google Search.'
                      )}
                    </p>
                  </div>
                )}
                {!searchText &&
                  data.registered.length > 0 &&
                  (
                  <CatalogList
                    {...catalogListProps}
                    name={t('マイ登録済み', 'My apps')}
                    apps={data.registered.slice(0, 8)}
                  />
                  )}
                <CatalogList
                  {...catalogListProps}
                  name={queryKey
                    ? t(
                        `検索結果（${results.length}件）`,
                        `Search results (${results.length})`
                      )
                    : t('カタログ（上位40件）', 'Catalog (first 40)')}
                  apps={results.slice(0, 40)}
                />
                {searching && (
                  <p role="status" className="text-sm text-slate-300">
                    {t('App Storeを検索中…', 'Searching the App Store…')}
                  </p>
                )}
                {!hasCatalog && (
                  <p role="status" className="text-sm text-slate-300">
                    {catalogFailed
                      ? t(
                          'ローカルカタログを読み込めませんでした。',
                          'The local catalog could not be loaded.'
                        )
                      : t(
                          'ローカルカタログを読み込み中…',
                          'Loading the local catalog…'
                        )}
                  </p>
                )}
                <details className="space-y-2">
                  <summary className="cursor-pointer py-2">
                    {t('カタログファイル', 'Catalog files')}
                  </summary>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      className={button}
                      onClick={exportCatalog}
                    >
                      {t('JSONエクスポート', 'Export JSON')}
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={() => importFile.current?.click()}
                    >
                      {t('JSONファイルをインポート', 'Import JSON file')}
                    </button>
                    <input
                      ref={importFile}
                      type="file"
                      accept=".json,application/json"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void importCatalog(file)
                        event.target.value = ''
                      }}
                    />
                  </div>
                </details>
              </>
            )}
          </div>
        )}
        {view === 'actions' && (selected || actionApp) && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={button}
              disabled={position <= 0}
              onClick={() => reorder(-1)}
            >
              {t('⬅ 左へ移動', '⬅ Move left')}
            </button>
            <button
              type="button"
              className={button}
              disabled={position < 0 || position >= total - 1}
              onClick={() => reorder(1)}
            >
              {t('➡ 右へ移動', '➡ Move right')}
            </button>
            <button
              type="button"
              className={button}
              disabled={position < launcherColumns}
              onClick={() => reorder(-launcherColumns)}
            >
              {t('⬆ 上へ移動', '⬆ Move up')}
            </button>
            <button
              type="button"
              className={button}
              disabled={position < 0 || position + launcherColumns >= total}
              onClick={() => reorder(launcherColumns)}
            >
              {t('⬇ 下へ移動', '⬇ Move down')}
            </button>
            <button
              type="button"
              className={button}
              onClick={() => open('move')}
            >
              {t('📁 別フォルダへ移動', '📁 Move to another folder')}
            </button>
            {(selected || selectedPreset) && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  const key = selected
                    ? `folder:${selected.id}`
                    : selectedPreset
                      ? `preset:${selectedPreset}`
                      : ''
                  const label =
                    selected?.name ?? selectedPresetLabel ?? selectedPreset ?? ''
                  open(null)
                  onEditFolderTheme(key, label)
                }}
              >
                {t('🎨 フォルダの色変更', '🎨 Change folder colors')}
              </button>
            )}
            {actionApp && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  open(null)
                  launch(actionApp)
                }}
              >
                {t('開く', 'Open')}
              </button>
            )}
            {actionApp && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  setAppIcon(actionApp.iconOverride)
                  open('edit-icon')
                }}
              >
                {t('🎨 アイコンを編集', '🎨 Edit icon')}
              </button>
            )}
            <button type="button" className={button} onClick={remove}>
              {t('🗑️ 削除', '🗑️ Delete')}
            </button>
          </div>
        )}
        {view === 'move' && (
          <div className="mt-3 space-y-2">
            {message && <p role="alert">{message}</p>}
            <h3 className="font-bold">
              {t('既存の移動先フォルダ', 'Existing folders')}
            </h3>
            {!destinations.length && !actionApp && (
              <p className="text-sm text-slate-300">
                {t('選べる既存フォルダがありません。', 'No eligible folders.')}
              </p>
            )}
            <div className="flex flex-wrap gap-1">
              {!actionApp && selected && selected.parent !== null && (
                <button
                  type="button"
                  className={button}
                  onClick={() => moveTo(null)}
                >
                  {t('最上位', 'Top level')}
                </button>
              )}
              {actionApp &&
                (Object.keys(launcherLabels) as (keyof typeof launcherLabels)[])
                  .filter((key) => key !== selectedPreset)
                  .map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={button}
                      onClick={() => moveToPreset(key)}
                    >
                      {launcherLabels[key][language === 'en' ? 1 : 0]}
                    </button>
                  ))}
              {destinations.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  className={button}
                  onClick={() => moveTo(folder.id)}
                >
                  {folder.icon} {folderPath(folder)}
                </button>
              ))}
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
