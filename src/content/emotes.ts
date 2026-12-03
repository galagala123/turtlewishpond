/** 互动表情只能从预设里选，不支持自由文字，因此无需文字过滤 */
export const EMOTES = [
  { id: 'like', label: 'Thumbs up', glyph: '👍' },
  { id: 'heart', label: 'Love', glyph: '💛' },
  { id: 'confetti', label: 'Flowers', glyph: '🌸' },
  { id: 'wave', label: 'Wave', glyph: '👋' },
] as const

export type EmoteId = (typeof EMOTES)[number]['id']

export function isEmoteId(v: unknown): v is EmoteId {
  return EMOTES.some((e) => e.id === v)
}
