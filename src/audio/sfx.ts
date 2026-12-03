/**
 * 音效全部用 Web Audio 实时合成，不加载任何音频文件，因此没有第三方授权问题。
 * 正式音效（A-01）到位后替换为录音素材。
 */
import { load, save } from '../storage'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = load<boolean>('muted', false)
let ambient: { stop: () => void } | null = null

function audio(): AudioContext | null {
  if (muted) return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = 0.6
      master.connect(ctx.destination)
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return buf
}

function tone(c: AudioContext, freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, start)
  g.gain.linearRampToValueAtTime(gain, start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
  o.connect(g).connect(master!)
  o.start(start)
  o.stop(start + dur + 0.05)
}

export const sfx = {
  isMuted: () => muted,

  setMuted(v: boolean) {
    muted = v
    save('muted', v)
    if (v) {
      ambient?.stop()
      ambient = null
      void ctx?.suspend()
    } else {
      audio()
      this.startAmbient()
    }
  },

  /** 硬币出手：清脆的"叮" */
  coin() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    tone(c, 2637, t, 0.35, 0.18)
    tone(c, 3951, t + 0.01, 0.25, 0.08)
    tone(c, 1318, t, 0.15, 0.05, 'triangle')
  },

  /** 落水：带通滤波的噪声 + 一点下滑的气泡声 */
  splash() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c, 0.5)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1800, t)
    bp.frequency.exponentialRampToValueAtTime(400, t + 0.4)
    bp.Q.value = 0.8
    const g = c.createGain()
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45)
    src.connect(bp).connect(g).connect(master!)
    src.start(t)

    const o = c.createOscillator()
    const og = c.createGain()
    o.frequency.setValueAtTime(900, t + 0.03)
    o.frequency.exponentialRampToValueAtTime(250, t + 0.18)
    og.gain.setValueAtTime(0.12, t + 0.03)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    o.connect(og).connect(master!)
    o.start(t + 0.03)
    o.stop(t + 0.25)
  },

  /** 投中：风铃，五声音阶随机几个音 */
  chime() {
    const c = audio()
    if (!c) return
    const scale = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093]
    const t = c.currentTime
    for (let i = 0; i < 5; i++) {
      const f = scale[Math.floor(Math.random() * scale.length)]
      const st = t + i * 0.11 + Math.random() * 0.05
      tone(c, f, st, 1.6, 0.09)
      tone(c, f * 2.76, st, 0.6, 0.02)
    }
  },

  /** 许愿完成：柔和的和弦 */
  wish() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    for (const [i, f] of [523.3, 659.3, 784, 1046.5].entries()) tone(c, f, t + i * 0.08, 1.8, 0.06)
  },

  /** 环境声：很轻的流水声（滤波噪声 + 缓慢起伏） */
  startAmbient() {
    if (ambient) return
    const c = audio()
    if (!c) return
    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c, 4)
    src.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700
    const g = c.createGain()
    g.gain.value = 0.035
    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    lfo.frequency.value = 0.15
    lfoGain.gain.value = 0.015
    lfo.connect(lfoGain).connect(g.gain)
    src.connect(lp).connect(g).connect(master!)
    src.start()
    lfo.start()
    ambient = {
      stop: () => {
        src.stop()
        lfo.stop()
      },
    }
  },
}
