/**
 * 场景：生图素材 + 少量程序几何体混合搭建（2.5D）。
 *
 * - 远景（许愿亭、月洞门、樱花、竹林、远山）是一整张画，立在池塘后岸；
 * - 赑屃、植物、灯笼是始终朝向镜头的立牌（billboard）；
 * - 栏杆是一段段贴图面片，荷叶是平铺在水面的贴图面片；
 * - 地面、水面、池壁、锦鲤、花瓣、灯杆是程序生成的 3D 物体。
 *
 * 坐标：x 向右，y 向上，z 向镜头。前岸栏杆在 z = 0，池塘在 -pondDepth < z < 0，
 * 广场在 z > 0，对岸平台在 z < -pondDepth，远景画立在平台后面。拱桥跨池连接两岸。
 */
import * as THREE from 'three'
import { GAME } from '../config/game'
import { canvasTexture, type GameTextures, type SceneImage, seeded } from './assets'
import { yBillboard } from './billboard'
import { groundY } from './terrain'
import type { Theme } from '../themes'
import { UI_FONT } from './label'
import { ATMOSPHERES } from '../themes/atmosphere'
import { Atmosphere } from './atmosphere'

const S = GAME.scene
const HW = S.halfWidth
const PD = S.pondDepth
/** 对岸平台最远处，远景画立在这里 */
const BACK_Z = -(S.pondDepth + S.farDepth)
const BR = S.bridge
/** 栏杆在桥头处留出的缺口半宽 */
const GAP = BR.width / 2 + 0.25

export interface Environment {
  root: THREE.Group
  /** 桥面网格，点击拾取用 */
  bridgeDeck: THREE.Mesh
  /** 赑屃头部位置，镜头空闲时看这里 */
  bixiFocus: THREE.Vector3
  update(dtMs: number): void
  /** 投中：赑屃发金光 */
  glow(): void
  setReducedMotion(reduced: boolean): void
}

// ---------------- 通用 ----------------

function tiled(img: SceneImage, metersWide: number, areaW: number, areaH: number): THREE.Texture {
  const t = img.tex.clone()
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(areaW / metersWide, areaH / (metersWide / img.aspect))
  t.needsUpdate = true
  return t
}

/** 立牌：底边中点为锚点，绕竖轴转向镜头 */
function billboard(img: SceneImage, height: number, opts: { flip?: boolean; castShadow?: boolean } = {}): THREE.Mesh {
  return yBillboard(img.tex, img.aspect, height, opts)
}

/** 竖直贴图面片（不随镜头转），用于远景和栏杆；原点在底边中点 */
function panel(
  img: SceneImage,
  width: number,
  height: number,
  opts: { u0?: number; u1?: number; fog?: boolean; flip?: boolean; cutout?: boolean; frontOnly?: boolean } = {},
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height)
  geo.translate(0, height / 2, 0)
  const { u0 = 0, u1 = 1 } = opts
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i) === 0 ? u0 : u1
    if (opts.flip) u = u0 + u1 - u
    uv.setX(i, u)
  }
  const mat = new THREE.MeshBasicMaterial({
    map: img.tex,
    fog: opts.fog ?? true,
    side: opts.frontOnly ? THREE.FrontSide : THREE.DoubleSide,
    alphaTest: opts.cutout ? 0.5 : 0,
  })
  if (opts.cutout) mat.alphaToCoverage = true
  return new THREE.Mesh(geo, mat)
}

// ---------------- 天空 ----------------

function makeSky(sunDir: THREE.Vector3, theme: Theme): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(theme.sky.top) },
      uHorizon: { value: new THREE.Color(theme.sky.horizon) },
      uSun: { value: sunDir },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.6));
        float s = max(dot(normalize(vDir), normalize(uSun)), 0.0);
        col += vec3(1.0, 0.75, 0.45) * (pow(s, 12.0) * 0.5);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), m)
}

// ---------------- 远景画 ----------------

function makeBackdrop(tex: GameTextures, theme: Theme): THREE.Group {
  const g = new THREE.Group()
  const img = tex.scene['background']
  // 埋得越深，画要越大，露在地面以上的部分才和 garden 一样高，不会露出天空底色
  const W = (36 * (1 - 0.044)) / (1 - theme.backdropSink)
  const H = W / img.aspect
  // 画面底部 backdropSink 这部分（画里的水面、近处池岸）埋到地面以下，让画里的地面正好接在对岸平台上。
  // 整幅画以底边为轴向后仰一些：镜头是俯视的，竖直的画只能看到下半截。
  // 按仰角换算底边位置，保证"接地线"刚好落在 y=0、z=BACK_Z
  const tilt = 0.32
  const sink = H * theme.backdropSink
  g.position.set(0, -sink * Math.cos(tilt), BACK_Z + sink * Math.sin(tilt))
  g.rotation.x = -tilt
  // 只画正面：在对岸时镜头会退到画的后面回头看池塘，这时画自动不显示
  const center = panel(img, W, H, { fog: false, frontOnly: true })
  g.add(center)
  // Side extensions only reuse the outer foliage/architecture, never mirror central landmarks or the moon.
  for (const side of [-1, 1]) {
    const fraction = 0.24
    const extensionWidth = W * fraction
    for (let i = 0; i < 3; i++) {
      const m = panel(img, extensionWidth, H, {
        fog: false, frontOnly: true, flip: i % 2 === 0,
        u0: side < 0 ? 0 : 1 - fraction,
        u1: side < 0 ? fraction : 1,
      })
      m.position.x = side * (W / 2 + extensionWidth * (i + 0.5))
      g.add(m)
    }
  }

  // 远景画里的牌匾是空白的，按主题叠字
  const P = theme.plaque
  if (P) {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 180
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#f3d08a'
    ctx.shadowColor = 'rgba(255,200,120,0.6)'
    ctx.shadowBlur = 12
    ctx.font = `64px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(P.text, 256, 96)
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(W * P.w, H * P.h),
      new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, fog: false, depthWrite: false }),
    )
    plaque.position.set(-W / 2 + W * P.u, H * (1 - P.v), 0.02)
    g.add(plaque)
  }
  return g
}

// ---------------- 地面与池塘 ----------------

function makeGround(tex: GameTextures): THREE.Group {
  const g = new THREE.Group()

  // 草地：大平面挖掉池塘
  const shape = new THREE.Shape()
  shape.moveTo(-80, -40).lineTo(80, -40).lineTo(80, 60).lineTo(-80, 60).lineTo(-80, -40)
  const hole = new THREE.Path()
  hole.moveTo(-HW - 0.5, 0).lineTo(HW + 0.5, 0).lineTo(HW + 0.5, PD).lineTo(-HW - 0.5, PD).lineTo(-HW - 0.5, 0)
  shape.holes.push(hole)
  // ShapeGeometry 的 uv 就是坐标本身，按每 4 米重复一次
  const grassTex = tex.scene['T-grass'].tex.clone()
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping
  grassTex.repeat.set(1 / 4, 1 / 4)
  grassTex.needsUpdate = true
  const grass = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }))
  // ShapeGeometry 在 xy 平面，绕 x 轴转 -90° 铺到地面；shape 的 y 对应 -z
  grass.rotation.x = -Math.PI / 2
  grass.position.y = -0.02
  grass.receiveShadow = true
  g.add(grass)

  // 两岸石板：一张贴图约 3.6 米宽
  const paving = (depth: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(HW * 2, depth),
      new THREE.MeshStandardMaterial({ map: tiled(tex.scene['T-paving'], 3.6, HW * 2, depth), roughness: 0.85 }),
    )
    m.rotation.x = -Math.PI / 2
    m.position.set(0, 0, z)
    m.receiveShadow = true
    g.add(m)
  }
  paving(S.plazaDepth, S.plazaDepth / 2)
  paving(S.farDepth, -PD - S.farDepth / 2)

  // 池底与池壁（汉白玉）
  const depth = -S.pondFloorY
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, PD), new THREE.MeshStandardMaterial({ color: 0x2f4a40, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, S.pondFloorY, -PD / 2)
  g.add(floor)
  const marble = (w: number, h: number) =>
    new THREE.MeshStandardMaterial({ map: tiled(tex.scene['T-stone'], 2.4, w, h), roughness: 0.6 })
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, depth, PD), marble(PD, depth))
    wall.position.set(side * (HW + 0.25), S.pondFloorY / 2, -PD / 2)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, PD + 1.6), marble(PD, 0.8))
    cap.position.set(side * (HW + 0.3), 0.02, -PD / 2)
    cap.receiveShadow = true
    g.add(wall, cap)
  }
  // 两岸栏杆脚下的压顶石，在桥口处断开，否则会横在桥头挡路，背光面看起来是一块黑板
  const x0 = -HW - 0.7
  const x1 = HW + 0.7
  for (const z of [-0.25, -PD + 0.25]) {
    for (const [a, b] of [
      [x0, BR.x - BR.width / 2],
      [BR.x + BR.width / 2, x1],
    ]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.3, 0.8), marble(b - a, 0.8))
      curb.position.set((a + b) / 2, -0.01, z)
      curb.receiveShadow = true
      curb.castShadow = true
      g.add(curb)
    }
  }
  return g
}

function makeWater(sunDir: THREE.Vector3, tex: GameTextures, theme: Theme): { mesh: THREE.Mesh; uniforms: { uTime: { value: number } } } {
  const look = ATMOSPHERES[theme.id]
  const repeat = (t: THREE.Texture) => {
    const c = t.clone()
    c.wrapS = c.wrapT = THREE.RepeatWrapping
    c.needsUpdate = true
    return c
  }
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir },
    uWater: { value: repeat(tex.scene['T-water'].tex) },
    uCaustics: { value: repeat(tex.scene['T-caustics'].tex) },
    uSky: { value: new THREE.Color(look.waterReflection) },
    uGlow: { value: look.waterGlow },
    uTint: { value: new THREE.Color(theme.waterTint?.color ?? 0xffffff) },
    uTintAmt: { value: theme.waterTint?.amount ?? 0 },
  }
  const m = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime; varying vec3 vWorld; varying vec3 vNormal;
      float wave(vec2 p){ return sin(p.x*1.3+uTime*1.1)*0.02 + sin(p.y*1.7-uTime*0.9)*0.015 + sin((p.x+p.y)*2.6+uTime*1.7)*0.008; }
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = wave(wp.xz);
        float e = 0.05;
        float dx = (wave(wp.xz + vec2(e, 0.0)) - h) / e;
        float dz = (wave(wp.xz + vec2(0.0, e)) - h) / e;
        wp.y += h;
        vNormal = normalize(vec3(-dx, 1.0, -dz));
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    // 水面：两层底色贴图反向缓慢流动 → 叠两层错开的光纹取较小值，形成闪动的水光 → 菲涅尔反射天色 → 日光高光
    fragmentShader: `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSky;
      uniform sampler2D uWater; uniform sampler2D uCaustics; uniform vec3 uTint; uniform float uTintAmt; uniform float uGlow;
      varying vec3 vWorld; varying vec3 vNormal;
      void main(){
        vec2 p = vWorld.xz;
        vec2 bend = vNormal.xz * 0.6;
        vec3 a = texture2D(uWater, p / 4.5 + vec2(0.012, 0.006) * uTime + bend).rgb;
        vec3 b = texture2D(uWater, p / 7.0 - vec2(0.008, 0.011) * uTime - bend).rgb;
        vec3 col = mix(a, b, 0.45);
        float c1 = texture2D(uCaustics, p / 5.0 + vec2(0.03, 0.02) * uTime).r;
        float c2 = texture2D(uCaustics, p / 6.5 - vec2(0.025, 0.035) * uTime).r;
        col += vec3(1.0, 0.93, 0.75) * min(c1, c2) * 0.5;

        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(vNormal, V), 0.0), 3.0);
        // 镜头视角很低，菲涅尔几乎处处接近 1，天色只少量混入，否则贴图会被冲淡
        col = mix(col, uSky, 0.04 + 0.14 * fres);
        col = (col - 0.5) * 1.15 + 0.5;
        // 主题水色：贴图太接近草地颜色时往青绿色偏一点
        col = mix(col, col * 0.55 + uTint * 0.6, uTintAmt);
        float shimmer = pow(min(c1, c2), 2.0);
        col += uTint * shimmer * uGlow;
        vec3 R = reflect(-V, vNormal);
        col += vec3(1.0, 0.85, 0.6) * pow(max(dot(R, normalize(uSunDir)), 0.0), 120.0) * 0.6;
        gl_FragColor = vec4(col, 0.86 + 0.12 * fres);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, PD, 96, 40), m)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, S.waterY, -PD / 2)
  mesh.renderOrder = 1
  return { mesh, uniforms }
}

// ---------------- 栏杆：贴图面片拼接 ----------------

function makeBalustrade(tex: GameTextures): THREE.Group {
  const g = new THREE.Group()
  const img = tex.scene['railing']
  const post = img.postRatio ?? 0.15

  /** 在 [a, b] 之间铺一段栏杆：若干段"望柱 + 栏板"，末尾补一根望柱 */
  const run = (a: number, b: number, z: number) => {
    const bays = Math.max(1, Math.round((b - a) / S.railSpacing))
    const bayW = (b - a) / (bays + post)
    const H = bayW / img.aspect
    for (let i = 0; i < bays; i++) {
      const m = panel(img, bayW, H, { cutout: true })
      m.position.set(a + bayW * (i + 0.5), 0.14, z)
      m.castShadow = true
      g.add(m)
    }
    const end = panel(img, bayW * post, H, { cutout: true, u0: 0, u1: post })
    end.position.set(b - (bayW * post) / 2, 0.14, z)
    end.castShadow = true
    g.add(end)
  }
  // 两岸都在桥头处断开
  for (const z of [-0.25, -PD + 0.25]) {
    run(-HW, BR.x - GAP, z)
    run(BR.x + GAP, HW, z)
  }
  return g
}

// ---------------- 拱桥 ----------------

/** 汉白玉拱桥：侧面轮廓挤出成桥身，下方开一个半圆桥洞；两侧是带望柱的护栏 */
function makeBridge(tex: GameTextures): { group: THREE.Group; deck: THREE.Mesh } {
  const g = new THREE.Group()
  const L = PD
  const steps = 40
  const deckY = (t: number) => groundY(BR.x, -t)
  const marbleTex = tiled(tex.scene['T-stone'], 2.4, L, 2)
  const marble = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.55 })

  // 桥身：在 (沿桥长度 s, 高度 y) 平面画轮廓，沿 x 方向挤出桥宽
  const body = new THREE.Shape()
  body.moveTo(0, S.pondFloorY)
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * L
    body.lineTo(t, deckY(t))
  }
  body.lineTo(L, S.pondFloorY)
  // 桥洞
  // 桥洞顶部要比桥面低一截，否则轮廓自相交，桥面中间会出现一块黑色
  const archR = (BR.rise - S.pondFloorY) * 0.72
  body.lineTo(L / 2 + archR, S.pondFloorY)
  body.absarc(L / 2, S.pondFloorY, archR, 0, Math.PI, false)
  body.lineTo(0, S.pondFloorY)
  const bodyGeo = new THREE.ExtrudeGeometry(body, { depth: BR.width, bevelEnabled: false, curveSegments: 32 })
  const bodyMesh = new THREE.Mesh(bodyGeo, marble)
  // 轮廓的 x 是沿桥方向，对应世界 -z；挤出方向 z 对应世界 x
  bodyMesh.rotation.y = Math.PI / 2
  bodyMesh.position.set(BR.x - BR.width / 2, 0, 0)
  bodyMesh.castShadow = bodyMesh.receiveShadow = true
  g.add(bodyMesh)

  // 桥面铺石板
  const deckGeo = new THREE.PlaneGeometry(BR.width - 0.1, L, 1, steps)
  const pos = deckGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    // 平面原来的 +y 映射到 -z，这样三角形朝上（点击拾取和光照都要求正面朝上）
    const z = -pos.getY(i) - L / 2
    pos.setXYZ(i, pos.getX(i), deckY(-z) + 0.01, z)
  }
  deckGeo.computeVertexNormals()
  const deck = new THREE.Mesh(
    deckGeo,
    new THREE.MeshStandardMaterial({ map: tiled(tex.scene['T-paving'], 2.4, BR.width, L), roughness: 0.85 }),
  )
  deck.position.x = BR.x
  deck.receiveShadow = true
  g.add(deck)

  // 护栏：两侧沿拱线排列的矮墙 + 望柱
  for (const side of [-1, 1]) {
    const x = BR.x + side * (BR.width / 2 - 0.09)
    const wall = new THREE.Shape()
    wall.moveTo(0, deckY(0))
    for (let i = 0; i <= steps; i++) wall.lineTo((i / steps) * L, deckY((i / steps) * L) + 0.55)
    for (let i = steps; i >= 0; i--) wall.lineTo((i / steps) * L, deckY((i / steps) * L))
    const wallMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.16, bevelEnabled: false }), marble)
    wallMesh.rotation.y = Math.PI / 2
    wallMesh.position.set(x - 0.08, 0, 0)
    wallMesh.castShadow = true
    g.add(wallMesh)
    for (let t = 0; t <= L + 0.01; t += L / 8) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 0.22), marble)
      p.position.set(x, deckY(t) + 0.37, -t)
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), marble)
      bud.scale.y = 1.3
      bud.position.set(x, deckY(t) + 0.85, -t)
      p.castShadow = true
      g.add(p, bud)
    }
  }
  return { group: g, deck }
}

// ---------------- 赑屃 ----------------

function makeCenterpiece(tex: GameTextures, theme: Theme) {
  const g = new THREE.Group()
  const img = tex.scene['centerpiece']
  const H = theme.centerpieceHeight
  const W = H * img.aspect
  g.add(billboard(img, H))

  // 投中时叠一层同图的加色光，整只赑屃泛金光
  const overlay = billboard(img, H)
  const overlayMat = new THREE.MeshBasicMaterial({
    map: img.tex,
    color: 0xffb54a,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  overlay.material = overlayMat
  overlay.renderOrder = 3
  g.add(overlay)

  // 头部与龟壳上的光晕（位置为画中归一化坐标，原点左下）
  const halos: THREE.Sprite[] = []
  for (const [u, v, r] of theme.glowSpots) {
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex.glow, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }),
    )
    halo.position.set((u - 0.5) * W, v * H, 0.3)
    halo.scale.setScalar(r)
    halo.renderOrder = 4
    halos.push(halo)
    g.add(halo)
  }
  return { group: g, overlayMat, halos, focus: new THREE.Vector3((theme.glowSpots[0][0] - 0.5) * W, theme.glowSpots[0][1] * H, 0) }
}

// ---------------- 植物与道具 ----------------

function makeProps(tex: GameTextures, theme: Theme): { group: THREE.Group; lanterns: THREE.Mesh[] } {
  const g = new THREE.Group()
  const rand = seeded(2026)
  const sc = tex.scene

  const place = (img: SceneImage, h: number, x: number, z: number) => {
    const s = billboard(img, h * (0.9 + rand() * 0.2), { flip: rand() < 0.5, castShadow: h > 3 })
    s.position.set(x, 0, z)
    g.add(s)
  }

  // 池塘两侧岸上：樱花与竹林
  place(sc['tree'], 7.5, -20, -9)
  place(sc['tree'], 6.5, 20.5, -4)
  place(sc['tree'], 5.5, -21.5, 9)
  place(sc['tall_plant'], 8, -19.5, -14.5)
  place(sc['tall_plant'], 7, -22.5, -1)
  place(sc['tall_plant'], 8, 19.5, -13.5)
  place(sc['tall_plant'], 7, 22.5, 7)
  // 池边花丛
  for (let z = -2; z > BACK_Z; z -= 2.6) {
    place(sc['bush'], 1.2, -17.6 - rand() * 0.6, z)
    place(sc['bush'], 1.2, 17.6 + rand() * 0.6, z)
  }
  // 广场三面围一圈花丛
  for (let z = 1.6; z < S.plazaDepth; z += 2.3) {
    place(sc['bush'], 1.05, -HW - 1.1, z)
    place(sc['bush'], 1.05, HW + 1.1, z)
  }
  for (let x = -HW - 1; x <= HW + 1; x += 2.3) place(sc['bush'], 1.05, x, S.plazaDepth + 0.9)

  // 对岸平台后沿一排花丛，挡住远景画的下沿
  for (let x = -HW - 1; x <= HW + 1; x += 2.1) place(sc['bush'], 1.0, x, BACK_Z + 0.3)

  // 石灯笼：广场四角外侧、对岸平台两端
  for (const [x, z] of [
    [-HW - 1.4, 0.8],
    [HW + 1.4, 0.8],
    [-HW - 1.4, S.plazaDepth - 0.5],
    [HW + 1.4, S.plazaDepth - 0.5],
    [-HW + 0.6, BACK_Z + 1.2],
    [HW - 0.6, BACK_Z + 1.2],
  ]) {
    const s = billboard(sc['ground_light'], theme.groundLightHeight)
    s.position.set(x, 0, z)
    const light = new THREE.PointLight(0xffb060, 4, 6, 1.6)
    light.position.set(x, 1.3, z + 0.3)
    g.add(s, light)
  }

  // 广场后排的灯杆，挂红灯笼
  const lanterns: THREE.Mesh[] = []
  const poleMat = new THREE.MeshStandardMaterial({ color: theme.poleColor, roughness: 0.8 })
  // 灯杆立在广场左右两侧、灯笼朝广场内挑出；不放在广场后排，否则会挡在跟随镜头前面
  for (const side of [-1, 1]) {
    for (const z of [3, 7.5]) {
      const x = side * (S.halfWidth + 0.5)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3, 10), poleMat)
      pole.position.set(x, 1.5, z)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), poleMat)
      arm.position.set(x - side * 0.4, 2.95, z)
      pole.castShadow = arm.castShadow = true
      const lantern = billboard(sc['hanging_light'], 0.85)
      lantern.position.set(x - side * 0.75, 2.05, z)
      lanterns.push(lantern)
      const light = new THREE.PointLight(0xff8a40, 5, 7, 1.6)
      light.position.set(x - side * 0.75, 2.3, z)
      g.add(pole, arm, lantern, light)
    }
  }
  return { group: g, lanterns }
}

function makeWaterPlants(tex: GameTextures): THREE.Group {
  const g = new THREE.Group()
  const rand = seeded(5)
  const I = S.island
  // 避开赑屃、两侧投币瞄准区（免得挡住水花）和拱桥
  const aims = [I.y + GAME.toss.aimGap, I.y - GAME.toss.aimGap]
  const ok = (x: number, z: number, margin: number) =>
    Math.hypot(x - I.x, z - I.y) > I.radius + margin &&
    aims.every((ay) => Math.hypot(x - I.x, (z - ay) * 1.4) > 3.2) &&
    Math.abs(x - BR.x) > BR.width / 2 + 1

  // 荷叶：俯视贴图平铺在水面
  const pad = tex.scene['floating_leaf']
  const padMat = new THREE.MeshLambertMaterial({ map: pad.tex, alphaTest: 0.5, side: THREE.DoubleSide })
  padMat.alphaToCoverage = true
  let n = 0
  while (n < 18) {
    const x = (rand() - 0.5) * (HW * 2 - 2)
    const z = -1.2 - rand() * (PD - 2.4)
    if (!ok(x, z, 0.6)) continue
    n++
    const w = 1.6 + rand() * 1.2
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / pad.aspect), padMat)
    m.rotation.set(-Math.PI / 2, 0, rand() * Math.PI * 2)
    m.position.set(x, S.waterY + 0.025, z)
    m.renderOrder = 2
    g.add(m)
  }
  // 荷花：立牌
  n = 0
  while (n < 10) {
    const x = (rand() - 0.5) * (HW * 2 - 3)
    const z = -1.4 - rand() * (PD - 2.8)
    if (!ok(x, z, 1)) continue
    n++
    const s = billboard(tex.scene['water_flower'], 0.9 + rand() * 0.5, { flip: rand() < 0.5 })
    s.position.set(x, S.waterY - 0.05, z)
    g.add(s)
  }
  return g
}

interface Koi {
  mesh: THREE.Group
  cx: number
  cz: number
  rx: number
  rz: number
  speed: number
  phase: number
}

function makeKoi(): { group: THREE.Group; fish: Koi[] } {
  const group = new THREE.Group()
  const rand = seeded(12)
  const fish: Koi[] = []
  const colors = [0xff6a2a, 0xfff1e0, 0xff8c3a, 0xffe2c0, 0xe84a2a]
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 })
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), bodyMat)
    body.scale.set(0.8, 0.55, 3)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), bodyMat)
    tail.rotation.x = -Math.PI / 2
    tail.scale.set(1, 1, 0.25)
    tail.position.z = -0.45
    m.add(body, tail)
    if (i % 2) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }))
      spot.position.set(0, 0.05, 0.08)
      spot.scale.set(1, 0.4, 1.6)
      m.add(spot)
    }
    group.add(m)
    fish.push({
      mesh: m,
      cx: (rand() - 0.5) * 18,
      cz: -3.5 - rand() * 9,
      rx: 2 + rand() * 4,
      rz: 1.2 + rand() * 2,
      speed: (0.15 + rand() * 0.2) * (rand() < 0.5 ? 1 : -1),
      phase: rand() * Math.PI * 2,
    })
  }
  return { group, fish }
}

// ---------------- 硬币几何 ----------------

function coinGeometry(r: number, thick: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.absarc(0, 0, r, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  const h = r * 0.3
  hole.moveTo(-h, -h).lineTo(h, -h).lineTo(h, h).lineTo(-h, h).lineTo(-h, -h)
  shape.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: r * 0.08,
    bevelThickness: r * 0.08,
    bevelSegments: 2,
    curveSegments: 24,
  })
  geo.translate(0, 0, -thick / 2)
  return geo
}

export const COIN_GEOMETRY = coinGeometry(0.11, 0.025)

// ---------------- 飘落的花瓣 ----------------

function makePetals(count: number): { mesh: THREE.InstancedMesh; state: Float32Array } {
  const geo = new THREE.PlaneGeometry(0.08, 0.05)
  const m = new THREE.MeshBasicMaterial({ color: 0xffb7c9, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  const mesh = new THREE.InstancedMesh(geo, m, count)
  // 每片：x, y, z, 速度, 相位
  const state = new Float32Array(count * 5)
  for (let i = 0; i < count; i++) {
    state[i * 5] = (Math.random() - 0.5) * HW * 2
    state[i * 5 + 1] = Math.random() * 7
    state[i * 5 + 2] = BACK_Z + Math.random() * (-BACK_Z + 6)
    state[i * 5 + 3] = 0.25 + Math.random() * 0.35
    state[i * 5 + 4] = Math.random() * Math.PI * 2
  }
  return { mesh, state }
}

// ---------------- 组装 ----------------

export function buildEnvironment(scene: THREE.Scene, tex: GameTextures, theme: Theme): Environment {
  const root = new THREE.Group()
  scene.add(root)
  const look = ATMOSPHERES[theme.id]

  // 黄昏逆光：太阳在场景后方偏右，与远景画的光向一致
  const sunPos = new THREE.Vector3(18, 16, -26)
  const sunDir = sunPos.clone().normalize()
  scene.background = new THREE.Color(theme.sky.horizon)
  scene.fog = new THREE.Fog(theme.sky.fog, 30, 95)
  root.add(makeSky(sunDir, theme))

  root.add(new THREE.HemisphereLight(look.skyFill, look.groundFill, look.ambientIntensity))
  const sun = new THREE.DirectionalLight(look.sunColor, look.sunIntensity)
  sun.position.copy(sunPos)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -26
  sc.right = 26
  sc.top = 26
  sc.bottom = -26
  sc.near = 1
  sc.far = 80
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  root.add(sun)
  const fill = new THREE.DirectionalLight(look.fillColor, look.fillIntensity)
  fill.position.set(-6, 10, 20)
  root.add(fill)

  root.add(makeBackdrop(tex, theme))
  root.add(makeGround(tex))
  const water = makeWater(sunDir, tex, theme)
  root.add(water.mesh)
  root.add(makeBalustrade(tex))
  const bridge = makeBridge(tex)
  root.add(bridge.group)
  root.add(makeWaterPlants(tex))
  const props = makeProps(tex, theme)
  root.add(props.group)
  props.group.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshBasicMaterial) {
      object.material.color.setHex(look.propTint)
    }
  })

  const bixi = makeCenterpiece(tex, theme)
  // 画里的石座下沿没入水中一点
  bixi.group.position.set(S.island.x, S.waterY - 0.35, S.island.y)
  root.add(bixi.group)
  const base = bixi.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  base.material.color.setHex(look.propTint)
  const focus = bixi.group.localToWorld(bixi.focus.clone())

  const koi = makeKoi()
  root.add(koi.group)
  const petals = makePetals(theme.id === 'garden' ? 180 : 0)
  root.add(petals.mesh)
  const atmosphere = new Atmosphere(theme.id)
  root.add(atmosphere.root)
  let reduced = false

  let t = 0
  let glowT = -1
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1)
  const v = new THREE.Vector3()

  return {
    root,
    bridgeDeck: bridge.deck,
    bixiFocus: focus,
    glow() {
      glowT = 0
      atmosphere.celebrate()
    },
    setReducedMotion(value: boolean) {
      reduced = value
      petals.mesh.visible = !value
      atmosphere.setReducedMotion(value)
    },
    update(dtMs: number) {
      const dt = dtMs / 1000
      if (!reduced) t += dt
      water.uniforms.uTime.value = t
      atmosphere.update(dtMs)

      for (const f of koi.fish) {
        const a = f.phase + t * f.speed
        const x = f.cx + Math.cos(a) * f.rx
        const z = f.cz + Math.sin(a) * f.rz
        // 朝向沿切线
        const tx = -Math.sin(a) * f.rx * Math.sign(f.speed)
        const tz = Math.cos(a) * f.rz * Math.sign(f.speed)
        f.mesh.position.set(x, S.waterY - 0.12, z)
        f.mesh.rotation.y = Math.atan2(tx, tz) + Math.sin(t * 6 + f.phase) * 0.12
      }

      const s = petals.state
      for (let i = 0; i < petals.mesh.count && !reduced; i++) {
        const o = i * 5
        s[o + 1] -= s[o + 3] * dt
        s[o] += Math.sin(t * 0.7 + s[o + 4]) * 0.25 * dt + 0.08 * dt
        const floorY = s[o + 2] < 0 ? S.waterY + 0.02 : 0.02
        if (s[o + 1] < floorY) {
          s[o] = (Math.random() - 0.5) * HW * 2
          s[o + 1] = 5 + Math.random() * 3
          s[o + 2] = BACK_Z + Math.random() * (-BACK_Z + 6)
        }
        e.set(t * 1.3 + s[o + 4], t * 0.9 + s[o + 4] * 2, 0)
        q.setFromEuler(e)
        m4.compose(v.set(s[o], s[o + 1], s[o + 2]), q, one)
        petals.mesh.setMatrixAt(i, m4)
      }
      petals.mesh.instanceMatrix.needsUpdate = true

      for (const l of props.lanterns) l.rotation.z = Math.sin(t * 1.2 + l.position.x) * 0.05

      if (glowT >= 0) {
        glowT += dtMs
        const k = glowT / GAME.glow.durationMs
        const env = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) / 0.88)
        const pulse = 0.85 + 0.15 * Math.sin(glowT / 90)
        bixi.overlayMat.opacity = env * pulse * 0.55
        for (const h of bixi.halos) h.material.opacity = env * pulse * 0.9
        if (k >= 1) {
          glowT = -1
          bixi.overlayMat.opacity = 0
          for (const h of bixi.halos) h.material.opacity = 0
        }
      }
    },
  }
}
