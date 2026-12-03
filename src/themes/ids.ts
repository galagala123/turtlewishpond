/** 主题 ID 与房间命名规则，前端和服务端共用（这里不能引用任何浏览器专用代码） */
export const THEME_IDS = ['garden', 'fountain', 'tropical'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export function isThemeId(v: string): v is ThemeId {
  return (THEME_IDS as readonly string[]).includes(v)
}

/** 房间 ID 形如 garden-1、fountain-3 */
export function roomIdOf(theme: ThemeId, n: number): string {
  return `${theme}-${n}`
}

/** 解析房间 ID；不合法时返回 null */
export function parseRoomId(id: string): { theme: ThemeId; n: number } | null {
  const m = /^([a-z]+)-([1-9]\d{0,4})$/.exec(id)
  if (!m || !isThemeId(m[1])) return null
  return { theme: m[1], n: Number(m[2]) }
}
