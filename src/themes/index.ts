/**
 * 场景主题。所有主题共用同一套布局（广场、池塘、拱桥、对岸），只换图片、颜色和文案。
 *
 * 图片放在 assets/source/themes/<id>/，按用途命名（background、centerpiece、railing……），
 * 运行 tools/prepare_scene_assets.py 生成到 assets/generated/themes/<id>/。
 * 主题缺哪张图就用 garden 的同名图代替；连远景图都没有的主题视为未就绪，自动退回 garden。
 *
 * 所有文案只用英文，且保持世俗化：不出现宗教建筑、神像、宗教符号。
 */
import type { RegionCode } from '../config/region'
import type { Blessing } from '../content/blessings'
import { isThemeId, parseRoomId, type ThemeId } from './ids'

export type { ThemeId } from './ids'

export interface Theme {
  id: ThemeId
  /** 关于页、房间名里显示的主题名 */
  name: string
  /** 中心雕像的称呼，用在关于页 */
  centerpieceName: string
  /** 中心雕像立牌高度（米） */
  centerpieceHeight: number
  /** 投中时的光晕位置：画中归一化坐标（原点左下）与半径（米） */
  glowSpots: [u: number, v: number, r: number][]
  /** 远景画底部埋到地面以下的比例：画里自带的水面、近处池岸这部分不显示，让画里的地面接在对岸平台上 */
  backdropSink: number
  /** 水面颜色往这个颜色偏（amount 0..1）；不设则用贴图原色 */
  waterTint?: { color: number; amount: number }
  /** 落地灯立牌高度（米） */
  groundLightHeight: number
  /** 远景画上需要叠字的牌匾；没有牌匾的主题为 null。u、v 是牌匾中心在画中的归一化位置（原点左上） */
  plaque: { text: string; u: number; v: number; w: number; h: number } | null
  sky: { top: number; horizon: number; fog: number }
  /** 灯杆颜色 */
  poleColor: number
  /** 只在这个主题里出现的祝福卡 */
  blessings: Blessing[]
  /** 这些地区的玩家第一次进入时，默认进这个主题的池塘 */
  regions: RegionCode[]
}

export const THEMES: Record<ThemeId, Theme> = {
  garden: {
    id: 'garden',
    name: 'Garden Pond',
    centerpieceName: 'the stone dragon turtle',
    centerpieceHeight: 5.2,
    glowSpots: [
      [0.27, 0.72, 1.6],
      [0.62, 0.62, 2.6],
    ],
    backdropSink: 0.16,
    groundLightHeight: 1.9,
    plaque: null,
    waterTint: { color: 0x5cbaac, amount: 0.28 },
    sky: { top: 0xe8bccb, horizon: 0xffd3b0, fog: 0xeecfbb },
    poleColor: 0x5a3020,
    blessings: [
      { title: 'Koi luck', text: 'A koi just swam past you. Some of its luck rubbed off.' },
      { title: 'Moon gate', text: "Step through, and there's a new view waiting." },
      { title: 'Like bamboo', text: 'Grow a little taller, one section at a time.' },
      { title: 'Wind chimes', text: "Listen, the chimes are ringing. They're cheering you on." },
    ],
    regions: ['CN', 'JP', 'KR', 'DEFAULT'],
  },
  fountain: {
    id: 'fountain',
    name: 'Fountain Plaza',
    centerpieceName: 'the golden turtle fountain',
    centerpieceHeight: 4.6,
    // 金色小龟的头和龟壳
    glowSpots: [
      [0.4, 0.9, 1.4],
      [0.58, 0.82, 2.2],
    ],
    backdropSink: 0.16,
    waterTint: { color: 0x58bfc9, amount: 0.4 },
    groundLightHeight: 3.4,
    plaque: null,
    sky: { top: 0xb297d7, horizon: 0xffc396, fog: 0xe7bba9 },
    poleColor: 0x2e2a28,
    blessings: [
      { title: 'Café terrace', text: 'Save a little time today for a slow coffee in the sun.' },
      { title: 'Lavender breeze', text: 'Take a deep breath. Calm is closer than it seems.' },
      { title: 'Cobblestones', text: 'Every step along the way is part of the story.' },
      { title: 'String lights', text: 'When evening comes, the little lights will guide you home.' },
    ],
    regions: ['US', 'EU', 'BR'],
  },
  tropical: {
    id: 'tropical',
    name: 'Tropical Garden',
    centerpieceName: 'the jade turtle statue',
    centerpieceHeight: 5,
    // 玉龟的头和龟壳
    glowSpots: [
      [0.33, 0.66, 1.6],
      [0.62, 0.68, 2.6],
    ],
    backdropSink: 0.16,
    waterTint: { color: 0x1a9cbd, amount: 0.65 },
    groundLightHeight: 1.6,
    plaque: null,
    sky: { top: 0x243787, horizon: 0x6194be, fog: 0x597b9c },
    poleColor: 0x6b4a2a,
    blessings: [
      { title: 'Orchid', text: 'Like an orchid, you bloom beautifully in your own time.' },
      { title: 'Warm rain', text: 'After the rain comes the brightest green.' },
      { title: 'Frangipani', text: 'A sweet surprise is drifting your way.' },
      { title: 'Hornbill', text: 'Fly high today. The view up there is wonderful.' },
    ],
    regions: ['SG', 'MY', 'TH'],
  },
}

const metas = import.meta.glob('../../assets/generated/themes/*/meta.json', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, unknown>
>

/** 有远景图才算就绪 */
export function isThemeReady(id: ThemeId): boolean {
  const m = Object.entries(metas).find(([k]) => k.includes(`/themes/${id}/`))?.[1]
  return !!m && 'background' in m
}

/** 房间 ID 形如 garden-1、fountain-3；不合法时按 garden 处理 */
export function themeOfRoom(roomId: string): ThemeId {
  return parseRoomId(roomId)?.theme ?? 'garden'
}

/** 地区的默认主题；该主题素材还没就绪时用 garden，避免开出一批看起来一样的房间 */
export function defaultThemeFor(region: RegionCode): ThemeId {
  const hit = (Object.values(THEMES) as Theme[]).find((t) => t.regions.includes(region))
  return hit && isThemeReady(hit.id) ? hit.id : 'garden'
}

/** 素材已就绪、可以在房间列表里展示的主题 */
export function readyThemes(): Theme[] {
  return (Object.values(THEMES) as Theme[]).filter((t) => isThemeReady(t.id))
}

/** 决定实际使用的主题：URL ?theme= 优先，其次房间名；未就绪的主题退回 garden */
export function resolveTheme(roomId: string): Theme {
  const forced = new URLSearchParams(location.search).get('theme') ?? ''
  const id = isThemeId(forced) ? forced : themeOfRoom(roomId)
  return THEMES[isThemeReady(id) ? id : 'garden']
}
