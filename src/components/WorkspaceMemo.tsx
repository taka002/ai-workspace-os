'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { PanelLanguage } from './rightPanelLocale'

const STORAGE_KEY = 'ai_workspace_memos_v1'
const DEFAULT_FOLDERS = [
  { id: 'work', name: '仕事' },
  { id: 'life', name: '暮らし' },
  { id: 'ideas', name: 'アイデア' },
]

interface MemoFolder {
  id: string
  name: string
}

interface Memo {
  id: string
  title: string
  body: string
  folderId: string
  updatedAt: number
}

interface MemoData {
  folders: MemoFolder[]
  memos: Memo[]
}

function createId() {
  return globalThis.crypto?.randomUUID?.() ??
    `memo-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function parseMemoData(value: unknown): MemoData {
  if (!value || typeof value !== 'object') {
    return { folders: DEFAULT_FOLDERS, memos: [] }
  }
  const saved = value as Partial<MemoData>
  const folders = Array.isArray(saved.folders)
    ? saved.folders.filter(
        (folder): folder is MemoFolder =>
          !!folder &&
          typeof folder.id === 'string' &&
          typeof folder.name === 'string' &&
          !!folder.name.trim()
      )
    : []
  const mergedFolders = [...DEFAULT_FOLDERS]
  for (const folder of folders) {
    if (!mergedFolders.some((item) => item.id === folder.id))
      mergedFolders.push({ id: folder.id, name: folder.name.trim() })
  }
  const folderIds = new Set(mergedFolders.map((folder) => folder.id))
  const memos = Array.isArray(saved.memos)
    ? saved.memos.filter(
        (memo): memo is Memo =>
          !!memo &&
          typeof memo.id === 'string' &&
          typeof memo.title === 'string' &&
          typeof memo.body === 'string' &&
          typeof memo.folderId === 'string' &&
          folderIds.has(memo.folderId) &&
          typeof memo.updatedAt === 'number'
      )
    : []
  return { folders: mergedFolders, memos }
}

export default function WorkspaceMemo({
  language,
  onClose,
}: {
  language: PanelLanguage
  onClose: () => void
}) {
  const t = (jp: string, en: string) => (language === 'en' ? en : jp)
  const [data, setData] = useState<MemoData>(() => {
    if (typeof window === 'undefined')
      return { folders: DEFAULT_FOLDERS, memos: [] }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      return saved
        ? parseMemoData(JSON.parse(saved))
        : { folders: DEFAULT_FOLDERS, memos: [] }
    } catch {
      return { folders: DEFAULT_FOLDERS, memos: [] }
    }
  })
  const [activeFolder, setActiveFolder] = useState('all')
  const [activeMemoId, setActiveMemoId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [newFolderName, setNewFolderName] = useState('')
  const [error, setError] = useState<string | null>(null)

  function commitData(next: MemoData) {
    setData(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setError(null)
    } catch {
      setError(t('メモを保存できませんでした。', 'Could not save notes.'))
    }
  }

  const activeMemo = data.memos.find((memo) => memo.id === activeMemoId)
  const filteredMemos = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return [...data.memos]
      .filter(
        (memo) =>
          (activeFolder === 'all' || memo.folderId === activeFolder) &&
          (!term ||
            `${memo.title}\n${memo.body}`.toLocaleLowerCase().includes(term))
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [activeFolder, data.memos, search])

  function addMemo() {
    const memo: Memo = {
      id: createId(),
      title: '',
      body: '',
      folderId:
        activeFolder === 'all'
          ? (data.folders[0]?.id ?? 'work')
          : activeFolder,
      updatedAt: Date.now(),
    }
    commitData({ ...data, memos: [memo, ...data.memos] })
    setActiveMemoId(memo.id)
  }

  function updateMemo(patch: Partial<Pick<Memo, 'title' | 'body' | 'folderId'>>) {
    if (!activeMemo) return
    commitData({
      ...data,
      memos: data.memos.map((memo) =>
        memo.id === activeMemo.id
          ? { ...memo, ...patch, updatedAt: Date.now() }
          : memo
      ),
    })
  }

  function addFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newFolderName.trim()
    if (!name) return
    const folder = { id: createId(), name }
    commitData({ ...data, folders: [...data.folders, folder] })
    setNewFolderName('')
    setActiveFolder(folder.id)
  }

  function deleteMemo() {
    if (!activeMemo) return
    commitData({
      ...data,
      memos: data.memos.filter((memo) => memo.id !== activeMemo.id),
    })
    setActiveMemoId(null)
  }

  function openCompose(service: 'gmail' | 'outlook' | 'calendar') {
    if (!activeMemo) return
    const subject = activeMemo.title.trim() || t('メモ', 'Note')
    const query =
      service === 'gmail'
        ? new URLSearchParams({ su: subject, body: activeMemo.body })
        : service === 'outlook'
          ? new URLSearchParams({
              subject,
              body: activeMemo.body,
            })
          : new URLSearchParams({
              text: subject,
              details: activeMemo.body,
            })
    const url =
      service === 'gmail'
        ? `https://mail.google.com/mail/?view=cm&fs=1&${query}`
        : service === 'outlook'
          ? `https://outlook.live.com/mail/0/deeplink/compose?${query}`
          : `https://calendar.google.com/calendar/render?action=TEMPLATE&${query}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  async function copyMemo() {
    if (!activeMemo) return
    const contents = `${activeMemo.title}\n\n${activeMemo.body}`.trim()
    try {
      await navigator.clipboard.writeText(contents)
      setError(t('コピーしました。', 'Copied.'))
    } catch {
      const area = document.createElement('textarea')
      area.value = contents
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const copied = document.execCommand('copy')
      document.body.removeChild(area)
      setError(
        copied
          ? t('コピーしました。', 'Copied.')
          : t('コピーできませんでした。', 'Could not copy the note.')
      )
    }
  }

  const button =
    'min-h-10 rounded-xl border border-[#c7aa72]/55 bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 transition hover:border-[#e4ce9f] hover:bg-slate-700'

  return (
    <div
      className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-slate-950/65 px-2 py-4 backdrop-blur-sm sm:px-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-memo-title"
        className="my-2 flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#d6bb82]/70 bg-slate-950/95 text-slate-100 shadow-2xl shadow-black/50 backdrop-blur-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#c7aa72]/35 px-4 py-3">
          <h2 id="workspace-memo-title" className="font-bold">
            📝 {t('メモ', 'Notes')}
          </h2>
          <button type="button" className={button} onClick={onClose}>
            {t('閉じる', 'Close')}
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[260px_minmax(0,1fr)] md:overflow-hidden">
          <aside className="space-y-3 border-b border-[#c7aa72]/25 p-3 md:overflow-y-auto md:border-b-0 md:border-r">
            <label className="block space-y-1 text-sm">
              <span>{t('メモを検索', 'Search notes')}</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder={t('タイトル・本文', 'Title or body')}
                className="min-h-10 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100 placeholder:text-slate-400"
              />
            </label>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={activeFolder === 'all'}
                className={`${button} ${activeFolder === 'all' ? 'ring-2 ring-[#d6bb82]' : ''}`}
                onClick={() => setActiveFolder('all')}
              >
                {t('すべて', 'All')}
              </button>
              {data.folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  aria-pressed={activeFolder === folder.id}
                  className={`${button} ${activeFolder === folder.id ? 'ring-2 ring-[#d6bb82]' : ''}`}
                  onClick={() => setActiveFolder(folder.id)}
                >
                  {folder.name}
                </button>
              ))}
            </div>

            <form onSubmit={addFolder} className="flex gap-1">
              <input
                value={newFolderName}
                onChange={(event) =>
                  setNewFolderName(event.currentTarget.value)
                }
                aria-label={t('新しいフォルダ名', 'New folder name')}
                placeholder={t('新しいフォルダ', 'New folder')}
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-2 text-sm text-slate-100 placeholder:text-slate-400"
              />
              <button type="submit" className={button}>
                ＋
              </button>
            </form>

            <button type="button" className={`${button} w-full`} onClick={addMemo}>
              ＋ {t('新しいメモ', 'New note')}
            </button>

            <div className="space-y-1">
              {filteredMemos.map((memo) => (
                <button
                  key={memo.id}
                  type="button"
                  aria-pressed={activeMemoId === memo.id}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                    activeMemoId === memo.id
                      ? 'border-[#d6bb82] bg-slate-800'
                      : 'border-white/10 bg-slate-900/70 hover:border-[#c7aa72]/60'
                  }`}
                  onClick={() => setActiveMemoId(memo.id)}
                >
                  <span className="block truncate text-sm font-semibold">
                    {memo.title || t('無題のメモ', 'Untitled note')}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {memo.body || t('本文なし', 'No content')}
                  </span>
                </button>
              ))}
              {filteredMemos.length === 0 && (
                <p className="px-2 py-3 text-sm text-slate-400">
                  {t('メモがありません。', 'No notes found.')}
                </p>
              )}
            </div>
          </aside>

          <main className="min-h-[40vh] space-y-3 p-3 md:min-h-0 md:overflow-y-auto md:p-4">
            {activeMemo ? (
              <>
                <label className="block space-y-1 text-sm font-semibold">
                  {t('タイトル', 'Title')}
                  <input
                    value={activeMemo.title}
                    onChange={(event) =>
                      updateMemo({ title: event.currentTarget.value })
                    }
                    placeholder={t('メモのタイトル', 'Note title')}
                    className="min-h-11 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 text-base text-white placeholder:text-slate-400"
                  />
                </label>
                <label className="block space-y-1 text-sm font-semibold">
                  {t('フォルダ', 'Folder')}
                  <select
                    value={activeMemo.folderId}
                    onChange={(event) =>
                      updateMemo({ folderId: event.currentTarget.value })
                    }
                    className="min-h-10 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100"
                  >
                    {data.folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-semibold">
                  {t('本文', 'Body')}
                  <textarea
                    value={activeMemo.body}
                    onChange={(event) =>
                      updateMemo({ body: event.currentTarget.value })
                    }
                    placeholder={t('ここにメモを入力…', 'Write your note…')}
                    className="min-h-56 w-full resize-y rounded-lg border border-slate-600 bg-slate-900 p-3 text-sm leading-relaxed text-white placeholder:text-slate-400"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    onClick={() => openCompose('gmail')}
                  >
                    📧 {t('Gmailで送る', 'Send with Gmail')}
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => openCompose('outlook')}
                  >
                    📨 {t('Outlookで送る', 'Send with Outlook')}
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => openCompose('calendar')}
                  >
                    📅 {t('Googleカレンダー', 'Google Calendar')}
                  </button>
                  <button type="button" className={button} onClick={() => void copyMemo()}>
                    📋 {t('コピー', 'Copy')}
                  </button>
                  <button
                    type="button"
                    className="min-h-10 rounded-xl border border-red-400/50 bg-red-950/60 px-3 py-2 text-sm font-semibold text-red-100 hover:bg-red-900"
                    onClick={deleteMemo}
                  >
                    🗑️ {t('削除', 'Delete')}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center text-slate-300">
                <p>{t('メモを選ぶか、新しく作成してください。', 'Select a note or create a new one.')}</p>
                <button type="button" className={button} onClick={addMemo}>
                  ＋ {t('新しいメモ', 'New note')}
                </button>
              </div>
            )}
            {error && (
              <p role="status" className="text-sm text-[#f2dfb6]">
                {error}
              </p>
            )}
          </main>
        </div>
      </section>
    </div>
  )
}
