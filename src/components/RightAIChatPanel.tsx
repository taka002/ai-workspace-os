'use client';

import RightPanelAppCatalog, { HoldButton } from './RightPanelAppCatalog';
import type { PanelLanguage } from './rightPanelLocale';
import type { CatalogApp } from './RightPanelAppCatalog';
import React, { useState, useEffect, useRef } from 'react';
import type { AIProvider } from '@/pages/api/sync-ai';
import { detectLauncherOS } from '@/utils/launcherPlatform';
import type { LauncherOS } from '@/utils/launcherPlatform';
import {
  DEFAULT_FOLDER_THEME_SETTINGS,
  FOLDER_THEME_PRESETS,
  contrastFolderText,
  folderColorsFor,
  parseFolderThemeSettings,
} from '@/utils/folderThemes';
import type {
  FolderColors,
  FolderThemeSettings,
} from '@/utils/folderThemes';
import { LauncherAppBadge } from './RightPanelIcons';
import WorkspaceMemo from './WorkspaceMemo';

const loadPopularApps = () => import('@/data/popularApps').then((module) => module.popularApps);

export type ExtendedAIProvider = AIProvider | 'copilot';

export interface SyncMessage {
  role: 'user' | 'assistant';
  text: string;
  photo?: string | null;
  generatedImage?: string | null;
  provider?: ExtendedAIProvider;
  model?: string;
}

interface AISettings {
  chatgptKey: string;
  chatgptModel: string;
  chatgptCustomModel: string;
  geminiKey: string;
  geminiModel: string;
  perplexityKey: string;
  perplexityModel: string;
  claudeKey: string;
  claudeModel: string;
  copilotKey: string;
  copilotModel: string;
}

const DEFAULT_SETTINGS: AISettings = {
  chatgptKey: '',
  chatgptModel: 'gpt-4o',
  chatgptCustomModel: '',
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  perplexityKey: '',
  perplexityModel: 'sonar-pro',
  claudeKey: '',
  claudeModel: 'claude-sonnet-4-5',
  copilotKey: '',
  copilotModel: 'gpt-4o',
};

const STORAGE_KEY = 'ai_shain_right_panel_settings_v1';
const LANGUAGE_KEY = 'ai_shain_right_panel_language_v1';
const BACKGROUND_STORAGE_KEY = 'ai_workspace_background_v1';
const FOLDER_THEME_STORAGE_KEY = 'ai_workspace_folder_themes_v1';

type BackgroundPresetId = 'white' | 'latte' | 'midnight' | 'mint' | 'custom';
type FolderAreaMode = 'transparent' | 'dark' | 'light' | 'custom';

interface WorkspaceBackground {
  preset: BackgroundPresetId;
  color: string;
  image: string | null;
  brightness: number;
  overlay: number;
  folderAreaMode: FolderAreaMode;
  folderAreaColor: string;
}

const BACKGROUND_PRESETS = [
  {
    id: 'white',
    label: 'クリーンホワイト',
    labelEn: 'Clean white',
    color: '#f8fafc',
    gradient: 'linear-gradient(135deg, #ffffff 0%, #e2e8f0 100%)',
  },
  {
    id: 'latte',
    label: 'カフェラテベージュ',
    labelEn: 'Cafe latte beige',
    color: '#e8d8c3',
    gradient: 'linear-gradient(135deg, #f8efe3 0%, #d2b99b 100%)',
  },
  {
    id: 'midnight',
    label: 'ミッドナイトダーク',
    labelEn: 'Midnight dark',
    color: '#101827',
    gradient: 'linear-gradient(135deg, #0b1020 0%, #17243b 55%, #26354e 100%)',
  },
  {
    id: 'mint',
    label: 'ミントグリーン',
    labelEn: 'Mint green',
    color: '#d9f4e9',
    gradient: 'linear-gradient(135deg, #f0fdf7 0%, #b6ead5 100%)',
  },
] as const;

const DEFAULT_BACKGROUND: WorkspaceBackground = {
  preset: 'white',
  color: '#f8fafc',
  image: null,
  brightness: 1,
  overlay: 0.28,
  folderAreaMode: 'transparent',
  folderAreaColor: '#ffffff',
};

const FOLDER_AREA_OPTIONS: {
  id: FolderAreaMode;
  label: string;
  labelEn: string;
  background?: string;
}[] = [
  {
    id: 'transparent',
    label: '全体と一体化（透明）',
    labelEn: 'Unified (transparent)',
  },
  {
    id: 'dark',
    label: '半透明ダーク',
    labelEn: 'Translucent dark',
    background: 'rgba(15, 23, 42, 0.82)',
  },
  {
    id: 'light',
    label: '半透明ホワイト',
    labelEn: 'Translucent white',
    background: 'rgba(255, 255, 255, 0.84)',
  },
  {
    id: 'custom',
    label: 'カスタム色',
    labelEn: 'Custom color',
  },
];

interface LauncherItem {
  name: string;
  url: string;
  icon: string;
  color: string;
}

function parseWorkspaceBackground(value: unknown): WorkspaceBackground | null {
  if (!value || typeof value !== 'object') return null;
  const saved = value as Partial<WorkspaceBackground>;
  const validPreset =
    saved.preset === 'custom' ||
    BACKGROUND_PRESETS.some((preset) => preset.id === saved.preset);
  const validImage =
    saved.image === null ||
    (typeof saved.image === 'string' &&
      /^data:image\/(?:jpeg|png|webp);base64,/i.test(saved.image));
  if (
    !validPreset ||
    typeof saved.color !== 'string' ||
    !/^#[\da-f]{6}$/i.test(saved.color) ||
    !validImage ||
    typeof saved.brightness !== 'number' ||
    typeof saved.overlay !== 'number'
  )
    return null;
  return {
    preset: saved.preset as BackgroundPresetId,
    color: saved.color,
    image: saved.image ?? null,
    brightness: Math.max(0.5, Math.min(1.5, saved.brightness)),
    overlay: Math.max(0, Math.min(0.65, saved.overlay)),
    folderAreaMode:
      saved.folderAreaMode === 'dark' ||
      saved.folderAreaMode === 'light' ||
      saved.folderAreaMode === 'custom'
        ? saved.folderAreaMode
        : 'transparent',
    folderAreaColor:
      typeof saved.folderAreaColor === 'string' &&
      /^#[\da-f]{6}$/i.test(saved.folderAreaColor)
        ? saved.folderAreaColor
        : '#ffffff',
  };
}

function optimizeBackgroundImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read-failed'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('invalid-image'));
        return;
      }
      const image = new Image();
      image.onerror = () => reject(new Error('invalid-image'));
      image.onload = () => {
        try {
          const scale = Math.min(
            1,
            1920 / Math.max(image.naturalWidth, image.naturalHeight)
          );
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) {
            reject(new Error('image-processing-failed'));
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/webp', 0.82));
        } catch (error) {
          reject(error);
        }
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

type LauncherKey =
  | 'none'
  | 'popular'
  | 'folder'
  | 'unfiled'
  | 'ai'
  | 'video'
  | 'news'
  | 'books'
  | 'radio'
  | 'transit'
  | 'weather'
  | 'daily'
  | 'music'
  | 'google';

type PresetCategory = 'work' | 'life' | 'care';

interface QuickPreset {
  label: string;
  labelEn: string;
  desc: string;
  descEn: string;
  category: PresetCategory;
  prompt: string;
}

const QUICK_PRESETS: QuickPreset[] = [
  {
    label: '✉️ メール返信作成',
    labelEn: '✉️ Draft an email reply',
    desc: '丁寧・角が立たない返信文を即作成',
    descEn: 'Write a polite, concise reply.',
    category: 'work',
    prompt:
      '【ビジネスメール返信作成】以下の相手からのメッセージに対して、丁寧で角が立たず、結論がすぐ伝わる返信文を2パターン（標準・やわらかめ）作成してください。\n\n相手の文章：\n',
  },
  {
    label: '🙏 お断り・日程調整',
    labelEn: '🙏 Decline or reschedule',
    desc: '失礼なく断る・別日程を提案する',
    descEn: 'Find a considerate way to decline or suggest another time.',
    category: 'work',
    prompt:
      '【丁寧なお断り・日程調整メール】相手の顔を立てつつ、無理なくお断り（または別日程を提案）するビジネスメールを作成してください。\n\n状況・希望：\n',
  },
  {
    label: '📝 議事録・要点整理',
    labelEn: '📝 Meeting notes and action items',
    desc: 'メモから決定事項とタスクを抽出',
    descEn: 'Turn discussion notes into decisions and next steps.',
    category: 'work',
    prompt:
      '【議事録・要点まとめ】以下のメモを「①結論・決定事項」「②次回までのタスク（担当者・期限）」「③確認事項」の3つに分かりやすく整理してください。\n\nメモ内容：\n',
  },
  {
    label: '📊 企画・構成アイデア',
    labelEn: '📊 Plan an outline',
    desc: '30秒で伝わる構成案とコピー',
    descEn: 'Turn an idea into a practical proposal.',
    category: 'work',
    prompt:
      '【企画・構成案】以下のテーマについて、忙しい相手にも30秒で伝わる構成案（結論→理由→具体例）とキャッチコピーを3パターン提案してください。\n\nテーマ：\n',
  },
  {
    label: '🔍 長文要約・3行まとめ',
    labelEn: '🔍 Summarize in three lines',
    desc: '長い資料や記事の要点だけを把握',
    descEn: 'Pull out the main points from a long text.',
    category: 'work',
    prompt:
      '【3行要約＆重要ポイント】以下の文章を「まず結論3行」と「押さえるべきポイント3つ」に短く分かりやすく要約してください。\n\n対象文章：\n',
  },
  {
    label: '💬 上司・顧客への報告文',
    labelEn: '💬 Draft a status update',
    desc: 'チャットや日報でそのまま送れる報告',
    descEn: 'Write a clear update for a manager or client.',
    category: 'work',
    prompt:
      '【簡潔な報告メッセージ】Slack・Teams・チャットでそのまま送れる、簡潔で分かりやすい進捗・トラブル報告文を作成してください。\n\n報告内容：\n',
  },
  {
    label: '🍳 時短献立＆買い物',
    labelEn: '🍳 Quick meals and shopping',
    desc: '15〜20分で作れる夕飯と買い出し表',
    descEn: 'Plan meals and a grocery list.',
    category: 'life',
    prompt:
      '【時短献立＆買い物リスト】平日でも15〜20分で作れる家族向けの夕飯メニュー（主菜・副菜・汁物）と、スーパーの売り場別にまとめた買い物リストを作ってください。\n\n使いたい食材・要望：\n',
  },
  {
    label: '🧊 冷蔵庫の残り物レシピ',
    labelEn: '🧊 Cook with leftovers',
    desc: '今ある食材だけで作れるおかず提案',
    descEn: 'Find recipes for what you have on hand.',
    category: 'life',
    prompt:
      '【冷蔵庫の残り物レシピ】今家にある以下の食材だけで作れる、子どもも食べやすい簡単レシピを3つ（調理時間つき）教えてください。\n\n今ある食材：\n',
  },
  {
    label: '🎒 予定・持ち物リスト',
    labelEn: '🎒 Schedule and packing list',
    desc: '学校行事やお出かけの忘れ物防止',
    descEn: 'Organize what to bring and when to leave.',
    category: 'life',
    prompt:
      '【忘れ物防止チェックリスト】以下の予定・お出かけに向けて「前日までに準備するもの」「当日の持ち物」「当日のタイムスケジュール」を分かりやすくまとめてください。\n\n予定・年齢など：\n',
  },
  {
    label: '🏫 園・学校への連絡帳',
    labelEn: '🏫 Message a school or daycare',
    desc: '欠席・遅刻・相談の丁寧な連絡文',
    descEn: 'Draft a note about attendance or a routine update.',
    category: 'life',
    prompt:
      '【保育園・幼稚園・学校への連絡文】先生に伝わりやすく、丁寧で温かみのある連絡帳・連絡アプリ用の文章を作成してください。\n\n伝えたい内容：\n',
  },
  {
    label: '👧 子どもへの声かけ・説明',
    labelEn: '👧 Explain something to a child',
    desc: 'イヤイヤ期や質問への分かりやすい答え',
    descEn: 'Find simple, reassuring words.',
    category: 'life',
    prompt:
      '【子どもへのやさしい声かけ・説明】子どもが納得しやすく、親もイライラせずに伝えられる声かけ例や分かりやすい説明を3パターン教えてください。\n\n場面・年齢：\n',
  },
  {
    label: '🧹 家事・週末段取り表',
    labelEn: '🧹 Plan chores and the weekend',
    desc: '溜まった家事を無理なく片づける順番',
    descEn: 'Divide tasks into manageable steps.',
    category: 'life',
    prompt:
      '【無理しない家事タイムテーブル】限られた時間で効率よく片づく「優先順位つきの家事段取りリスト」を作ってください。\n\nやりたい家事・使える時間：\n',
  },
  {
    label: '🌿 頭の中のモヤモヤ整理',
    labelEn: '🌿 Sort through your thoughts',
    desc: 'やることを仕分けして心を軽くする',
    descEn: 'Put worries and priorities into words.',
    category: 'care',
    prompt:
      '【気持ちとタスクの整理】今やることが多くて頭がいっぱいです。以下の内容を「今日やること」「明日でいいこと」「手放していいこと」に優しく仕分けしてください。\n\n今の状況：\n',
  },
  {
    label: '☕ 5分リフレッシュ提案',
    labelEn: '☕ Take a five-minute break',
    desc: '仕事や育児の合間にできる気分転換',
    descEn: 'Find a quick way to reset.',
    category: 'care',
    prompt:
      '【すきま時間リフレッシュ】今の気分や疲れ具合に合わせて、家や職場で5分以内にできる心と体のリセット方法を3つ提案してください。\n\n今の疲れ具合：\n',
  },
  {
    label: '✨ 今日の振り返り・褒め日記',
    labelEn: '✨ Reflect on your day',
    desc: 'できたことを言語化して自己肯定感UP',
    descEn: 'Notice what went well and give yourself credit.',
    category: 'care',
    prompt:
      '【今日の振り返りサポート】今日あった小さな出来事から「自分が頑張った点・よかった点」を見つけて、温かい言葉でフィードバックしてください。\n\n今日の出来事：\n',
  },
  {
    label: '🎁 プレゼント・お礼選び',
    labelEn: '🎁 Choose a gift or thank-you',
    desc: '予算と相手に合った気の利くギフト案',
    descEn: 'Find ideas for the person and occasion.',
    category: 'care',
    prompt:
      '【喜ばれるギフト・お礼提案】相手の負担にならずセンスが良いと思われるプレゼント・手土産を、予算内で5つ提案してください。\n\n相手・関係性・予算：\n',
  },
  {
    label: '📅 1週間のゆる計画',
    labelEn: '📅 Plan your week',
    desc: '仕事と家庭のバランスを整える週間予定',
    descEn: 'Make a flexible weekly plan.',
    category: 'care',
    prompt:
      '【1週間のバランス計画】仕事・家事・自分の休息時間が無理なく回るように、1週間の大まかなスケジュール案を作ってください。\n\n今週の予定：\n',
  },
  {
    label: '💭 迷っていることの比較表',
    labelEn: '💭 Compare your options',
    desc: '買う・行く・決めるのメリット整理',
    descEn: 'Lay out the tradeoffs before deciding.',
    category: 'care',
    prompt:
      '【後悔しないための比較整理】以下の選択肢について、それぞれのメリット・デメリット・向いている人を分かりやすく比較して背中を押してください。\n\n迷っていること：\n',
  },
];

const EXTERNAL_AI_APPS: LauncherItem[] = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/', icon: '🟢', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'Gemini', url: 'https://gemini.google.com/', icon: '✨', color: 'bg-sky-100 text-sky-700' },
  { name: 'Perplexity', url: 'https://www.perplexity.ai/', icon: '🔎', color: 'bg-teal-100 text-teal-700' },
  { name: 'Claude', url: 'https://claude.ai/new', icon: '🟠', color: 'bg-amber-100 text-amber-700' },
  { name: 'Copilot', url: 'https://copilot.microsoft.com/', icon: '💠', color: 'bg-indigo-100 text-indigo-700' },
  { name: 'Google AI Studio', url: 'https://aistudio.google.com/', icon: '🤖', color: 'bg-blue-100 text-blue-700' },
];

const VIDEO_APPS: LauncherItem[] = [
  { name: 'YouTube', url: 'https://www.youtube.com/', icon: '▶️', color: 'bg-red-100 text-red-600' },
  { name: 'Netflix', url: 'https://www.netflix.com/', icon: '🎬', color: 'bg-rose-100 text-rose-700' },
  { name: 'Prime Video', url: 'https://www.amazon.co.jp/gp/video/storefront', icon: '📺', color: 'bg-sky-100 text-sky-700' },
  { name: 'Disney+', url: 'https://www.disneyplus.com/ja-jp', icon: '🏰', color: 'bg-blue-100 text-blue-700' },
  { name: 'U-NEXT', url: 'https://video.unext.jp/', icon: '🎞️', color: 'bg-slate-100 text-slate-800' },
  { name: 'ABEMA', url: 'https://abema.tv/', icon: '📡', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'Hulu', url: 'https://www.hulu.jp/', icon: '🟢', color: 'bg-green-100 text-green-700' },
  { name: 'TVer', url: 'https://tver.jp/', icon: '📱', color: 'bg-cyan-100 text-cyan-700' },
];

const NEWS_APPS: LauncherItem[] = [
  { name: 'Yahoo!ニュース', url: 'https://news.yahoo.co.jp/', icon: '📰', color: 'bg-red-100 text-red-700' },
  { name: 'NHKニュース', url: 'https://www3.nhk.or.jp/news/', icon: '📺', color: 'bg-blue-100 text-blue-700' },
  { name: 'Googleニュース', url: 'https://news.google.com/', icon: '🌐', color: 'bg-sky-100 text-sky-700' },
  { name: 'NewsPicks', url: 'https://newspicks.com/', icon: '💡', color: 'bg-slate-200 text-slate-900' },
  { name: 'note', url: 'https://note.com/', icon: '📝', color: 'bg-teal-100 text-teal-700' },
  { name: '日経電子版', url: 'https://www.nikkei.com/', icon: '📊', color: 'bg-indigo-100 text-indigo-700' },
  { name: '朝日新聞', url: 'https://www.asahi.com/', icon: '🗞️', color: 'bg-slate-100 text-slate-800' },
];

const BOOK_APPS: LauncherItem[] = [
  { name: 'Kindle', url: 'https://read.amazon.co.jp/', icon: '📖', color: 'bg-sky-100 text-sky-700' },
  { name: 'dマガジン', url: 'https://dmagazine.docomo.ne.jp/', icon: '📑', color: 'bg-rose-100 text-rose-600' },
  { name: '楽天Kobo', url: 'https://books.rakuten.co.jp/e-book/', icon: '📕', color: 'bg-red-100 text-red-700' },
  { name: 'Googleブックス', url: 'https://books.google.com/', icon: '📚', color: 'bg-blue-100 text-blue-700' },
  { name: '青空文庫', url: 'https://www.aozora.gr.jp/', icon: '🖋️', color: 'bg-emerald-100 text-emerald-700' },
  { name: '読書メーター', url: 'https://bookmeter.com/', icon: '📊', color: 'bg-green-100 text-green-700' },
  { name: 'Audible', url: 'https://www.audible.co.jp/', icon: '🎧', color: 'bg-amber-100 text-amber-800' },
];

const RADIO_APPS: LauncherItem[] = [
  { name: 'radiko', url: 'https://radiko.jp/', icon: '📻', color: 'bg-sky-100 text-sky-700' },
  { name: 'ListenRadio', url: 'https://listenradio.jp/', icon: '🎧', color: 'bg-orange-100 text-orange-700' },
  { name: 'らじる★らじる', url: 'https://www.nhk.or.jp/radio/', icon: '📡', color: 'bg-blue-100 text-blue-700' },
  { name: 'Voicy', url: 'https://voicy.jp/', icon: '🎙️', color: 'bg-amber-100 text-amber-700' },
  { name: 'stand.fm', url: 'https://stand.fm/', icon: '🗣️', color: 'bg-rose-100 text-rose-700' },
  { name: 'Spotify Podcast', url: 'https://open.spotify.com/', icon: '🟢', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'Apple Podcast', url: 'https://podcasts.apple.com/jp/browse', icon: '🟣', color: 'bg-purple-100 text-purple-700' },
];

const TRANSIT_APPS: LauncherItem[] = [
  { name: 'Yahoo!乗換案内', url: 'https://transit.yahoo.co.jp/', icon: '🚆', color: 'bg-red-100 text-red-600' },
  { name: 'ジョルダン', url: 'https://www.jorudan.co.jp/', icon: '🚃', color: 'bg-orange-100 text-orange-700' },
  { name: 'Googleマップ', url: 'https://maps.google.com/', icon: '📍', color: 'bg-green-100 text-green-700' },
  { name: 'NAVITIME', url: 'https://www.navitime.co.jp/', icon: '🗺️', color: 'bg-blue-100 text-blue-700' },
];

const WEATHER_APPS: LauncherItem[] = [
  { name: 'tenki.jp', url: 'https://tenki.jp/', icon: '🌤️', color: 'bg-sky-100 text-sky-700' },
  { name: 'ウェザーニュース', url: 'https://weathernews.jp/', icon: '⛈️', color: 'bg-indigo-100 text-indigo-700' },
  { name: '気象庁', url: 'https://www.jma.go.jp/jma/', icon: '🏛️', color: 'bg-blue-100 text-blue-800' },
  { name: 'Yahoo!天気', url: 'https://weather.yahoo.co.jp/', icon: '☀️', color: 'bg-amber-100 text-amber-700' },
];

const DAILY_APPS: LauncherItem[] = [
  { name: 'LINE', url: 'https://www.line.me/ja/', icon: '💬', color: 'bg-green-100 text-green-600' },
  { name: 'Amazon', url: 'https://www.amazon.co.jp/', icon: '📦', color: 'bg-amber-100 text-amber-800' },
  { name: '楽天市場', url: 'https://www.rakuten.co.jp/', icon: '🛍️', color: 'bg-rose-100 text-rose-700' },
  { name: 'Yahoo!ショッピング', url: 'https://shopping.yahoo.co.jp/', icon: '🛒', color: 'bg-red-100 text-red-600' },
  { name: 'メルカリ', url: 'https://jp.mercari.com/', icon: '🏷️', color: 'bg-sky-100 text-sky-700' },
  { name: 'Notion', url: 'https://www.notion.so/', icon: '📓', color: 'bg-slate-100 text-slate-800' },
  { name: 'Canva', url: 'https://www.canva.com/', icon: '🎨', color: 'bg-cyan-100 text-cyan-700' },
];

const MUSIC_SERVICES: LauncherItem[] = [
  { name: 'YouTube Music', url: 'https://music.youtube.com/', icon: '🎵', color: 'bg-red-100 text-red-600' },
  { name: 'Spotify', url: 'https://open.spotify.com/', icon: '🎧', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'Apple Music', url: 'https://music.apple.com/', icon: '🍎', color: 'bg-rose-100 text-rose-600' },
  { name: 'Amazon Music', url: 'https://music.amazon.com/', icon: '🎶', color: 'bg-sky-100 text-sky-700' },
  { name: 'LINE MUSIC', url: 'https://music.line.me/', icon: '💚', color: 'bg-green-100 text-green-700' },
  { name: 'SoundCloud', url: 'https://soundcloud.com/', icon: '☁️', color: 'bg-orange-100 text-orange-600' },
  { name: 'AWA', url: 'https://awa.fm/', icon: '📻', color: 'bg-purple-100 text-purple-700' },
];

const GOOGLE_APPS: LauncherItem[] = [
  { name: '全サービス一覧', url: 'https://about.google/intl/ALL_jp/products/', icon: '🌐', color: 'bg-indigo-100 text-indigo-700' },
  { name: 'アカウント', url: 'https://myaccount.google.com/', icon: '👤', color: 'bg-blue-100 text-blue-700' },
  { name: '検索', url: 'https://www.google.com/', icon: '🔍', color: 'bg-blue-100 text-blue-600' },
  { name: 'Gemini', url: 'https://gemini.google.com/', icon: '✨', color: 'bg-purple-100 text-purple-600' },
  { name: 'マップ', url: 'https://maps.google.com/', icon: '📍', color: 'bg-green-100 text-green-600' },
  { name: 'Earth', url: 'https://earth.google.com/', icon: '🌍', color: 'bg-cyan-100 text-cyan-700' },
  { name: '旅行', url: 'https://www.google.com/travel/', icon: '✈️', color: 'bg-sky-100 text-sky-600' },
  { name: 'YouTube', url: 'https://www.youtube.com/', icon: '▶️', color: 'bg-red-100 text-red-600' },
  { name: 'YouTube Music', url: 'https://music.youtube.com/', icon: '🎵', color: 'bg-rose-100 text-rose-600' },
  { name: 'YouTube Studio', url: 'https://studio.youtube.com/', icon: '🎬', color: 'bg-red-100 text-red-700' },
  { name: 'フォト', url: 'https://photos.google.com/', icon: '🖼️', color: 'bg-yellow-100 text-yellow-600' },
  { name: '翻訳', url: 'https://translate.google.com/', icon: '🔤', color: 'bg-blue-100 text-blue-600' },
  { name: 'ニュース', url: 'https://news.google.com/', icon: '📰', color: 'bg-sky-100 text-sky-700' },
  { name: 'Play', url: 'https://play.google.com/', icon: '🛍️', color: 'bg-teal-100 text-teal-600' },
  { name: 'ストア', url: 'https://store.google.com/', icon: '🛒', color: 'bg-gray-100 text-gray-700' },
  { name: 'Google One', url: 'https://one.google.com/', icon: '☁️', color: 'bg-blue-100 text-blue-700' },
  { name: 'Finance', url: 'https://www.google.com/finance/', icon: '📈', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'ショッピング', url: 'https://shopping.google.com/', icon: '🏷️', color: 'bg-amber-100 text-amber-700' },
  { name: '保存済み', url: 'https://www.google.com/save', icon: '🔖', color: 'bg-yellow-100 text-yellow-700' },
  { name: '芸術と文化', url: 'https://artsandculture.google.com/', icon: '🏛️', color: 'bg-amber-100 text-amber-800' },
  { name: 'Gmail', url: 'https://mail.google.com/', icon: '✉️', color: 'bg-rose-100 text-rose-600' },
  { name: 'カレンダー', url: 'https://calendar.google.com/', icon: '📅', color: 'bg-blue-100 text-blue-700' },
  { name: 'Meet', url: 'https://meet.google.com/', icon: '📹', color: 'bg-emerald-100 text-emerald-600' },
  { name: 'チャット', url: 'https://chat.google.com/', icon: '💬', color: 'bg-green-100 text-green-700' },
  { name: '連絡先', url: 'https://contacts.google.com/', icon: '📇', color: 'bg-blue-100 text-blue-600' },
  { name: 'Keep', url: 'https://keep.google.com/', icon: '💡', color: 'bg-yellow-100 text-yellow-700' },
  { name: 'ToDo リスト', url: 'https://tasks.google.com/', icon: '✅', color: 'bg-blue-100 text-blue-600' },
  { name: 'ドライブ', url: 'https://drive.google.com/', icon: '📁', color: 'bg-amber-100 text-amber-600' },
  { name: 'ドキュメント', url: 'https://docs.google.com/document/', icon: '📄', color: 'bg-blue-100 text-blue-700' },
  { name: 'スプレッドシート', url: 'https://docs.google.com/spreadsheets/', icon: '📊', color: 'bg-green-100 text-green-700' },
  { name: 'スライド', url: 'https://docs.google.com/presentation/', icon: '📽️', color: 'bg-amber-100 text-amber-600' },
  { name: 'フォーム', url: 'https://docs.google.com/forms/', icon: '📋', color: 'bg-purple-100 text-purple-700' },
  { name: 'Vids', url: 'https://docs.google.com/videos/', icon: '🎞️', color: 'bg-purple-100 text-purple-600' },
  { name: 'NotebookLM', url: 'https://notebooklm.google.com/', icon: '📓', color: 'bg-slate-100 text-slate-800' },
  { name: 'Classroom', url: 'https://classroom.google.com/', icon: '🏫', color: 'bg-emerald-100 text-emerald-700' },
  { name: 'Blogger', url: 'https://www.blogger.com/', icon: '🅱️', color: 'bg-orange-100 text-orange-600' },
  { name: 'ブックス', url: 'https://books.google.com/', icon: '📚', color: 'bg-sky-100 text-sky-700' },
  { name: 'Scholar', url: 'https://scholar.google.com/', icon: '🎓', color: 'bg-blue-100 text-blue-800' },
  { name: 'Cloud Console', url: 'https://console.cloud.google.com/', icon: '☁️', color: 'bg-sky-100 text-sky-700' },
  { name: 'Colab', url: 'https://colab.research.google.com/', icon: '🐍', color: 'bg-yellow-100 text-yellow-700' },
  { name: 'AI Studio', url: 'https://aistudio.google.com/', icon: '🤖', color: 'bg-indigo-100 text-indigo-600' },
  { name: 'パスワード', url: 'https://passwords.google.com/', icon: '🔑', color: 'bg-blue-100 text-blue-700' },
];
const LAUNCHER_PRESETS = Object.fromEntries(Object.entries({
  ai: EXTERNAL_AI_APPS, video: VIDEO_APPS, news: NEWS_APPS, books: BOOK_APPS,
  radio: RADIO_APPS, transit: TRANSIT_APPS, weather: WEATHER_APPS, daily: DAILY_APPS,
  music: MUSIC_SERVICES, google: GOOGLE_APPS,
}).map(([key, apps]) => [key, apps.map((app) => ({ ...app, url: new URL(app.url).href }))]));

export const RightAIChatPanel: React.FC = () => {
  const [language, setLanguage] = useState<PanelLanguage>('ja');
  const [os, setOS] = useState<LauncherOS | null>(null);
  const t = (jp: string, en: string) => language === 'en' ? en : jp;
  const toggleLanguage = () => {
    const next = language === 'ja' ? 'en' : 'ja';
    setLanguage(next);
    try { localStorage.setItem(LANGUAGE_KEY, next); } catch {}
  };
  const [provider, setProvider] = useState<ExtendedAIProvider>('chatgpt');
  const [settings, setSettings] = useState<AISettings>(DEFAULT_SETTINGS);
  const [showConnectionSettings, setShowConnectionSettings] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showMemoModal, setShowMemoModal] = useState(false);
  const [background, setBackground] =
    useState<WorkspaceBackground>(DEFAULT_BACKGROUND);
  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [folderThemeSettings, setFolderThemeSettings] =
    useState<FolderThemeSettings>(DEFAULT_FOLDER_THEME_SETTINGS);
  const [editingFolderTheme, setEditingFolderTheme] = useState<{
    key: string;
    label: string;
  } | null>(null);
  const [folderThemeError, setFolderThemeError] = useState<string | null>(null);
  const [showRawKeys, setShowRawKeys] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [openLauncher, setOpenLauncher] = useState<LauncherKey>('none');
  const [launcherEditMode, setLauncherEditMode] = useState(false);
  const [googleSearch, setGoogleSearch] = useState('');
  const [presetTab, setPresetTab] = useState<PresetCategory>('work');

  const [messages, setMessages] = useState<SyncMessage[]>([]);
  const [input, setInput] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'chat' | 'image'>('chat');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const launcherBarRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setOS(detectLauncherOS(navigator));
      try {
        if (localStorage.getItem(LANGUAGE_KEY) === 'en') setLanguage('en');
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
        }
        const savedBackground = localStorage.getItem(BACKGROUND_STORAGE_KEY);
        if (savedBackground) {
          const parsed = parseWorkspaceBackground(JSON.parse(savedBackground));
          if (parsed) setBackground(parsed);
        }
        const savedFolderThemes = localStorage.getItem(
          FOLDER_THEME_STORAGE_KEY
        );
        if (savedFolderThemes) {
          const parsed = parseFolderThemeSettings(JSON.parse(savedFolderThemes));
          if (parsed) setFolderThemeSettings(parsed);
        }
      } catch {}
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('dialog[open]')) return;
      if (launcherBarRef.current && target instanceof Node && !launcherBarRef.current.contains(target)) {
        setOpenLauncher('none');
      }
    };
    if (openLauncher !== 'none') {
      document.addEventListener('pointerdown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [openLauncher]);

  const toggleLauncher = (key: LauncherKey) => {
    setOpenLauncher((prev) => (prev === key ? 'none' : key));
  };

  const applyPreset = (promptText: string) => {
    setInput(promptText);
    inputRef.current?.focus();
  };

  const activePresets = QUICK_PRESETS.filter((p) => p.category === presetTab);

  const saveBackground = (next: WorkspaceBackground) => {
    setBackground(next);
    setBackgroundError(null);
    try {
      localStorage.setItem(BACKGROUND_STORAGE_KEY, JSON.stringify(next));
    } catch {
      setBackgroundError(
        t(
          '背景を保存できませんでした。画像サイズを小さくして再度お試しください。',
          'Could not save the background. Try a smaller image.'
        )
      );
    }
  };

  const saveFolderThemeSettings = (next: FolderThemeSettings) => {
    setFolderThemeSettings(next);
    setFolderThemeError(null);
    try {
      localStorage.setItem(FOLDER_THEME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      setFolderThemeError(
        t(
          'フォルダの色テーマを保存できませんでした。',
          'Could not save folder color themes.'
        )
      );
    }
  };

  const updateFolderColors = (key: string, colors: FolderColors) => {
    saveFolderThemeSettings({
      ...folderThemeSettings,
      overrides: { ...folderThemeSettings.overrides, [key]: colors },
    });
  };

  const editFolderColors = (key: string, label: string) => {
    setEditingFolderTheme({ key, label });
    setShowDisplaySettings(true);
    setOpenLauncher('none');
  };

  const handleBackgroundUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const extensionAllowed = /\.(?:jpe?g|png|webp)$/i.test(file.name);
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
      !extensionAllowed
    ) {
      setBackgroundError(
        t('JPG・PNG・WebP形式の画像を選択してください。', 'Choose a JPG, PNG, or WebP image.')
      );
      return;
    }
    setBackgroundError(null);
    void optimizeBackgroundImage(file)
      .then((image) =>
        saveBackground({
          ...background,
          preset: 'custom',
          image,
        })
      )
      .catch(() =>
        setBackgroundError(
          t('画像を読み込めませんでした。別の画像をお試しください。', 'Could not load the image. Try another file.')
        )
      );
  };

  const selectedBackgroundPreset = BACKGROUND_PRESETS.find(
    (preset) => preset.id === background.preset
  );
  const darkCanvas =
    background.preset === 'midnight' || Boolean(background.image);
  const folderAreaBackground =
    background.folderAreaMode === 'dark'
      ? 'rgba(15, 23, 42, 0.82)'
      : background.folderAreaMode === 'light'
        ? 'rgba(255, 255, 255, 0.84)'
        : background.folderAreaMode === 'custom'
          ? `${background.folderAreaColor}cc`
          : undefined;
  const folderAreaSurfaceClass =
    background.folderAreaMode === 'transparent'
      ? 'bg-transparent shadow-none backdrop-blur-none'
      : 'shadow-sm backdrop-blur-md';
  const editingColors = editingFolderTheme
    ? folderColorsFor(folderThemeSettings, editingFolderTheme.key)
    : null;

  const handleSaveSettings = () => {
    const cleaned: AISettings = {
      ...settings,
      chatgptKey: settings.chatgptKey.trim(),
      geminiKey: settings.geminiKey.trim(),
      perplexityKey: settings.perplexityKey.trim(),
      claudeKey: settings.claudeKey.trim(),
      copilotKey: settings.copilotKey.trim(),
    };
    setSettings(cleaned);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      setShowConnectionSettings(false);
    }, 800);
  };

  const handleKeyPaste = (
    field: 'chatgptKey' | 'geminiKey' | 'perplexityKey' | 'claudeKey' | 'copilotKey',
    e: React.ClipboardEvent<HTMLInputElement>
  ) => {
    e.stopPropagation();
    const pasted = e.clipboardData?.getData('text');
    if (pasted !== undefined) {
      e.preventDefault();
      setSettings((prev) => ({ ...prev, [field]: pasted.trim() }));
    }
  };

  const getActiveCredentials = () => {
    switch (provider) {
      case 'chatgpt':
        return {
          apiKey: settings.chatgptKey.trim(),
          model: settings.chatgptCustomModel.trim() || settings.chatgptModel,
        };
      case 'gemini':
        return { apiKey: settings.geminiKey.trim(), model: settings.geminiModel };
      case 'perplexity':
        return { apiKey: settings.perplexityKey.trim(), model: settings.perplexityModel };
      case 'claude':
        return { apiKey: settings.claudeKey.trim(), model: settings.claudeModel };
      case 'copilot':
        return { apiKey: settings.copilotKey.trim(), model: settings.copilotModel };
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handlePastePhoto = (e: React.ClipboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setPhoto(reader.result);
            }
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    }
  };

  const executeSend = async (mode: 'chat' | 'image') => {
    const currentText = input.trim();
    const currentPhoto = mode === 'chat' ? photo : null;

    if (mode === 'chat' && !currentText && !currentPhoto) return;
    if (mode === 'image' && !currentText) {
      setErrorMsg(t('描きたい内容を入力欄に書いてから「🎨 画像生成」を押してください。', 'Describe the image before selecting Image.'));
      return;
    }
    if (loading) return;

    const { apiKey, model } = getActiveCredentials();

    setErrorMsg(null);
    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        text: mode === 'image' ? `🎨 画像生成：${currentText}` : currentText || t('（写真を送信）', '(Photo sent)'),
        photo: currentPhoto,
      },
    ]);
    setInput('');
    if (mode === 'chat') setPhoto(null);
    setLoadingMode(mode);
    setLoading(true);

    try {
      const res = await fetch('/api/sync-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          apiKey,
          message: currentText,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          imageBase64: currentPhoto,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('応答に失敗しました', 'Could not get a response'));

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.replyText || '',
          generatedImage: data.generatedImage || null,
          provider,
          model: mode === 'image' ? (provider === 'chatgpt' ? 'DALL-E 3' : 'Imagen 3') : model,
        },
      ]);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('エラーが発生しました', 'Something went wrong')
      );
    } finally {
      setLoading(false);
    }
  };

  const copyReplyText = (text: string, idx: number) => {
    if (!text.trim()) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(text).then(
        () => {
          setCopiedIndex(idx);
          setTimeout(() => setCopiedIndex(null), 1500);
        },
        () => {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            setCopiedIndex(idx);
            setTimeout(() => setCopiedIndex(null), 1500);
          } catch {}
        }
      );
    }
  };

  const openGmailWithReply = (text: string) => {
    const subject = encodeURIComponent(t('AI共有メモ・作成内容', 'Shared AI notes'));
    const body = encodeURIComponent(text);
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${body}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const openOutlookWithReply = (text: string) => {
    const subject = encodeURIComponent(t('AI共有メモ・作成内容', 'Shared AI notes'));
    const body = encodeURIComponent(text);
    window.open(
      `https://outlook.live.com/mail/0/deeplink/compose?subject=${subject}&body=${body}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const renderGridPopup = (title: string, items: CatalogApp[], launch: (app: CatalogApp) => void, hold: (app: CatalogApp) => void, { appLabel, appGuide }: { appLabel: (app: CatalogApp) => string; appGuide: (app: CatalogApp) => string }, withSearch = false, emptyMessage = t('一致するサービスがありません', 'No matching services')) => (
    <section aria-label={title} className="absolute top-full left-1/2 z-50 mt-1 flex max-h-[min(55dvh,22rem)] w-[calc(100%-1rem)] max-w-xs -translate-x-1/2 flex-col rounded-2xl border border-[#d6bb82]/70 bg-slate-950/85 p-2 text-white shadow-2xl shadow-black/50 backdrop-blur-xl">
      <div className="mb-1.5 flex items-center justify-between border-b border-[#c7aa72]/40 px-1 pb-1">
        <h3 className="min-w-0 truncate text-sm font-bold text-slate-100">{title}</h3>
        <button
          type="button"
          onClick={() => setOpenLauncher('none')}
          className="flex size-[42px] shrink-0 items-center justify-center rounded-lg text-lg text-slate-200 hover:bg-white/10 hover:text-[#f2dfb6]"
          aria-label={t('閉じる', 'Close')}
        >
          ✕
        </button>
      </div>

      {withSearch && (
        <input
          type="text"
          value={googleSearch}
          onChange={(e) => setGoogleSearch(e.target.value)}
          placeholder={t('サービス名で検索...', 'Search services…')}
          className="mb-1.5 w-full rounded-lg border border-slate-600 bg-slate-900/90 px-2 py-1 text-[16px] text-white placeholder-slate-400 focus:border-[#d6bb82] focus:outline-none"
        />
      )}

      <div className="grid grid-cols-3 gap-1 overflow-auto touch-auto pr-0.5">
        {items.length > 0 ? (
          items.map((item) => (
            <HoldButton
              key={item.url}
              onPress={() => {
                launch(item);
                setOpenLauncher('none');
              }}
              onHold={() => hold(item)}
              guide={appGuide(item)}
              className="flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-[#c7aa72]/20 bg-slate-800/75 px-2 py-2 text-center text-slate-100 transition hover:border-[#d6bb82]/70 hover:bg-slate-700/90"
            >
              <LauncherAppBadge app={item} label={appLabel(item)} />
              <span className="w-full break-words text-xs leading-tight text-slate-100 line-clamp-2">
                {appLabel(item)}
              </span>
            </HoldButton>
          ))
        ) : (
          <div className="col-span-3 py-5 text-center text-xs text-slate-300">
            {emptyMessage}
          </div>
        )}
      </div>
    </section>
  );

  const providerTabs: { id: ExtendedAIProvider; label: string; color: string }[] = [
    { id: 'chatgpt', label: 'ChatGPT', color: 'bg-emerald-600 text-white' },
    { id: 'gemini', label: 'Gemini', color: 'bg-blue-600 text-white' },
    { id: 'perplexity', label: 'Perplexity', color: 'bg-teal-600 text-white' },
    { id: 'claude', label: 'Claude', color: 'bg-amber-600 text-white' },
    { id: 'copilot', label: 'Copilot', color: 'bg-indigo-600 text-white' },
  ];

  const presetCategoryTabs: { id: PresetCategory; label: string; activeClass: string }[] = [
    { id: 'work', label: t('💼 お仕事', '💼 Work'), activeClass: 'bg-emerald-600 text-white shadow-sm' },
    { id: 'life', label: t('🏡 家事・子育て', '🏡 Home & Family'), activeClass: 'bg-amber-500 text-white shadow-sm' },
    { id: 'care', label: t('🌿 整理・息抜き', '🌿 Planning & Breaks'), activeClass: 'bg-sky-600 text-white shadow-sm' },
  ];

  const renderPresetLauncher = (
    key: Exclude<LauncherKey, 'none' | 'folder' | 'unfiled'>,
    icon: string,
    label: string,
    count: number
  ) => {
    const colors = folderColorsFor(folderThemeSettings, `preset:${key}`);
    return (
      <div
        key={key}
        className="flex min-w-0 flex-col items-center gap-1"
      >
        <HoldButton
          guide={t(
            'タップで一覧を表示、長押しで色を変更',
            'Tap to open / long-press to change colors'
          )}
          selected={openLauncher === key}
          onPress={() => toggleLauncher(key)}
          onHold={() => editFolderColors(`preset:${key}`, label)}
          style={{
            backgroundColor: colors.background,
            color: colors.foreground,
            borderColor: colors.foreground,
          }}
          className="relative mx-auto flex aspect-square w-full max-w-[76px] items-center justify-center rounded-2xl border text-2xl shadow-md transition hover:brightness-95"
        >
          <span aria-hidden="true">{icon}</span>
          <span className="sr-only">{label}</span>
          {count > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </HoldButton>
        <span
          className="w-full max-w-[76px] truncate rounded-md bg-white/90 px-1 text-center text-[11px] font-semibold leading-5 text-slate-950 shadow-sm"
          title={label}
        >
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      lang={language}
      onPaste={handlePastePhoto}
      style={{
        backgroundColor: background.image ? '#0f172a' : background.color,
        backgroundImage: background.image
          ? undefined
          : selectedBackgroundPreset?.gradient,
      }}
      className={`relative isolate min-h-dvh w-full overflow-x-clip ${
        darkCanvas ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {background.image && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage: `url("${background.image}")`,
              filter: `brightness(${background.brightness})`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0"
            style={{
              backgroundColor: `rgba(15, 23, 42, ${background.overlay})`,
            }}
          />
        </>
      )}
      <div className="relative z-10 flex min-h-dvh flex-col">
        <div className="space-y-2 px-2 py-2">
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setShowTemplateModal(true)}
              className="min-h-12 rounded-xl border border-[#c7aa72]/70 bg-slate-950/95 px-4 py-2.5 text-sm font-bold text-slate-100 shadow-lg transition hover:bg-slate-800"
            >
              📋 {t('テンプレート', 'Templates')}
            </button>
            <button
              type="button"
              onClick={() => setShowMemoModal(true)}
              className="min-h-12 rounded-xl border border-[#c7aa72]/70 bg-slate-950/95 px-4 py-2.5 text-sm font-bold text-slate-100 shadow-lg transition hover:bg-slate-800"
            >
              📝 {t('メモ', 'Notes')}
            </button>
            <button
              type="button"
              aria-expanded={showDisplaySettings}
              onClick={() => setShowDisplaySettings(true)}
              className="min-h-12 rounded-xl border border-[#c7aa72]/70 bg-slate-950/95 px-4 py-2.5 text-sm font-bold text-slate-100 shadow-lg transition hover:bg-slate-800"
            >
              ⚙️ {t('表示・設定', 'Display & settings')}
            </button>
            <button
              type="button"
              aria-expanded={showConnectionSettings}
              onClick={() => setShowConnectionSettings(true)}
              className="min-h-12 rounded-xl border border-[#c7aa72]/70 bg-slate-950/95 px-4 py-2.5 text-sm font-bold text-slate-100 shadow-lg transition hover:bg-slate-800"
            >
              🔑 {t('接続設定', 'Connection settings')}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {providerTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={provider === tab.id}
                  onClick={() => setProvider(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    provider === tab.id
                      ? `${tab.color} shadow-sm`
                      : 'border border-white/40 bg-white/80 text-slate-700 hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {os && (
              <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900" aria-label={t(`現在のOS: ${os}`, `Current OS: ${os}`)}>
                {os}
              </span>
            )}
          </div>
        </div>

        {showDisplaySettings && (
          <div
            className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-slate-950/65 px-2 py-4 backdrop-blur-sm sm:px-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setShowDisplaySettings(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="workspace-display-settings-title"
              className="my-2 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#d6bb82]/70 bg-slate-950/95 text-slate-100 shadow-2xl shadow-black/50 backdrop-blur-xl"
            >
              <header className="flex items-center justify-between gap-3 border-b border-[#c7aa72]/35 px-4 py-3">
                <h2 id="workspace-display-settings-title" className="font-bold">
                  ⚙️ {t('表示・設定', 'Display & settings')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowDisplaySettings(false)}
                  className="rounded-xl border border-[#c7aa72]/55 bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
                >
                  {t('閉じる', 'Close')}
                </button>
              </header>
              <div className="overflow-y-auto p-3 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    className="rounded-xl border border-[#c7aa72]/55 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm hover:bg-slate-100"
                  >
                    🌐 {language === 'ja' ? 'JP → EN' : 'EN → JP'}
                  </button>
                  <span className="rounded-xl border border-white/15 bg-slate-900 px-4 py-2.5 text-sm text-slate-300">
                    🔊 {t('音声出力はこの単体版では未対応', 'Voice output is not available in this standalone edition')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg(null);
                      setPhoto(null);
                    }}
                    className="rounded-xl border border-[#c7aa72]/55 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm hover:bg-slate-100"
                  >
                    🧹 {t('画面をクリア', 'Clear screen')}
                  </button>
                </div>
          <section
            aria-label={t('背景のカスタマイズ', 'Customize background')}
            className="mx-2 my-2 space-y-3 rounded-2xl border border-[#c7aa72]/60 bg-white/90 p-3 text-slate-800 shadow-xl backdrop-blur-xl sm:mx-3 sm:p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">
                {t('背景のカスタマイズ', 'Customize background')}
              </h2>
              <button
                type="button"
                onClick={() => setShowDisplaySettings(false)}
                className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-200"
              >
                {t('閉じる', 'Close')}
              </button>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">
                {t('プリセット', 'Presets')}
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BACKGROUND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={
                      background.preset === preset.id && !background.image
                    }
                    onClick={() =>
                      saveBackground({
                        ...background,
                        preset: preset.id,
                        color: preset.color,
                        image: null,
                      })
                    }
                    className={`min-h-16 rounded-xl border px-2 py-2 text-left text-xs font-semibold shadow-sm transition hover:-translate-y-0.5 ${
                      background.preset === preset.id && !background.image
                        ? 'border-[#a88950] ring-2 ring-[#c7aa72]/70'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundImage: preset.gradient }}
                  >
                    <span className="text-slate-800">
                      {t(preset.label, preset.labelEn)}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                {t('好きな色', 'Custom color')}
                <input
                  type="color"
                  value={background.color}
                  aria-label={t('背景色を選ぶ', 'Choose background color')}
                  onChange={(event) =>
                    saveBackground({
                      ...background,
                      preset: 'custom',
                      color: event.currentTarget.value,
                      image: null,
                    })
                  }
                  className="size-10 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                />
              </label>
              <label className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-[#b99a61]/70 bg-[#fffaf0] px-3 text-sm font-semibold text-slate-800 hover:bg-[#f5e9d1]">
                {t('画像をアップロード', 'Upload an image')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleBackgroundUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <fieldset className="space-y-2 border-t border-slate-200 pt-3">
              <legend className="text-sm font-bold">
                {t('フォルダエリアの背景', 'Folder area background')}
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FOLDER_AREA_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={background.folderAreaMode === option.id}
                    onClick={() =>
                      saveBackground({
                        ...background,
                        folderAreaMode: option.id,
                      })
                    }
                    className={`min-h-12 rounded-xl border border-slate-300 px-2 py-2 text-xs font-semibold text-slate-800 shadow-sm transition ${
                      background.folderAreaMode === option.id
                        ? 'border-[#a88950] ring-2 ring-[#c7aa72]/70'
                        : ''
                    }`}
                    style={{
                      backgroundColor:
                        option.id === 'custom'
                          ? `${background.folderAreaColor}cc`
                          : option.background,
                      color:
                        option.id === 'dark'
                          ? '#ffffff'
                          : option.id === 'custom'
                            ? contrastFolderText(background.folderAreaColor)
                            : '#172033',
                      backgroundImage:
                        option.id === 'transparent'
                          ? 'linear-gradient(135deg, #f8fafc 48%, #cbd5e1 49%, #cbd5e1 52%, #f8fafc 53%)'
                          : undefined,
                    }}
                  >
                    {t(option.label, option.labelEn)}
                  </button>
                ))}
              </div>
              {background.folderAreaMode === 'custom' && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  {t('フォルダエリアの色', 'Folder area color')}
                  <input
                    type="color"
                    value={background.folderAreaColor}
                    onChange={(event) =>
                      saveBackground({
                        ...background,
                        folderAreaColor: event.currentTarget.value,
                      })
                    }
                    aria-label={t(
                      'フォルダエリアの色を選ぶ',
                      'Choose folder area color'
                    )}
                    className="size-10 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                  />
                </label>
              )}
            </fieldset>

            {background.image && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-medium">
                  <span className="flex justify-between gap-2">
                    {t('画像の明るさ', 'Image brightness')}
                    <span>{Math.round(background.brightness * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    value={background.brightness}
                    onChange={(event) =>
                      saveBackground({
                        ...background,
                        brightness: Number(event.currentTarget.value),
                      })
                    }
                    className="w-full accent-[#a88950]"
                  />
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span className="flex justify-between gap-2">
                    {t('文字用オーバーレイ', 'Readability overlay')}
                    <span>{Math.round(background.overlay * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="0.65"
                    step="0.05"
                    value={background.overlay}
                    onChange={(event) =>
                      saveBackground({
                        ...background,
                        overlay: Number(event.currentTarget.value),
                      })
                    }
                    className="w-full accent-[#a88950]"
                  />
                </label>
              </div>
            )}

            <section
              aria-label={t('フォルダボタンの色', 'Folder button colors')}
              className="space-y-2 border-t border-slate-200 pt-3"
            >
              <h3 className="text-sm font-bold">
                📁 {t('フォルダボタンの色', 'Folder button colors')}
              </h3>
              <p className="text-xs text-slate-600">
                {t(
                  '一括テーマを選ぶと、個別に設定した色を含めて全フォルダが切り替わります。',
                  'Choosing a global theme applies it to every folder and clears individual overrides.'
                )}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FOLDER_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={folderThemeSettings.theme === preset.id}
                    onClick={() =>
                      saveFolderThemeSettings({
                        theme: preset.id,
                        overrides: {},
                      })
                    }
                    className={`min-h-12 rounded-xl border px-2 py-2 text-left text-xs font-semibold shadow-sm transition ${
                      folderThemeSettings.theme === preset.id
                        ? 'border-[#a88950] ring-2 ring-[#c7aa72]/70'
                        : 'border-slate-300'
                    }`}
                    style={{
                      backgroundColor: preset.background,
                      color: preset.foreground,
                    }}
                  >
                    {t(preset.label, preset.labelEn)}
                  </button>
                ))}
              </div>

              {editingFolderTheme && editingColors && (
                <div className="space-y-2 rounded-xl border border-[#c7aa72]/60 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold">
                      {t('色を編集:', 'Edit colors:')} {editingFolderTheme.label}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingFolderTheme(null)}
                      className="rounded-lg px-2 py-1 text-xs text-slate-700 hover:bg-slate-200"
                    >
                      {t('閉じる', 'Close')}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      {t('背景色', 'Background')}
                      <input
                        type="color"
                        value={
                          /^#[\da-f]{6}$/i.test(editingColors.background)
                            ? editingColors.background
                            : '#0f172a'
                        }
                        onChange={(event) => {
                          const backgroundColor = event.currentTarget.value;
                          updateFolderColors(editingFolderTheme.key, {
                            background: backgroundColor,
                            foreground: contrastFolderText(backgroundColor),
                          });
                        }}
                        aria-label={t('フォルダの背景色', 'Folder background color')}
                        className="size-10 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium">
                      {t('文字色', 'Text')}
                      <input
                        type="color"
                        value={
                          /^#[\da-f]{6}$/i.test(editingColors.foreground)
                            ? editingColors.foreground
                            : '#ffffff'
                        }
                        onChange={(event) =>
                          updateFolderColors(editingFolderTheme.key, {
                            ...editingColors,
                            foreground: event.currentTarget.value,
                          })
                        }
                        aria-label={t('フォルダの文字色', 'Folder text color')}
                        className="size-10 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateFolderColors(editingFolderTheme.key, {
                          ...editingColors,
                          foreground: contrastFolderText(
                            editingColors.background
                          ),
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      {t('文字色を自動調整', 'Auto text contrast')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const overrides = { ...folderThemeSettings.overrides };
                        delete overrides[editingFolderTheme.key];
                        saveFolderThemeSettings({
                          ...folderThemeSettings,
                          overrides,
                        });
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      {t('一括テーマに戻す', 'Use global theme')}
                    </button>
                  </div>
                </div>
              )}
              {folderThemeError && (
                <p role="alert" className="text-sm font-medium text-red-700">
                  {folderThemeError}
                </p>
              )}
            </section>

            {backgroundError && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {backgroundError}
              </p>
            )}
            <button
              type="button"
              onClick={() => saveBackground(DEFAULT_BACKGROUND)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              {t('初期状態にリセット', 'Reset to default')}
            </button>
          </section>
              </div>
            </section>
          </div>
        )}

        <RightPanelAppCatalog
          loadCatalog={loadPopularApps}
          language={language}
          os={os}
          presets={LAUNCHER_PRESETS}
          folderThemeSettings={folderThemeSettings}
          onEditFolderTheme={editFolderColors}
          onFolderOpen={(open) => setOpenLauncher(open ? 'folder' : 'none')}
          onUnfiledOpen={() => toggleLauncher('unfiled')}
          editMode={launcherEditMode}
        >
          {(controls, { popular, presetApps, launch, holdApp, appLabel, appGuide, folderPopup, unfiledPopup }) => (
            <div
              ref={launcherBarRef}
              className={`relative ${folderAreaSurfaceClass} px-2 py-2 text-sm text-slate-900`}
              style={{ backgroundColor: folderAreaBackground }}
            >
              <div className="mb-2 flex items-center justify-end gap-2">
                {launcherEditMode && (
                  <span className="text-xs font-semibold text-slate-950 drop-shadow-sm">
                    {t('フォルダをタップして整理できます', 'Tap a folder to manage it')}
                  </span>
                )}
                <button
                  type="button"
                  aria-pressed={launcherEditMode}
                  onClick={() => {
                    setLauncherEditMode((editing) => !editing);
                    setOpenLauncher('none');
                  }}
                  className={`rounded-lg border px-4 py-1.5 text-sm font-bold shadow-sm transition ${
                    launcherEditMode
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white/95 text-slate-900 hover:bg-white'
                  }`}
                >
                  {launcherEditMode ? t('完了', 'Done') : t('編集', 'Edit')}
                </button>
              </div>
              <div className="grid w-full grid-cols-4 items-start gap-x-1.5 gap-y-3 sm:grid-cols-8 sm:gap-x-2 sm:gap-y-4 lg:grid-cols-10">
                {renderPresetLauncher(
                  'popular',
                  '⭐',
                  t('よく使う', 'Favorites'),
                  popular.length
                )}
                {renderPresetLauncher('ai', '🤖', 'AI', presetApps('ai').length)}
                {renderPresetLauncher(
                  'video',
                  '🎬',
                  t('映像', 'Video'),
                  presetApps('video').length
                )}
                {renderPresetLauncher(
                  'news',
                  '📰',
                  t('ニュース', 'News'),
                  presetApps('news').length
                )}
                {renderPresetLauncher(
                  'books',
                  '📚',
                  t('書籍', 'Books'),
                  presetApps('books').length
                )}
                {renderPresetLauncher(
                  'radio',
                  '📻',
                  t('ラジオ', 'Radio'),
                  presetApps('radio').length
                )}
                {renderPresetLauncher(
                  'transit',
                  '🚆',
                  t('乗換', 'Transit'),
                  presetApps('transit').length
                )}
                {renderPresetLauncher(
                  'weather',
                  '🌤️',
                  t('天気', 'Weather'),
                  presetApps('weather').length
                )}
                {renderPresetLauncher(
                  'daily',
                  '🛒',
                  t('日常', 'Daily'),
                  presetApps('daily').length
                )}
                {renderPresetLauncher(
                  'music',
                  '🎵',
                  t('音楽', 'Music'),
                  presetApps('music').length
                )}
                {renderPresetLauncher(
                  'google',
                  '⠿',
                  'Google',
                  presetApps('google').length
                )}
                {controls}
              </div>
              {openLauncher === 'folder' && folderPopup && renderGridPopup(
                folderPopup.title, folderPopup.items, launch, folderPopup.onHold, { appLabel, appGuide }, false,
                t('このフォルダにはまだアプリがありません。', 'There are no apps in this folder yet.')
              )}
              {openLauncher === 'unfiled' && unfiledPopup && renderGridPopup(
                unfiledPopup.title, unfiledPopup.items, launch, unfiledPopup.onHold, { appLabel, appGuide }
              )}
              {openLauncher === 'ai' && renderGridPopup(t('🤖 外部 AI サービス', '🤖 External AI services'), presetApps('ai'), launch, (app) => holdApp(app, 'ai'), { appLabel, appGuide })}
              {openLauncher === 'video' && renderGridPopup(t('🎬 映像サブスク', '🎬 Video subscriptions'), presetApps('video'), launch, (app) => holdApp(app, 'video'), { appLabel, appGuide })}
              {openLauncher === 'news' && renderGridPopup(t('📰 ニュース・読み物', '📰 News & reading'), presetApps('news'), launch, (app) => holdApp(app, 'news'), { appLabel, appGuide })}
              {openLauncher === 'books' && renderGridPopup(t('📚 書籍・電子書籍', '📚 Books & e-books'), presetApps('books'), launch, (app) => holdApp(app, 'books'), { appLabel, appGuide })}
              {openLauncher === 'radio' && renderGridPopup(t('📻 ラジオ・音声配信', '📻 Radio & audio'), presetApps('radio'), launch, (app) => holdApp(app, 'radio'), { appLabel, appGuide })}
              {openLauncher === 'transit' && renderGridPopup(t('🚆 乗り換え・地図', '🚆 Transit & maps'), presetApps('transit'), launch, (app) => holdApp(app, 'transit'), { appLabel, appGuide })}
              {openLauncher === 'weather' && renderGridPopup(t('🌤️ 天気・防災', '🌤️ Weather & safety'), presetApps('weather'), launch, (app) => holdApp(app, 'weather'), { appLabel, appGuide })}
              {openLauncher === 'daily' && renderGridPopup(t('🛒 買い物・日常ツール', '🛒 Shopping & everyday tools'), presetApps('daily'), launch, (app) => holdApp(app, 'daily'), { appLabel, appGuide })}
              {openLauncher === 'music' && renderGridPopup(t('🎵 音楽サブスク', '🎵 Music subscriptions'), presetApps('music'), launch, (app) => holdApp(app, 'music'), { appLabel, appGuide })}
              {openLauncher === 'google' &&
                renderGridPopup(t('Google サービス', 'Google services'), presetApps('google').filter((app) => [app.name, appLabel(app)].some((name) => name.toLowerCase().includes(googleSearch.trim().toLowerCase()))), launch, (app) => holdApp(app, 'google'), { appLabel, appGuide }, true)}
            </div>
          )}
        </RightPanelAppCatalog>

        {showTemplateModal && (
          <div
            className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-slate-950/65 px-2 py-4 backdrop-blur-sm sm:px-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setShowTemplateModal(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="workspace-templates-title"
              className="my-2 w-full max-w-3xl rounded-2xl border border-[#d6bb82]/70 bg-slate-950/95 p-4 text-slate-100 shadow-2xl shadow-black/50"
            >
              <header className="mb-4 flex items-center justify-between gap-3 border-b border-[#c7aa72]/35 pb-3">
                <h2 id="workspace-templates-title" className="font-bold">
                  📋 {t('テンプレート', 'Templates')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="rounded-xl border border-[#c7aa72]/55 bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
                >
                  {t('閉じる', 'Close')}
                </button>
              </header>
              <p className="mb-3 text-center text-sm text-slate-200">
                {t(
                  'お仕事も、暮らしも、1画面で完結',
                  'Work and everyday tasks in one place'
                )}
              </p>
              <div className="mb-3 flex flex-wrap justify-center gap-2">
                {presetCategoryTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={presetTab === tab.id}
                    onClick={() => setPresetTab(tab.id)}
                    className={`rounded-xl border border-[#c7aa72]/45 px-3 py-2 text-sm font-bold transition ${
                      presetTab === tab.id
                        ? 'bg-[#c7aa72] text-slate-950'
                        : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {activePresets.map((preset) => (
                  <button
                    key={t(preset.label, preset.labelEn)}
                    type="button"
                    onClick={() => {
                      applyPreset(preset.prompt);
                      setShowTemplateModal(false);
                    }}
                    className="flex min-h-24 flex-col justify-center gap-1 rounded-xl border border-[#c7aa72]/30 bg-slate-800/90 p-3 text-left transition hover:border-[#d6bb82] hover:bg-slate-700"
                  >
                    <span className="text-sm font-bold text-white">
                      {t(preset.label, preset.labelEn)}
                    </span>
                    <span className="text-xs text-slate-300">
                      {t(preset.desc, preset.descEn)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {showMemoModal && (
          <WorkspaceMemo
            language={language}
            onClose={() => setShowMemoModal(false)}
          />
        )}

        {/* APIキー設定パネル */}
        {showConnectionSettings && (
          <div
            className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-slate-950/65 px-2 py-4 backdrop-blur-sm sm:px-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setShowConnectionSettings(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="workspace-connection-title"
              className="my-2 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#d6bb82]/70 bg-slate-950/95 text-slate-100 shadow-2xl shadow-black/50"
            >
              <header className="flex items-center justify-between gap-3 border-b border-[#c7aa72]/35 px-4 py-3">
                <h2 id="workspace-connection-title" className="font-bold">
                  🔑 {t('接続設定', 'Connection settings')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowConnectionSettings(false)}
                  className="rounded-xl border border-[#c7aa72]/55 bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
                >
                  {t('閉じる', 'Close')}
                </button>
              </header>
              <div className="overflow-y-auto p-3">
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="font-bold text-xs text-slate-800">
                {t('APIキー・モデル設定（1つ入力でOK）', 'API keys and models (one key is enough)')}
              </div>
              <button
                type="button"
                onClick={() => setShowRawKeys((prev) => !prev)}
                className="px-2 py-0.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-[10px] font-bold text-slate-700 shrink-0"
              >
                {showRawKeys ? t('🙈 隠す', '🙈 Hide') : t('👁️ 表示', '👁️ Show')}
              </button>
            </div>

            <div className="space-y-1.5 p-2 bg-white rounded-xl border-2 border-emerald-300">
              <div className="font-bold text-emerald-700 text-[11px]">{t('★ ChatGPT 設定', '★ ChatGPT settings')}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div>
                  <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('ChatGPT APIキー', 'ChatGPT API key')}</label>
                  <input
                    type={showRawKeys ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={settings.chatgptKey}
                    onChange={(e) => setSettings({ ...settings, chatgptKey: e.target.value })}
                    onPaste={(e) => handleKeyPaste('chatgptKey', e)}
                    placeholder="sk-..."
                    className="w-full px-2 py-1 border rounded-lg font-mono text-[16px]"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('モデル選択', 'Choose a model')}</label>
                  <select
                    value={settings.chatgptModel}
                    onChange={(e) => setSettings({ ...settings, chatgptModel: e.target.value })}
                    className="w-full px-2 py-1 border rounded-lg bg-white text-[16px]"
                  >
                    <option value="gpt-4o">{t('gpt-4o（万能・画像読取OK）', 'gpt-4o (general purpose, supports images)')}</option>
                    <option value="gpt-4o-mini">{t('gpt-4o-mini（高速・低コスト）', 'gpt-4o-mini (fast and low-cost)')}</option>
                    <option value="gpt-4.1">{t('gpt-4.1（高精度・長文構成）', 'gpt-4.1 (precise, supports long text)')}</option>
                    <option value="gpt-4.1-mini">{t('gpt-4.1-mini（軽量高速）', 'gpt-4.1-mini (lightweight and fast)')}</option>
                    <option value="o3-mini">{t('o3-mini（推論・論理整理）', 'o3-mini (reasoning)')}</option>
                    <option value="o4-mini">{t('o4-mini（最新推論・画像OK）', 'o4-mini (reasoning, supports images)')}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">
                  {t('カスタムモデル名（任意）', 'Custom model name (optional)')}
                </label>
                <input
                  type="text"
                  value={settings.chatgptCustomModel}
                  onChange={(e) => setSettings({ ...settings, chatgptCustomModel: e.target.value })}
                  placeholder={t('例：gpt-5.4-pro（空欄なら上の選択を使用）', 'e.g. gpt-5.4-pro (optional)')}
                  className="w-full px-2 py-1 border rounded-lg text-[16px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
              <div>
                <label className="font-bold text-blue-700 block mb-0.5 text-[11px]">{t('Gemini APIキー（任意）', 'Gemini API key (optional)')}</label>
                <input
                  type={showRawKeys ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.geminiKey}
                  onChange={(e) => setSettings({ ...settings, geminiKey: e.target.value })}
                  onPaste={(e) => handleKeyPaste('geminiKey', e)}
                  placeholder="AIzaSy..."
                  className="w-full px-2 py-1 border rounded-lg font-mono text-[16px]"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('Gemini モデル', 'Gemini model')}</label>
                <select
                  value={settings.geminiModel}
                  onChange={(e) => setSettings({ ...settings, geminiModel: e.target.value })}
                  className="w-full px-2 py-1 border rounded-lg bg-white text-[16px]"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
              <div>
                <label className="font-bold text-teal-700 block mb-0.5 text-[11px]">{t('Perplexity APIキー（任意）', 'Perplexity API key (optional)')}</label>
                <input
                  type={showRawKeys ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.perplexityKey}
                  onChange={(e) => setSettings({ ...settings, perplexityKey: e.target.value })}
                  onPaste={(e) => handleKeyPaste('perplexityKey', e)}
                  placeholder="pplx-..."
                  className="w-full px-2 py-1 border rounded-lg font-mono text-[16px]"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('Perplexity モデル', 'Perplexity model')}</label>
                <select
                  value={settings.perplexityModel}
                  onChange={(e) => setSettings({ ...settings, perplexityModel: e.target.value })}
                  className="w-full px-2 py-1 border rounded-lg bg-white text-[16px]"
                >
                  <option value="sonar-pro">{t('sonar-pro（検索強化）', 'sonar-pro (advanced search)')}</option>
                  <option value="sonar">{t('sonar（高速検索）', 'sonar (fast search)')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
              <div>
                <label className="font-bold text-amber-700 block mb-0.5 text-[11px]">{t('Claude APIキー（任意）', 'Claude API key (optional)')}</label>
                <input
                  type={showRawKeys ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.claudeKey}
                  onChange={(e) => setSettings({ ...settings, claudeKey: e.target.value })}
                  onPaste={(e) => handleKeyPaste('claudeKey', e)}
                  placeholder="sk-ant-..."
                  className="w-full px-2 py-1 border rounded-lg font-mono text-[16px]"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('Claude モデル', 'Claude model')}</label>
                <select
                  value={settings.claudeModel}
                  onChange={(e) => setSettings({ ...settings, claudeModel: e.target.value })}
                  className="w-full px-2 py-1 border rounded-lg bg-white text-[16px]"
                >
                  <option value="claude-sonnet-4-5">claude-sonnet-4-5</option>
                  <option value="claude-opus-4-1">claude-opus-4-1</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
              <div>
                <label className="font-bold text-indigo-700 block mb-0.5 text-[11px]">{t('Copilot キー（任意）', 'Copilot key (optional)')}</label>
                <input
                  type={showRawKeys ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.copilotKey}
                  onChange={(e) => setSettings({ ...settings, copilotKey: e.target.value })}
                  onPaste={(e) => handleKeyPaste('copilotKey', e)}
                  placeholder={t('ghp_... または github_pat_...', 'ghp_... or github_pat_...')}
                  className="w-full px-2 py-1 border rounded-lg font-mono text-[16px]"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-0.5 text-[11px]">{t('Copilot モデル', 'Copilot model')}</label>
                <select
                  value={settings.copilotModel}
                  onChange={(e) => setSettings({ ...settings, copilotModel: e.target.value })}
                  className="w-full px-2 py-1 border rounded-lg bg-white text-[16px]"
                >
                  <option value="gpt-4o">gpt-4o</option>
                  <option value="gpt-4.1">gpt-4.1</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-0.5">
              {savedNotice && <span className="text-emerald-600 font-bold">{t('✓ 保存しました！', '✓ Saved')}</span>}
              <button
                type="button"
                onClick={handleSaveSettings}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                {t('設定を保存する', 'Save settings')}
              </button>
            </div>
          </div>
              </div>
            </section>
          </div>
        )}

        <div className="flex-1 px-2 py-2 space-y-2.5">
          {messages.map((m, i) => (
            <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              {m.role === 'assistant' && m.provider && (
                <span className="text-[10px] font-bold text-slate-400 mb-0.5 px-1 uppercase">
                  {m.provider} {m.model ? `(${m.model})` : ''}
                </span>
              )}
              {m.photo && (
                <img
                  src={m.photo}
                  alt={t('添付写真', 'Attached photo')}
                  className="max-h-36 rounded-xl mb-1 border border-slate-200 object-contain"
                />
              )}
              <div
                className={`rounded-2xl px-3 py-2 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-900 border border-slate-200'
                }`}
              >
                {m.text}
                {m.generatedImage && (
                  <div className="mt-2 space-y-1">
                    <img
                      src={m.generatedImage}
                      alt={t('生成画像', 'Generated image')}
                      className="max-h-72 rounded-xl border border-slate-300 bg-white object-contain"
                    />
                    <div>
                      <a
                        href={m.generatedImage}
                        download="ai-image.png"
                        className="inline-block text-[11px] font-bold text-blue-600 hover:underline"
                      >
                        {t('⬇ 画像を保存する (.png)', '⬇ Save image (.png)')}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {m.role === 'assistant' && m.text && (
                <div className="flex items-center gap-1 mt-1 px-0.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => copyReplyText(m.text, i)}
                    className="text-[10px] font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md border border-slate-200"
                  >
                    {copiedIndex === i ? t('✓ コピー済', '✓ Copied') : t('📋 コピー', '📋 Copy')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openGmailWithReply(m.text)}
                    className="text-[10px] font-bold text-rose-700 hover:text-rose-900 bg-rose-50 hover:bg-rose-100 px-2 py-0.5 rounded-md border border-rose-200"
                  >
                    ✉️ Gmail
                  </button>
                  <button
                    type="button"
                    onClick={() => openOutlookWithReply(m.text)}
                    className="text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md border border-blue-200"
                  >
                    📧 Outlook
                  </button>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="text-[11px] text-slate-400 animate-pulse">
              {loadingMode === 'image'
                ? t(`${provider.toUpperCase()} で画像を生成中（10〜20秒ほど）...`, `${provider.toUpperCase()} is generating an image…`)
                : t(`${provider.toUpperCase()} が考え中...`, `${provider.toUpperCase()} is thinking…`)}
            </div>
          )}

          {errorMsg && (
            <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-xl p-2">
              {errorMsg}
            </div>
          )}
        </div>

        <footer className="sticky bottom-0 z-30 mt-auto bg-transparent p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3">
          <div className="mx-auto w-full max-w-5xl space-y-2">
            {photo && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-xs text-amber-900 shadow-sm">
                <div className="flex items-center gap-2">
                  <img src={photo} alt={t('選択写真', 'Selected photo')} className="h-8 w-8 shrink-0 rounded border object-cover" />
                  <span className="text-[11px] font-medium text-amber-900">{t('写真を添付中', 'Photo attached')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="ml-2 shrink-0 font-bold text-amber-700 underline"
                >
                  {t('外す', 'Remove')}
                </button>
              </div>
            )}
            <textarea
              ref={inputRef}
              rows={3}
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  executeSend('chat');
                }
              }}
              aria-label={t('AIへのメッセージ', 'Message for AI')}
              placeholder={t(`${provider.toUpperCase()} に入力...`, `Message ${provider.toUpperCase()}…`)}
              className="min-h-[84px] max-h-[34dvh] w-full resize-y rounded-2xl border border-slate-300 bg-white px-3 py-2 text-[16px] leading-relaxed text-slate-950 shadow-inner outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-100">
                {t('📷 写真', '📷 Photo')}
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => executeSend('image')}
                  disabled={loading}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:bg-slate-400"
                >
                  {t('🎨 画像', '🎨 Image')}
                </button>
                <button
                  type="button"
                  onClick={() => executeSend('chat')}
                  disabled={loading}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:bg-slate-400"
                >
                  {t('送信', 'Send')}
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};