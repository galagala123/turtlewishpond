/**
 * 今日投币总数：按配置时区的自然日计数，存到 JSON 文件，服务重启不丢。
 * 只存日期和一个数字，不含任何玩家信息。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export function dayKey(timeZone: string, date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export class DailyCoins {
  private day: string
  private count: number
  private dirty = false

  constructor(
    private file: string | null,
    private timeZone: string,
    private now: () => Date = () => new Date(),
  ) {
    this.day = dayKey(timeZone, now())
    this.count = 0
    if (file && existsSync(file)) {
      try {
        const saved = JSON.parse(readFileSync(file, 'utf8')) as { day?: string; count?: number }
        if (saved.day === this.day && Number.isInteger(saved.count) && saved.count! >= 0) this.count = saved.count!
      } catch {
        // 文件损坏就从 0 开始
      }
    }
  }

  private roll(): void {
    const d = dayKey(this.timeZone, this.now())
    if (d !== this.day) {
      this.day = d
      this.count = 0
      this.dirty = true
    }
  }

  get value(): number {
    this.roll()
    return this.count
  }

  add(): number {
    this.roll()
    this.count++
    this.dirty = true
    return this.count
  }

  /** 定时调用，把计数写回文件 */
  flush(): void {
    if (!this.file || !this.dirty) return
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(this.file, JSON.stringify({ day: this.day, count: this.count }) + '\n')
    this.dirty = false
  }
}
