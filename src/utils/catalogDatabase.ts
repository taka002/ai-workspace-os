import type { TrendingApp } from '@/pages/api/trending-apps'
import { catalogUrlKey } from './catalogAvailability'

export const catalogCapacity = 50_000
const database = 'ai-shain-app-catalog'
let opening: Promise<IDBDatabase> | undefined

function openDatabase() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('apps', { keyPath: 'id' })
      request.result.createObjectStore('metadata')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    opening = undefined
    throw error
  })
  return opening
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function completed(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
  })
}

type DiscoveryMetadata = {
  updatedAt: number
  added: number
  featuredIds: string[]
  unavailable: string[]
}
type CachedApp = TrendingApp & { seenAt: number }

export const emptyDiscovery = {
  updatedAt: 0,
  added: 0,
  featuredIds: [] as string[],
  unavailable: [] as string[],
  apps: [] as TrendingApp[],
}

export async function readDiscovery() {
  const db = await openDatabase()
  const tx = db.transaction(['apps', 'metadata'])
  const [apps, metadata] = await Promise.all([
    requestResult<CachedApp[]>(tx.objectStore('apps').getAll()),
    requestResult<DiscoveryMetadata | undefined>(
      tx.objectStore('metadata').get('discovery')
    ),
  ])
  return { ...emptyDiscovery, ...metadata, apps }
}

export async function saveDiscovery(
  incoming: TrendingApp[],
  checkedAppleIds: string[],
  knownIds: Set<string>,
  updatedAt: number
) {
  const db = await openDatabase()
  const tx = db.transaction(['apps', 'metadata'], 'readwrite')
  const done = completed(tx)
  const store = tx.objectStore('apps')
  const metadata = tx.objectStore('metadata')
  const request = store.getAll()
  const previous = metadata.get('discovery')
  previous.onsuccess = () => {
    const saved = previous.result as DiscoveryMetadata | undefined
    if (saved && saved.updatedAt >= updatedAt) return
    let added = 0
    const current = new Map(
      (request.result as CachedApp[]).map((app) => [app.id, app])
    )
    const byUrl = new Map(
      [...current.values()].map((app) => [catalogUrlKey(app.url), app.id])
    )
    const existingIds = new Set(current.keys())
    const confirmedIds = new Set(
      incoming.filter((app) => app.iosUrl).map((app) => app.id)
    )
    const unavailable = new Set(saved?.unavailable)
    for (const storeId of checkedAppleIds) {
      const id = `apple:${storeId}`
      if (!confirmedIds.has(id)) {
        unavailable.add(id)
        current.delete(id)
        store.delete(id)
      } else {
        unavailable.delete(id)
      }
    }
    for (const app of incoming) {
      const urlKey = catalogUrlKey(app.url)
      const existingId = byUrl.get(urlKey)
      if (
        !existingIds.has(app.id) &&
        !existingId &&
        !knownIds.has(app.id) &&
        !knownIds.has(urlKey)
      )
        added++
      if (existingId && existingId !== app.id) {
        current.delete(existingId)
        store.delete(existingId)
      }
      byUrl.set(urlKey, app.id)
      const entry = { ...app, seenAt: updatedAt }
      current.set(app.id, entry)
      store.put(entry)
    }
    const excess = current.size - catalogCapacity
    if (excess > 0) {
      const oldest = [...current.values()].sort((a, b) => a.seenAt - b.seenAt)
      for (const app of oldest.slice(0, excess)) store.delete(app.id)
    }
    metadata.put(
      {
        updatedAt,
        added,
        unavailable: [...unavailable],
        featuredIds: incoming.slice(0, 100).map((app) => app.id),
      },
      'discovery'
    )
  }
  await done
  return readDiscovery()
}

export async function readCatalogMetadata<T>(
  key: string
): Promise<T | undefined> {
  const db = await openDatabase()
  return requestResult(
    db.transaction('metadata').objectStore('metadata').get(key)
  )
}

export async function writeCatalogMetadata(key: string, value: unknown) {
  const db = await openDatabase()
  const tx = db.transaction('metadata', 'readwrite')
  const done = completed(tx)
  tx.objectStore('metadata').put(value, key)
  await done
}
