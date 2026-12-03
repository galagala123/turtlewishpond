import { describe, expect, it } from 'vitest'
import { RoomManager } from '../server/rooms'

function setup(max = 3) {
  let t = 0
  const m = new RoomManager({ max, ttlMs: 1000, now: () => t })
  return { m, tick: (ms: number) => (t += ms) }
}

describe('RoomManager', () => {
  it('每个主题默认有 1 号房间', () => {
    const { m } = setup()
    expect(m.list().map((r) => r.id)).toEqual(['garden-1', 'fountain-1', 'tropical-1'])
  })

  it('满员后自动开新房间，新人进编号最小的空闲房间', () => {
    const { m } = setup(2)
    for (const p of ['a', 'b']) m.join(m.assign('garden'), p)
    const third = m.assign('garden')
    expect(third).toBe('garden-2')
    m.join(third, 'c')
    m.leave('a')
    // 1 号房间空出位置后，新人优先进 1 号
    expect(m.assign('garden')).toBe('garden-1')
  })

  it('指定房间有空位就进，满了或不存在则自动分配', () => {
    const { m } = setup(1)
    m.join(m.assign('garden'), 'a')
    m.join(m.assign('garden'), 'b') // 开出 garden-2
    m.leave('b')
    expect(m.assign('garden', 'garden-2')).toBe('garden-2')
    expect(m.assign('garden', 'garden-1')).toBe('garden-2') // 1 号满了
    expect(m.assign('garden', 'garden-99')).toBe('garden-2') // 不凭空创建
    expect(m.assign('garden', 'fountain-1')).toBe('garden-2') // 主题不符
  })

  it('切换房间：满员、不存在要拒绝；成功后旧房间人数减少', () => {
    const { m } = setup(1)
    m.join(m.assign('garden'), 'a')
    m.join(m.assign('garden'), 'b')
    expect(m.canJoin('garden-1')).toBe('room_full')
    expect(m.canJoin('garden-7')).toBe('room_missing')
    m.leave('a')
    expect(m.canJoin('garden-1')).toBe('ok')
    expect(m.join('garden-1', 'b')).toBe('garden-2')
    expect(m.online('garden-2')).toBe(0)
    expect(m.online('garden-1')).toBe(1)
    expect(m.total).toBe(1)
  })

  it('空房间超时回收，1 号房间保留', () => {
    const { m, tick } = setup(1)
    m.join(m.assign('garden'), 'a')
    m.join(m.assign('garden'), 'b')
    m.leave('a')
    m.leave('b')
    tick(500)
    expect(m.sweep()).toBe(false)
    tick(600)
    expect(m.sweep()).toBe(true)
    expect(m.list().filter((r) => r.theme === 'garden').map((r) => r.id)).toEqual(['garden-1'])
  })
})
