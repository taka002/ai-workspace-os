import type { ReactNode } from 'react'

export const appIcons = [
  '💬',
  '✉️',
  '📧',
  '☎️',
  '📞',
  '📱',
  '👥',
  '📇',
  '🌐',
  '🔔',
  '🤖',
  '💻',
  '🖥️',
  '⌨️',
  '🖱️',
  '📝',
  '📋',
  '✅',
  '📌',
  '☁️',
  '🎬',
  '📺',
  '▶️',
  '🎵',
  '🎧',
  '📻',
  '🎙️',
  '📷',
  '🎥',
  '🖼️',
  '🛒',
  '🛍️',
  '👛',
  '💳',
  '💰',
  '🧾',
  '📦',
  '🚚',
  '🎁',
  '🏷️',
  '🚃',
  '🚗',
  '🚲',
  '✈️',
  '🚢',
  '🗺️',
  '📍',
  '🧭',
  '🧳',
  '⛽',
  '🏠',
  '🍳',
  '🍽️',
  '🧹',
  '🧺',
  '🌤️',
  '☔',
  '🕒',
  '📅',
  '⏰',
  '🏃',
  '💪',
  '⚽',
  '🏥',
  '💊',
  '🩺',
  '📚',
  '📖',
  '🎮',
  '🧩',
  '⭐',
  '❤️',
  '🔥',
  '🌱',
  '🐾',
  '🎨',
  '💡',
  '🧮',
  '🔐',
  '⚙️',
  '🔎',
  '🔗',
  '🗂️',
  '📁',
  '📂',
  '📰',
  '✏️',
  '🔧',
  '🌍',
  '🏦',
] as const

export const folderIcons = [
  '📁',
  '📂',
  '🗂️',
  '🗃️',
  '💼',
  '🏠',
  '🍳',
  '🛒',
  '🚃',
  '✈️',
  '🎵',
  '🎬',
  '📰',
  '📚',
  '💡',
  '⭐',
  '❤️',
  '🔥',
  '🌱',
  '🐾',
  '✉️',
  '💬',
  '☎️',
  '👥',
  '🤖',
  '💻',
  '📝',
  '✅',
  '📷',
  '🎨',
  '📻',
  '🎧',
  '📦',
  '💳',
  '👛',
  '🚗',
  '🚲',
  '🗺️',
  '🧳',
  '⛺',
  '🌤️',
  '📅',
  '🕒',
  '🧹',
  '🍽️',
  '🏃',
  '⚽',
  '🏥',
  '🎮',
  '🧩',
  '🎁',
  '🔐',
  '⚙️',
  '🌍',
  '🏦',
  '💎',
  '☕',
  '🌸',
  '🏖️',
  '🏫',
] as const

type BadgeApp = {
  name: string
  url: string
  icon: string
  iconOverride?: string
}
const palettes = [
  'bg-rose-100 text-rose-800',
  'bg-amber-100 text-amber-900',
  'bg-emerald-100 text-emerald-900',
  'bg-sky-100 text-sky-900',
  'bg-indigo-100 text-indigo-800',
  'bg-violet-100 text-violet-800',
  'bg-teal-100 text-teal-900',
] as const
const brands: Record<string, [string, (typeof palettes)[number]]> = {
  'line.me': ['LINE', palettes[2]],
  'mail.google.com': ['M', palettes[0]],
  'gmail.com': ['M', palettes[0]],
  'youtube.com': ['▶', palettes[0]],
  'music.youtube.com': ['♫', palettes[0]],
  'open.spotify.com': ['♫', palettes[2]],
  'spotify.com': ['♫', palettes[2]],
  'chatgpt.com': ['◎', palettes[6]],
  'gemini.google.com': ['✦', palettes[4]],
  'claude.ai': ['✴', palettes[1]],
  'instagram.com': ['📷', palettes[5]],
  'x.com': ['𝕏', palettes[4]],
  'maps.google.com': ['📍', palettes[3]],
  'drive.google.com': ['▵', palettes[2]],
  'github.com': ['GH', palettes[5]],
  'tiktok.com': ['♪', palettes[4]],
  'discord.com': ['🎮', palettes[4]],
  'netflix.com': ['N', palettes[0]],
}
const genericIcons = new Set([
  '📱',
  '🔗',
  '💬',
  '🎬',
  '🎵',
  '📰',
  '🚆',
  '🛍️',
  '💳',
  '🍴',
  '💼',
  '📚',
  '🏃',
  '🎮',
  '🧰',
])

export function LauncherAppBadge({
  app,
  label = app.name,
}: {
  app: BadgeApp
  label?: string
}) {
  const url = new URL(app.url)
  const host = url.hostname.replace(/^www\./, '')
  const brand = brands[host]
  const initials = label
    .normalize('NFKC')
    .match(/[\p{L}\p{N}]/u)?.[0]
    ?.toUpperCase()
  const fallback = genericIcons.has(app.icon)
    ? (initials ?? app.icon)
    : app.icon
  const icon = app.iconOverride ?? brand?.[0] ?? fallback
  const seed = Array.from(host + url.pathname).reduce(
    (sum, character) => sum + (character.codePointAt(0) ?? 0),
    0
  )
  const color = brand?.[1] ?? palettes[seed % palettes.length]
  return (
    <span
      aria-hidden="true"
      className={`flex size-9 shrink-0 items-center justify-center rounded-full font-bold ${icon.length > 2 && /^[A-Z]+$/.test(icon) ? 'text-[10px]' : 'text-base'} ${color}`}
    >
      {icon}
    </span>
  )
}

export function LauncherIconPicker({
  label,
  options,
  selected,
  onSelect,
  automaticLabel,
}: {
  label: ReactNode
  options: readonly string[]
  selected?: string
  onSelect: (icon?: string) => void
  automaticLabel?: string
}) {
  const cell =
    'min-h-[42px] rounded-md border border-slate-600 bg-slate-800 px-1 py-1 text-lg text-slate-100 hover:border-[#d6bb82] hover:bg-slate-700'
  return (
    <fieldset className="space-y-1">
      <legend className="font-medium">{label}</legend>
      <div className="grid max-h-48 grid-cols-6 gap-1 overflow-y-auto p-1 sm:grid-cols-9">
        {automaticLabel && (
          <button
            type="button"
            aria-pressed={!selected}
            className={`${cell} text-xs ${!selected ? 'ring-2 ring-[#d6bb82]' : ''}`}
            onClick={() => onSelect(undefined)}
          >
            {automaticLabel}
          </button>
        )}
        {options.map((icon) => (
          <button
            key={icon}
            type="button"
            aria-pressed={selected === icon}
            className={`${cell} ${selected === icon ? 'ring-2 ring-[#d6bb82]' : ''}`}
            onClick={() => onSelect(icon)}
          >
            {icon}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
