import type { AppPlatform } from '@/utils/catalogAvailability'

export type SaleSource = {
  name: string
  icon: string
  platform: AppPlatform
  url: string
  description: string
}

export const saleSources: SaleSource[] = [
  {
    name: 'APPLION（iPhoneセール速報）',
    icon: '🍎',
    platform: 'ios',
    url: 'https://applion.jp/iphone/news/sale/',
    description: '日本語で読めるiOSアプリの期間限定無料・値下げまとめ',
  },
  {
    name: 'APPLION（Androidセール速報）',
    icon: '🤖',
    platform: 'android',
    url: 'https://applion.jp/android/news/sale/',
    description: '日本語で読めるAndroidアプリの期間限定無料・割引情報',
  },
  {
    name: 'ゲムトク（PCゲーム最安値比較）',
    icon: '🎮',
    platform: 'pc',
    url: 'https://www.gemutoku.com/',
    description: 'Steam・Epic等のPCゲーム最新セールを日本語で最安値検索',
  },
  {
    name: 'Steamセール情報DB',
    icon: '🎮',
    platform: 'pc',
    url: 'https://steamsale.jp/',
    description: '日本語でSteamの割引率・セール対象・価格推移を一覧表示',
  },
  {
    name: '窓の杜（PCソフト・キャンペーン）',
    icon: '🪟',
    platform: 'pc',
    url: 'https://forest.watch.impress.co.jp/',
    description: 'Windows/Mac実用ソフトの最新キャンペーン・無料情報',
  },
  {
    name: 'AppSliced（iOS値下げ・無料化速報）',
    icon: '🍏',
    platform: 'ios',
    url: 'https://appsliced.co/apps?sort=latest&threshold=all&l=nav',
    description: 'App Storeの値下げ・期間限定無料をリアルタイム追跡',
  },
  {
    name: 'AppRaven（iOSセール・買い切り発掘）',
    icon: '🐦',
    platform: 'ios',
    url: 'https://appraven.net/',
    description: 'iOSアプリの価格推移と厳選セール一覧',
  },
  {
    name: 'TouchArcade（iOSゲームセール）',
    icon: '🕹️',
    platform: 'ios',
    url: 'https://toucharcade.com/',
    description: 'iPhone/iPadゲームの値下げ・新作ニュース',
  },
  {
    name: 'AppSales（Android期間限定無料・セール）',
    icon: '🏷️',
    platform: 'android',
    url: 'https://www.app-sales.net/',
    description: 'Google Playの有料アプリ無料化・割引を一覧表示',
  },
  {
    name: 'Google Play ストア（アプリ・セール）',
    icon: '▶️',
    platform: 'android',
    url: 'https://play.google.com/store/apps',
    description: 'Android公式ストアの注目・割引アプリ',
  },
  {
    name: 'SteamDB Sales（PCゲーム最安値・割引一覧）',
    icon: '📉',
    platform: 'pc',
    url: 'https://steamdb.info/sales/',
    description: 'PCゲームの割引率と過去最安値を一覧チェック',
  },
  {
    name: 'Epic Games Store（無料配布・セール）',
    icon: '🎁',
    platform: 'pc',
    url: 'https://store.epicgames.com/ja/free-games',
    description: '毎週更新のPC無料配布・大型セール公式ページ',
  },
  {
    name: 'IsThereAnyDeal（PCストア横断最安値）',
    icon: '🔎',
    platform: 'pc',
    url: 'https://isthereanydeal.com/',
    description: 'Steam・Epic・GOG等の複数PCストア横断セール検索',
  },
  {
    name: 'Humble Bundle（PCソフト・ゲーム束）',
    icon: '📦',
    platform: 'pc',
    url: 'https://www.humblebundle.com/',
    description: 'PCソフトやゲームをまとめてお得に買える定番バンドル',
  },
]
