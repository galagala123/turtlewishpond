import heroUrl from '../../assets/reference/turtle_hero.png'
import { GAME } from '../config/game'
import { drawBlessing } from '../content/blessings'
import { activeSupportLinks, SNACKS } from '../config/support'
import { checkNickname } from '../moderation/filter'
import type { Theme } from '../themes'
import { h, modal, staticHtml, ui } from './dom'

export function showPrivacy(): void {
  const box = h(
    'div',
    { class: 'modal wide' },
    h('h2', {}, 'Privacy Policy'),
    staticHtml(`
      <p>Turtle Wish Pond is a free browser game. We collect as little as we can.</p>
      <h3>What we process</h3>
      <ul>
        <li><b>Temporary ID</b>: generated at random on your device each time you open the page. It expires when you close the page and isn't linked to who you are.</li>
        <li><b>Nickname</b>: random, or one you choose. Other players in the same pond can see it.</li>
        <li><b>Position and action</b>: where your turtle is, which way it faces and what it's doing (walking, tossing, wishing, sitting), so other players can see you.</li>
        <li><b>Coin count</b>: our server keeps one number, the total coins tossed today across all ponds. It resets every day and isn't linked to anyone.</li>
        <li><b>Connection</b>: like any website, our server sees your IP address while you're connected so it can send you updates. We don't log or store it.</li>
      </ul>
      <h3>What we don't process</h3>
      <ul>
        <li><b>Your wish is never uploaded.</b> It only appears on the blessing card on your own device and is discarded when you close the card. It isn't logged or sent to other players.</li>
        <li>No sign-up. We don't collect email addresses, phone numbers or precise location.</li>
        <li>Coins are free and can't be bought, redeemed or transferred. Optional "Feed the turtle" tips are handled on the tip platform's own site; we never see your payment details.</li>
        <li>No ads, and no third-party analytics, fonts or maps. All fonts and images are served by this site.</li>
      </ul>
      <h3>Stored on your device</h3>
      <ul>
        <li>Your sound setting, nickname and your own coin count for today. Clear this site's data in your browser to delete them at any time.</li>
      </ul>
      <h3>Ponds</h3>
      <p>Each pond holds up to 200 players. When ponds are full, a new one opens automatically. You can see all ponds and switch from the top-left corner.</p>
    `),
    h('p', { class: 'note' }, 'This notice is for the prototype and will be reviewed by lawyers for each region before launch.'),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => m.close() }, 'Got it')),
  )
  const m = modal(box)
}

export function showAbout(theme: Theme): void {
  const box = h(
    'div',
    { class: 'modal wide' },
    h('h2', {}, 'About Turtle Wish Pond'),
    staticHtml(`
      <p>Stroll around a garden pond, toss a coin to ${theme.centerpieceName}, make a wish and take home a blessing card. It's a casual, non-religious game, and coins are completely free.</p>
      <h3>Art</h3>
      <p>Some artwork was created with the help of AI tools, then selected, cut out and adjusted by people.</p>
      <h3>Fonts</h3>
      <table class="lic">
        <tr><th>Pond Kai</th><td>A renamed subset of LXGW WenKai, licensed under the SIL Open Font License 1.1. The license ships with this site: <a href="/fonts/pond-kai/OFL.txt" target="_blank" rel="noopener">OFL.txt</a></td></tr>
      </table>
      <h3>Icons and sound</h3>
      <table class="lic">
        <tr><th>UI icons</th><td>Drawn for this project as SVG</td></tr>
        <tr><th>Bridge, coins, shadows, water effects</th><td>Modeled and drawn in code for this project</td></tr>
        <tr><th>Sound effects</th><td>Synthesized live with Web Audio; no external audio files</td></tr>
        <tr><th>Emotes</th><td>Shown with your device's own emoji font</td></tr>
      </table>
      <h3>Supporting the pond</h3>
      <p>The pond is free for everyone. Players who want to help can buy the turtle a snack from the "Feed the turtle" link at the bottom of the screen. Snacks are a voluntary thank-you and don't unlock anything.</p>
      <h3>Rendering</h3>
      <table class="lic">
        <tr><th>three.js</th><td>MIT License</td></tr>
      </table>
    `),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => m.close() }, 'OK')),
  )
  const m = modal(box)
}

/** 许愿输入。返回的文字只交给祝福卡显示，不经过网络层 */
export function showWishInput(): Promise<string | null> {
  return new Promise((resolve) => {
    const max = GAME.wish.maxLength
    const count = h('div', { class: 'count' }, `0 / ${max}`)
    const ta = h('textarea', { rows: 3, maxlength: max, placeholder: 'Write your wish (optional)', autofocus: true })
    ta.addEventListener('input', () => (count.textContent = `${[...ta.value].length} / ${max}`))
    let result: string | null = null
    const box = h(
      'div',
      { class: 'modal' },
      h('h2', {}, 'Make a wish'),
      ta,
      count,
      h('p', { class: 'note' }, 'Your wish only appears on your own blessing card. It is never uploaded or shown to other players.'),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
        h(
          'button',
          {
            class: 'btn primary',
            onclick: () => {
              result = ta.value.trim().slice(0, max)
              m.close()
            },
          },
          'Wish',
        ),
      ),
    )
    const m = modal(box, { onClose: () => resolve(result) })
  })
}

export function showBlessingCard(wishText: string, theme: Theme): void {
  const b = drawBlessing(theme.blessings)
  const date = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date())
  const card = h(
    'div',
    { class: 'card' },
    h('img', { src: heroUrl, alt: 'A little golden turtle holding a coin' }),
    h('div', { class: 'kicker' }, 'BLESSING'),
    h('h2', {}, b.title),
    h('p', { class: 'text' }, b.text),
    wishText && h('div', { class: 'mywish' }, 'Your wish: ', wishText),
    h('div', { class: 'meta' }, `${date} · Turtle Wish Pond`),
    h('p', { class: 'note', style: 'margin:8px 0 0' }, 'Your wish lives only on this card and disappears when you close it.'),
    h(
      'p',
      { class: 'note', style: 'margin:4px 0 0' },
      'Enjoyed your visit? ',
      h('a', { href: '#', onclick: (e: Event) => (e.preventDefault(), m.close(), showSupport()) }, 'Feed the turtle 🥬'),
    ),
    h('div', { class: 'actions', style: 'justify-content:center' }, h('button', { class: 'btn primary', onclick: () => m.close() }, 'Keep it')),
  )
  const m = modal(card)
}

export function showNicknameEdit(current: string): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'text', value: current, maxlength: GAME.nickname.maxLength * 2, autofocus: true })
    const err = h('p', { class: 'err', role: 'alert' })
    let result: string | null = null
    const submit = () => {
      const r = checkNickname(input.value)
      if (!r.ok) {
        err.textContent = r.reason
        return
      }
      result = r.value
      m.close()
    }
    input.addEventListener('keydown', (e) => e.key === 'Enter' && submit())
    const box = h(
      'div',
      { class: 'modal' },
      h('h2', {}, 'Change nickname'),
      input,
      err,
      h('p', { class: 'note' }, `Up to ${GAME.nickname.maxLength} characters. Other players can see it, so please don't use your real name or contact details.`),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: submit }, 'Save'),
      ),
    )
    const m = modal(box, { onClose: () => resolve(result) })
  })
}

/** 点击其他玩家：屏蔽 */
export function showPlayerMenu(
  nickname: string,
  at: { x: number; y: number },
  actions: { block(): void },
): void {
  document.querySelector('.menu')?.remove()
  const close = () => {
    menu.remove()
    document.removeEventListener('pointerdown', outside, true)
  }
  const outside = (e: Event) => !menu.contains(e.target as Node) && close()
  const item = (label: string, fn: () => void) => h('button', { onclick: () => (close(), fn()) }, label)
  const menu = h(
    'div',
    { class: 'menu', role: 'menu' },
    h('div', { class: 'who' }, nickname),
    item('Block this player', actions.block),
  )
  ui().append(menu)
  const r = menu.getBoundingClientRect()
  menu.style.left = `${Math.min(Math.max(8, at.x - r.width / 2), innerWidth - r.width - 8)}px`
  menu.style.top = `${Math.min(Math.max(8, at.y - r.height - 12), innerHeight - r.height - 8)}px`
  setTimeout(() => document.addEventListener('pointerdown', outside, true))
}

/** "Feed the Turtle" 自愿打赏：说明钱花在哪，然后跳到打赏平台 */
export function showSupport(): void {
  const active = activeSupportLinks()
  const box = h(
    'div',
    { class: 'modal support' },
    h('img', { src: heroUrl, alt: 'The little golden turtle, looking hopeful' }),
    h('h2', {}, 'Feed the Turtle'),
    h(
      'p',
      {},
      "Turtle Wish Pond is free, and always will be. If it made your day a little lighter, you can buy the little turtle a snack. It keeps the pond open for everyone.",
    ),
    h(
      'ul',
      { class: 'snacks' },
      ...SNACKS.map((s) => h('li', {}, h('span', { class: 'snack-glyph', 'aria-hidden': 'true' }, s.glyph), h('div', {}, h('b', {}, s.name), h('span', {}, s.text)))),
    ),
    active.length
      ? h(
          'div',
          { class: 'actions', style: 'justify-content:center' },
          ...active.map((l) =>
            h('a', { class: 'btn primary', href: l.url, target: '_blank', rel: 'noopener noreferrer' }, `Feed via ${l.label}`),
          ),
        )
      : h(
          'div',
          { class: 'actions', style: 'justify-content:center' },
          h('button', { class: 'btn', disabled: true }, 'Snack stand opening soon'),
        ),
    h(
      'p',
      { class: 'note' },
      `Snacks are a thank-you, not a purchase: they don't unlock anything or change your luck.${
        active.length ? ` Payment is handled by ${active.map((l) => l.label).join(' or ')}; we never see your card details.` : ''
      }`,
    ),
    h('div', { class: 'actions', style: 'justify-content:center;margin-top:4px' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Maybe later')),
  )
  const m = modal(box)
}
