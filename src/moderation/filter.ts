/**
 * 昵称过滤。客户端过滤只是第一道关，服务端接入后必须再过滤一次。
 * 屏蔽词表是最小示例，上线前需要按目标地区补充（含韩、日、泰、马来语）。
 */
import { GAME } from '../config/game'

/** 子串匹配（归一化后）。只放明确不当的词，避免误伤正常昵称 */
const BLOCKED_TERMS = [
  // 中文脏话、辱骂
  '傻逼', '煞笔', '沙比', '草泥马', '操你', '尼玛的', '狗日', '去死', '贱人', '婊子', '滚蛋', '脑残', '智障',
  // 色情
  '色情', '约炮', '裸聊', '黄片', '援交',
  // 引流、广告
  '加微信', '加群', '代练', '刷单', '博彩', '赌场', '彩票', '返利',
  // 英文
  'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'porn', 'sex', 'nazi', 'hitler', 'rape',
  // 冒充官方
  '管理员', '官方', '客服', 'admin', 'moderator',
]

/** 允许的字符：中日韩文字、假名、谚文、泰文、拉丁字母、数字、少量符号 */
const ALLOWED = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}A-Za-z0-9_\-·・ー ]+$/u

export type NicknameCheck = { ok: true; value: string } | { ok: false; reason: string }

function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_\-·・.]+/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
}

export function checkNickname(raw: string): NicknameCheck {
  const value = raw.normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!value) return { ok: false, reason: 'Nickname cannot be empty' }
  if ([...value].length > GAME.nickname.maxLength) {
    return { ok: false, reason: `Nickname can be at most ${GAME.nickname.maxLength} characters` }
  }
  if (!ALLOWED.test(value)) return { ok: false, reason: 'Nickname can only contain letters, numbers and spaces' }
  // 连续 6 位以上数字多半是电话号码、QQ 号
  if (/\d{6,}/.test(value)) return { ok: false, reason: 'Nickname cannot contain contact details' }
  if (/(https?|www|\.com|\.cn|\.net)/i.test(raw)) return { ok: false, reason: 'Nickname cannot contain links' }
  const n = normalize(value)
  if (BLOCKED_TERMS.some((t) => n.includes(normalize(t)))) return { ok: false, reason: 'Nickname contains inappropriate words' }
  return { ok: true, value }
}

/** 收到其他玩家的昵称时使用：不合规就换成中性占位名 */
export function sanitizeRemoteNickname(raw: unknown, id: string): string {
  if (typeof raw === 'string') {
    const r = checkNickname(raw)
    if (r.ok) return r.value
  }
  return `Turtle ${id.slice(0, 4)}`
}
