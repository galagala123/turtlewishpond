import * as THREE from 'three'

/**
 * 只绕竖轴转向镜头的贴图面片（柱状立牌）。
 * 相比 THREE.Sprite：不会随镜头俯仰而倾斜，站在地上更自然；可以用 scale.x = -1 水平翻转
 * （Sprite 会忽略负缩放，导致角色永远朝一个方向）；还能投射带镂空的阴影。
 */
const all = new Set<THREE.Mesh>()

export interface BillboardOptions {
  /** 锚点在贴图中的位置（0..1，原点左上），默认底边中点 */
  anchorX?: number
  anchorY?: number
  flip?: boolean
  castShadow?: boolean
  color?: THREE.ColorRepresentation
}

export function yBillboard(tex: THREE.Texture, aspect: number, height: number, opts: BillboardOptions = {}): THREE.Mesh {
  const { anchorX = 0.5, anchorY = 1 } = opts
  const w = height * aspect
  const geo = new THREE.PlaneGeometry(w, height)
  geo.translate(w / 2 - anchorX * w, anchorY * height - height / 2, 0)
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    color: opts.color ?? 0xffffff,
  })
  // 多重采样下让镂空边缘柔和，同时保持深度写入，避免大量立牌互相排序出错
  mat.alphaToCoverage = true
  const mesh = new THREE.Mesh(geo, mat)
  if (opts.flip) mesh.scale.x = -1
  mesh.castShadow = opts.castShadow ?? false
  all.add(mesh)
  return mesh
}

/** 不再使用时注销，避免每帧还去转它 */
export function releaseBillboard(mesh: THREE.Mesh): void {
  all.delete(mesh)
}

const wp = new THREE.Vector3()

/** 每帧调用：所有立牌绕竖轴转向镜头 */
export function faceCamera(camera: THREE.Camera): void {
  for (const m of all) {
    if (!m.parent) continue
    m.getWorldPosition(wp)
    m.rotation.y = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z)
  }
}
