import { describe, expect, it } from 'vitest'
import { isValidSupportUrl, SUPPORT_LINKS } from '../src/config/support'

describe('Feed the Turtle 打赏链接', () => {
  it('只接受打赏平台的 https 链接', () => {
    expect(isValidSupportUrl('https://ko-fi.com/turtlepond')).toBe(true)
    expect(isValidSupportUrl('https://buymeacoffee.com/turtlepond')).toBe(true)
    expect(isValidSupportUrl('http://ko-fi.com/turtlepond')).toBe(false)
    expect(isValidSupportUrl('https://evil.example/ko-fi.com')).toBe(false)
    expect(isValidSupportUrl('javascript:alert(1)')).toBe(false)
    expect(isValidSupportUrl('')).toBe(false)
  })

  it('配置里的链接要么留空，要么合法', () => {
    for (const l of SUPPORT_LINKS) expect(l.url === '' || isValidSupportUrl(l.url), l.label).toBe(true)
  })
})
