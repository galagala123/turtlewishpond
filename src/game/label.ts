import * as THREE from 'three'
import { canvasTexture } from './assets'

export const UI_FONT = '"Pond Kai", "Noto Sans SC", sans-serif'

export interface LabelStyle {
  fontSize?: number
  color?: string
  bg?: string | null
  font?: string
  /** 世界空间中每个画布像素对应的米数 */
  worldPerPx?: number
}

/** 画在画布上的文字立牌，始终朝向镜头。用于名牌、表情 */
export class Label {
  readonly sprite: THREE.Sprite
  private canvas = document.createElement('canvas')
  private tex: THREE.CanvasTexture

  constructor(
    text: string,
    private style: LabelStyle = {},
  ) {
    this.tex = canvasTexture(this.canvas)
    const mat = new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true })
    this.sprite = new THREE.Sprite(mat)
    this.sprite.center.set(0.5, 0)
    this.sprite.renderOrder = 10
    this.set(text)
  }

  set(text: string): void {
    const { fontSize = 34, color = '#fff6e0', bg = 'rgba(59,42,30,0.72)', font = UI_FONT, worldPerPx = 0.0052 } = this.style
    const g = this.canvas.getContext('2d')!
    g.font = `${fontSize}px ${font}`
    const padX = bg ? fontSize * 0.55 : 4
    const w = Math.ceil(g.measureText(text).width + padX * 2)
    const h = Math.ceil(fontSize * 1.45)
    this.canvas.width = w
    this.canvas.height = h
    g.font = `${fontSize}px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    if (bg) {
      g.fillStyle = bg
      g.beginPath()
      g.roundRect(0, 0, w, h, h / 2)
      g.fill()
    }
    g.fillStyle = color
    g.fillText(text, w / 2, h / 2 + fontSize * 0.04)
    this.tex.dispose()
    this.tex = canvasTexture(this.canvas)
    ;(this.sprite.material as THREE.SpriteMaterial).map = this.tex
    this.sprite.scale.set(w * worldPerPx, h * worldPerPx, 1)
  }

  dispose(): void {
    this.tex.dispose()
    ;(this.sprite.material as THREE.SpriteMaterial).dispose()
  }
}
