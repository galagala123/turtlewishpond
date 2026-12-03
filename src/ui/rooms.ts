import type { RoomInfo } from '../net/protocol'
import { readyThemes, THEMES, type ThemeId } from '../themes'
import { parseRoomId } from '../themes/ids'
import { h, ui } from './dom'
import { ATMOSPHERES } from '../themes/atmosphere'

const covers = import.meta.glob('../../assets/generated/themes/*/background-v2.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/**
 * 左上角的房间列表：按主题（每张图）分组，显示每张图有几个房间、每个房间多少人。
 * 有空位的房间可以点 Join 切换过去；满员房间不可点。
 */
export class RoomPanel {
  private el: HTMLElement | null = null
  private rooms: RoomInfo[] = []
  private outside = (e: Event) => {
    if (this.el && !this.el.contains(e.target as Node) && !this.anchor.contains(e.target as Node)) this.close()
  }

  constructor(
    private anchor: HTMLElement,
    private current: () => string,
    private canSwitch: () => boolean,
    private onJoin: (roomId: string) => void,
  ) {}

  get isOpen(): boolean {
    return !!this.el
  }

  update(rooms: RoomInfo[]): void {
    this.rooms = rooms
    if (this.el) this.render()
  }

  toggle(): void {
    if (this.el) this.close()
    else this.open()
  }

  open(): void {
    this.el = h('div', { class: 'rooms', role: 'dialog', 'aria-label': 'All ponds' })
    ui().append(this.el)
    this.render()
    this.anchor.setAttribute('aria-expanded', 'true')
    setTimeout(() => document.addEventListener('pointerdown', this.outside, true))
  }

  close(): void {
    this.el?.remove()
    this.el = null
    this.anchor.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', this.outside, true)
  }

  private render(): void {
    if (!this.el) return
    const cur = this.current()
    const curTheme = parseRoomId(cur)?.theme
    const themes = readyThemes()
    if (curTheme && !themes.some((t) => t.id === curTheme)) themes.unshift(THEMES[curTheme])

    const body: HTMLElement[] = []
    if (!this.canSwitch()) body.push(h('p', { class: 'note' }, 'Not connected to the server. Room list will appear once connected.'))
    for (const t of themes) {
      const list = this.rooms.filter((r) => r.theme === t.id)
      const online = list.reduce((n, r) => n + r.online, 0)
      body.push(
        h(
          'div',
          { class: 'rooms-group' },
          h('button', {
            class: 'rooms-cover',
            'aria-label': `Visit ${t.name}: ${ATMOSPHERES[t.id].subtitle}`,
            'aria-pressed': String(t.id === curTheme),
            onclick: () => {
              if (t.id === curTheme) { this.close(); return }
              const room = list.find((r) => r.online < r.max)?.id ?? `${t.id}-1`
              this.close()
              this.onJoin(room)
            },
          },
            h('img', { src: Object.entries(covers).find(([key]) => key.includes(`/themes/${t.id}/`))?.[1], alt: '', loading: 'lazy' }),
            h('span', {}, h('b', {}, t.name), h('small', {}, ATMOSPHERES[t.id].subtitle)),
            t.id === curTheme ? h('i', {}, 'Here') : h('i', {}, 'Explore →'),
          ),
          h(
            'div',
            { class: 'rooms-head' },
            h('b', {}, t.name),
            h('span', {}, this.rooms.length
              ? `${list.length} ${list.length === 1 ? 'room' : 'rooms'} · ${online} online`
              : 'Live counts unavailable'),
          ),
          ...list.map((r) => this.row(r, cur, t.id)),
        ),
      )
    }
    this.el.replaceChildren(h('div', { class: 'rooms-title' }, 'Choose your escape'), ...body)
  }

  private row(r: RoomInfo, cur: string, theme: ThemeId): HTMLElement {
    const here = r.id === cur
    const full = r.online >= r.max
    const pct = Math.min(100, (r.online / r.max) * 100)
    const action = here
      ? h('span', { class: 'rooms-here' }, "You're here")
      : full
        ? h('span', { class: 'rooms-full' }, 'Full')
        : h(
            'button',
            {
              class: 'btn rooms-join',
              disabled: !this.canSwitch(),
              onclick: () => {
                this.close()
                this.onJoin(r.id)
              },
            },
            'Join',
          )
    return h(
      'div',
      { class: `rooms-row${here ? ' here' : ''}` },
      h('span', { class: 'rooms-name' }, `${THEMES[theme].name} #${parseRoomId(r.id)?.n ?? ''}`),
      h(
        'span',
        { class: 'rooms-count', title: `${r.online} of ${r.max} players` },
        h('span', { class: 'rooms-bar' }, h('i', { style: `width:${pct}%` })),
        `${r.online}/${r.max}`,
      ),
      action,
    )
  }
}
