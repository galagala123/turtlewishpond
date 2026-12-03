type Child = Node | string | null | undefined | false
type Attrs = Record<string, string | number | boolean | EventListener | undefined>

/** 创建元素。文字一律走 textContent，避免把昵称等外部内容当 HTML 解析 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
    else if (k === 'class') el.className = String(v)
    else if (v === true) el.setAttribute(k, '')
    else el.setAttribute(k, String(v))
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return el
}

export const ui = () => document.getElementById('ui')!

/** 只用于本文件作者写死的静态文案（隐私政策等），不得传入任何用户或网络内容 */
export function staticHtml(html: string): HTMLElement {
  const div = document.createElement('div')
  div.innerHTML = html
  return div
}

export interface ModalHandle {
  close(): void
  root: HTMLElement
}

let openModals = 0
export const isModalOpen = () => openModals > 0

export function modal(content: HTMLElement, opts: { dismissible?: boolean; onClose?: () => void } = {}): ModalHandle {
  const { dismissible = true, onClose } = opts
  const prevFocus = document.activeElement as HTMLElement | null
  const backdrop = h('div', { class: 'backdrop', role: 'dialog', 'aria-modal': 'true' }, content)
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    openModals--
    backdrop.remove()
    document.removeEventListener('keydown', onKey, true)
    prevFocus?.focus?.()
    onClose?.()
  }
  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape' && dismissible) close()
  }
  if (dismissible) backdrop.addEventListener('click', (e) => e.target === backdrop && close())
  document.addEventListener('keydown', onKey, true)
  openModals++
  ui().append(backdrop)
  queueMicrotask(() => (content.querySelector('[autofocus]') as HTMLElement | null ?? content.querySelector('button'))?.focus())
  return { close, root: backdrop }
}

export function toast(text: string, ms = 2400): void {
  const t = h('div', { class: 'toast', role: 'status' }, text)
  ui().append(t)
  setTimeout(() => t.remove(), ms)
}

export function banner(text: string): void {
  const b = h('div', { class: 'hit-banner', role: 'status', 'aria-live': 'polite' }, text)
  ui().append(b)
  setTimeout(() => b.remove(), 1900)
}

export const ICONS = {
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  soundOn:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  soundOff:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>',
}

export function icon(svg: string): HTMLElement {
  const span = document.createElement('span')
  span.innerHTML = svg
  span.style.display = 'contents'
  return span
}
