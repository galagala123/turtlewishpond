import * as THREE from 'three'
import frameMeta from '../../assets/generated/turtle/frames.json'

// 只从 generated 目录取图；废弃素材目录在 vite 配置里被拦截
const frameUrls = import.meta.glob('../../assets/generated/turtle/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const themeUrls = import.meta.glob('../../assets/generated/themes/*/*.{webp,jpg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const themeMetas = import.meta.glob('../../assets/generated/themes/*/meta.json', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, { file: string; aspect: number; postRatio?: number }>
>

/** 各主题通用的图片用途，见 tools/prepare_scene_assets.py */
export type SceneImageName =
  | 'background'
  | 'centerpiece'
  | 'railing'
  | 'tree'
  | 'tall_plant'
  | 'bush'
  | 'ground_light'
  | 'hanging_light'
  | 'water_flower'
  | 'floating_leaf'
  | 'T-paving'
  | 'T-stone'
  | 'T-grass'
  | 'T-water'
  | 'T-caustics'
  | 'ripple'

export interface SceneImage {
  tex: THREE.Texture
  aspect: number
  /** 仅栏杆：左侧望柱占整段宽度的比例 */
  postRatio?: number
}

function metaOf(theme: string) {
  return Object.entries(themeMetas).find(([k]) => k.includes(`/themes/${theme}/`))?.[1] ?? {}
}

export type AnimName = 'idle' | 'walk' | 'toss' | 'wish' | 'sit'

export interface GameTextures {
  turtle: Record<AnimName, THREE.Texture[]>
  /** 序列帧锚点（脚底中心）在帧内的归一化位置，原点在左上 */
  turtleAnchor: { x: number; y: number }
  /** 帧宽高比 */
  turtleAspect: number
  shadow: THREE.Texture
  glow: THREE.Texture
  /** 当前主题的生图素材，缺的用 garden 的同名图代替 */
  scene: Record<SceneImageName, SceneImage>
}

function urlFor(file: string): string {
  const key = Object.keys(frameUrls).find((k) => k.endsWith('/' + file))
  if (!key) throw new Error(`Missing sprite frame ${file}; run tools/slice_sprites.py`)
  return frameUrls[key]
}

/** 可复现的伪随机，保证每个玩家看到的场景细节一样 */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function canvasTexture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function radial(size: number, stops: [number, string][]): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  return canvasTexture(c)
}

export async function loadTextures(theme: string): Promise<GameTextures> {
  const loader = new THREE.TextureLoader()
  const anims = frameMeta.animations as Record<AnimName, string[]>
  const turtle = {} as Record<AnimName, THREE.Texture[]>
  for (const [name, files] of Object.entries(anims) as [AnimName, string[]][]) {
    turtle[name] = await Promise.all(
      files.map(async (f) => {
        const t = await loader.loadAsync(urlFor(f))
        t.colorSpace = THREE.SRGBColorSpace
        return t
      }),
    )
  }
  const scene = {} as Record<SceneImageName, SceneImage>
  const own = metaOf(theme)
  const fallback = metaOf('garden')
  const names = new Set([...Object.keys(fallback), ...Object.keys(own)]) as Set<SceneImageName>
  await Promise.all(
    [...names].map(async (name) => {
      const from = name in own ? theme : 'garden'
      const m = (name in own ? own : fallback)[name]
      const key = Object.keys(themeUrls).find((k) => k.endsWith(`/themes/${from}/${m.file}`))
      if (!key) throw new Error(`Missing scene asset ${from}/${m.file}; run tools/prepare_scene_assets.py`)
      const tex = await loader.loadAsync(themeUrls[key])
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      scene[name] = { tex, aspect: m.aspect, postRatio: m.postRatio }
    }),
  )
  const [fw, fh] = frameMeta.frameSize
  const [ax, ay] = frameMeta.anchor
  return {
    turtle,
    turtleAnchor: { x: ax / fw, y: ay / fh },
    turtleAspect: fw / fh,
    // C-02 角色阴影占位
    shadow: radial(64, [
      [0, 'rgba(40,20,10,0.55)'],
      [0.6, 'rgba(40,20,10,0.25)'],
      [1, 'rgba(40,20,10,0)'],
    ]),
    glow: radial(128, [
      [0, 'rgba(255,240,170,1)'],
      [0.35, 'rgba(255,205,90,0.6)'],
      [1, 'rgba(255,170,40,0)'],
    ]),
    scene,
  }
}
