/**
 * "Feed the Turtle" 自愿打赏。纯支持，不换取任何游戏内物品，不影响许愿、投币和祝福卡。
 *
 * 收款走第三方打赏平台：在这里填上你的页面链接即可生效，留空的不显示为可点。
 * 只做普通链接（用户点击后在新标签页打开），不嵌入平台的脚本或小组件，
 * 所以页面本身不会向这些平台发请求（硬性规则 4）。
 * 不要在这里放个人银行账号或加密货币地址（硬性规则 5）。
 */
export interface SupportLink {
  label: string
  url: string
}

export const SUPPORT_LINKS: SupportLink[] = [
  { label: 'Ko-fi', url: 'https://ko-fi.com/turtlewishpond' },
  { label: 'Buy Me a Coffee', url: '' }, // 例如 https://buymeacoffee.com/yourname
]

/** 只允许这些打赏平台的 https 链接，防止配置写错或被改成别的网址 */
export const ALLOWED_SUPPORT_HOSTS = ['ko-fi.com', 'buymeacoffee.com', 'www.buymeacoffee.com', 'paypal.me', 'www.paypal.me', 'www.patreon.com', 'patreon.com']

export function isValidSupportUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && ALLOWED_SUPPORT_HOSTS.includes(u.hostname)
  } catch {
    return false
  }
}

export function activeSupportLinks(): SupportLink[] {
  return SUPPORT_LINKS.filter((l) => isValidSupportUrl(l.url))
}

/** 三种"点心"只是说明钱花在哪，金额由用户在平台上自己选 */
export const SNACKS = [
  { glyph: '🥬', name: 'A lettuce leaf', text: 'Keeps the server humming so the pond stays open.' },
  { glyph: '🍓', name: 'A strawberry', text: 'Helps us build new ponds to visit.' },
  { glyph: '🍉', name: 'A whole watermelon', text: 'Pays for new outfits and blessing cards.' },
]
