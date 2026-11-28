export const FOLDER_THEME_PRESETS = [
  {
    id: 'white',
    label: 'ホワイト',
    labelEn: 'White',
    background: '#ffffff',
    foreground: '#172033',
  },
  {
    id: 'midnight',
    label: 'ミッドナイトネイビー',
    labelEn: 'Midnight navy',
    background: '#101827',
    foreground: '#ffffff',
  },
  {
    id: 'blue',
    label: 'ホーリーホックブルー',
    labelEn: 'Hollyhock blue',
    background: '#1769e0',
    foreground: '#ffffff',
  },
  {
    id: 'green',
    label: 'ダークグリーン',
    labelEn: 'Dark green',
    background: '#14532d',
    foreground: '#ffffff',
  },
  {
    id: 'cafe',
    label: 'カフェベージュ',
    labelEn: 'Cafe beige',
    background: '#e8d8c3',
    foreground: '#1e293b',
  },
  {
    id: 'glass',
    label: 'すりガラス',
    labelEn: 'Frosted glass',
    background: 'rgba(15, 23, 42, 0.78)',
    foreground: '#ffffff',
  },
] as const

export type FolderThemeId = (typeof FOLDER_THEME_PRESETS)[number]['id']

export interface FolderColors {
  background: string
  foreground: string
}

export interface FolderThemeSettings {
  theme: FolderThemeId
  overrides: Record<string, FolderColors>
}

export const DEFAULT_FOLDER_THEME_SETTINGS: FolderThemeSettings = {
  theme: 'white',
  overrides: {
    'preset:popular': { background: '#fef3c7', foreground: '#172033' },
  },
}

export function contrastFolderText(background: string) {
  const match = /^#([\da-f]{6})$/i.exec(background)
  if (!match) return '#ffffff'
  const channels = match[1].match(/.{2}/g)?.map((channel) => {
    const value = Number.parseInt(channel, 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  if (!channels || channels.length !== 3) return '#ffffff'
  const luminance =
    channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  return luminance > 0.179 ? '#172033' : '#ffffff'
}

export function folderColorsFor(
  settings: FolderThemeSettings,
  key: string
): FolderColors {
  const override = settings.overrides[key]
  if (override) return override
  const preset = FOLDER_THEME_PRESETS.find(
    (candidate) => candidate.id === settings.theme
  )
  const fallback = FOLDER_THEME_PRESETS[0]
  return {
    background: preset?.background ?? fallback.background,
    foreground: preset?.foreground ?? fallback.foreground,
  }
}

export function parseFolderThemeSettings(
  value: unknown
): FolderThemeSettings | null {
  if (!value || typeof value !== 'object') return null
  const saved = value as Partial<FolderThemeSettings>
  const theme = FOLDER_THEME_PRESETS.find(
    (preset) => preset.id === saved.theme
  )?.id
  if (!theme) return null
  const overrides: Record<string, FolderColors> = {}
  if (
    saved.overrides &&
    typeof saved.overrides === 'object' &&
    !Array.isArray(saved.overrides)
  ) {
    for (const [key, colors] of Object.entries(saved.overrides)) {
      if (
        colors &&
        typeof colors.background === 'string' &&
        /^#[\da-f]{6}$/i.test(colors.background) &&
        typeof colors.foreground === 'string' &&
        /^#[\da-f]{6}$/i.test(colors.foreground)
      ) {
        overrides[key] = {
          background: colors.background,
          foreground: colors.foreground,
        }
      }
    }
  }
  return { theme, overrides }
}
