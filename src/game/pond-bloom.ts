import * as THREE from 'three'
import { GAME } from '../config/game'
import { bloomTargets } from './bloom'
import { Label } from './label'

const discGeo = new THREE.CircleGeometry(0.65, 40, 0.2, Math.PI * 2 - 0.4)
const ringGeo = new THREE.RingGeometry(0.74, 0.79, 40)
const petalGeo = new THREE.SphereGeometry(1, 10, 8)
const stemGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.55, 6)
const leafMat = new THREE.MeshBasicMaterial({ color: 0x389c89, side: THREE.DoubleSide })
const petalMat = new THREE.MeshStandardMaterial({ color: 0xffb6d5, roughness: 0.44, metalness: 0.05, emissive: 0x6c234b, emissiveIntensity: 0.18 })
const innerMat = new THREE.MeshStandardMaterial({ color: 0xffd979, roughness: 0.6, emissive: 0xb76f10, emissiveIntensity: 0.25 })
const stemMat = new THREE.MeshStandardMaterial({ color: 0x519c7e, roughness: 0.8 })

interface Pad {
  root: THREE.Group
  flower: THREE.Group
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  label: Label
  index: number
  side: 'front' | 'back'
}

export function makeFlower(): THREE.Group {
  const root = new THREE.Group()
  const stem = new THREE.Mesh(stemGeo, stemMat)
  stem.position.y = 0.25
  root.add(stem)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    const petal = new THREE.Mesh(petalGeo, petalMat)
    petal.scale.set(0.16, 0.12, 0.37)
    petal.position.set(Math.sin(a) * 0.22, 0.54, Math.cos(a) * 0.22)
    petal.rotation.set(0.5, a, 0)
    root.add(petal)
  }
  const center = new THREE.Mesh(petalGeo, innerMat)
  center.scale.set(0.2, 0.1, 0.2)
  center.position.y = 0.56
  root.add(center)
  return root
}

/** Three large readable targets per bank; the flowers remain a local cooperative-looking vignette. */
export class PondBloom {
  readonly root = new THREE.Group()
  readonly pickMeshes: THREE.Mesh[] = []
  private pads: Pad[] = []
  private time = 0
  private mask = 0

  constructor() {
    for (const side of ['front', 'back'] as const) {
      bloomTargets(side).forEach((p, index) => {
        const root = new THREE.Group()
        root.position.set(p.x, GAME.scene.waterY + 0.055, p.y)
        const disc = new THREE.Mesh(discGeo, leafMat)
        disc.rotation.x = -Math.PI / 2
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
          color: 0x9affed, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false,
        }))
        ring.rotation.x = -Math.PI / 2
        ring.position.y = 0.02
        disc.userData.bloomIndex = index
        const flower = makeFlower()
        flower.visible = false
        const label = new Label(String(index + 1), { color: '#eefff9', bg: 'rgba(14,74,66,0.9)', fontSize: 36 })
        label.sprite.position.y = 0.75
        root.add(disc, ring, flower, label.sprite)
        this.root.add(root)
        this.pickMeshes.push(disc)
        this.pads.push({ root, flower, ring, label, index, side })
      })
    }
  }

  setMask(mask: number): void {
    this.mask = mask
  }

  update(dt: number, side: 'front' | 'back', reduced: boolean): void {
    this.time += dt
    for (const pad of this.pads) {
      pad.root.visible = pad.side === side
      const lit = !!(this.mask & (1 << pad.index))
      pad.flower.visible = lit
      pad.label.sprite.visible = !lit
      pad.ring.material.color.setHex(lit ? 0xffdb8c : 0x9affed)
      pad.ring.material.opacity = reduced ? 0.8 : 0.6 + Math.sin(this.time * 0.003 + pad.index) * 0.2
      pad.root.position.y = GAME.scene.waterY + 0.055 + (reduced ? 0 : Math.sin(this.time * 0.002 + pad.index) * 0.025)
    }
  }
}
