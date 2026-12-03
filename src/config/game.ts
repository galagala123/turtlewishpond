/**
 * 所有可调参数集中在这里。
 *
 * 3D 场景单位为米，Y 轴向上。地面坐标用 (x, y) 表示，其中 x 向右、y 向镜头（即三维的 +Z）。
 * 前岸栏杆在 y = 0，池塘在 -pondDepth < y < 0，广场在 y > 0，对岸平台在 y < -pondDepth。
 * 一座拱桥跨过池塘连接两岸。联机协议里的 x / y 也是这套坐标。
 */
export const GAME = {
  scene: {
    /** 广场与池塘的半宽 */
    halfWidth: 16,
    /** 广场纵深（栏杆到广场尽头） */
    plazaDepth: 12,
    /** 池塘纵深（前岸栏杆到对岸栏杆） */
    pondDepth: 13,
    /** 对岸平台纵深，平台后面立着远景画 */
    farDepth: 5,
    /** 水面高度与池底高度 */
    waterY: -0.35,
    pondFloorY: -1.2,
    /** 栏杆每段（一根望柱 + 一块栏板）的目标宽度，栏杆高度随贴图比例而定 */
    railSpacing: 2.6,
    /** 赑屃所在位置；radius 是石座半径，硬币不会落在上面 */
    island: { x: 0, y: -6.5, radius: 2.4 },
    /** 拱桥：桥中线 x、桥面宽度、拱顶高度 */
    bridge: { x: 8, width: 3.2, rise: 1.6 },
    /**
     * 离桥口这么近（米）以内顶着栏杆往池塘方向走时，会沿栏杆滑向桥口并上桥。
     * 默认覆盖整条岸线：在哪儿往上走都能找到桥；只想站在栏杆边投币时松开方向键即可。
     */
    bridgeAssist: 32,
  },

  room: {
    /** 每房人数上限，满员后服务端自动开新房间 */
    maxPlayers: 200,
    /** 空房间多久后回收（每个主题的 1 号房间永远保留） */
    emptyRoomTtlMs: 30_000,
  },

  stats: {
    /** 今日投币数按此时区的自然日重置 */
    resetTimeZone: 'Asia/Shanghai',
  },

  walkway: {
    /** 可活动区域（角色脚底）：前岸广场 + 拱桥 + 对岸平台，具体见 game/terrain.ts */
    minX: -15.2,
    maxX: 15.2,
    /** 前岸广场 */
    plazaMinY: 0.7,
    plazaMaxY: 11,
    /** 对岸平台 */
    farMinY: -17.4,
    farMaxY: -13.7,
    /** 走路速度，米/秒 */
    speed: 3.2,
  },

  turtle: {
    /** 立牌高度（米），序列帧画布 172px 对应这个高度 */
    height: 1.05,
    fps: { idle: 6, walk: 12, sit: 3 },
  },

  toss: {
    /** 投币区：离两岸栏杆这么近（米）以内，或者站在桥上，才能投币 */
    zoneDepth: 1.5,
    cooldownMs: 1400,
    /** 投币动画第几帧（0 起）硬币离手 */
    releaseFrame: 3,
    flightMs: 1100,
    /** 抛物线最高点比起止点高出的米数 */
    arcHeight: 3.2,
    /** 瞄准点在赑屃朝向投币者一侧的水面上，离小岛中心 aimGap 米 */
    aimGap: 3.1,
    /** 落点相对瞄准点的随机散布（标准差，米） */
    spread: { x: 2.6, y: 1.3 },
    /** 落点向玩家所在一侧偏移的比例，站得越偏越难投中 */
    sideBias: 0.18,
    /** 投中判定：以瞄准点为中心的椭圆，纵向按 ySquash 压缩 */
    hitRadius: 1.9,
    ySquash: 0.7,
    /** 水面范围，落点会被限制在其中（还会避开小岛） */
    water: { minX: -14.5, maxX: 14.5, minY: -12.1, maxY: -0.9 },
  },

  glow: {
    durationMs: 2400,
  },

  shellshine: {
    /** 永久成长阶位；索引即同步给其他玩家的粗粒度 tier */
    ranks: [0, 5, 15, 30, 60, 100],
    storageSchema: 1,
    maxStoredShine: 10_000_000,
    skillUnlock: 30,
    skillChargeTosses: 5,
    /** 服务端额外保护：即使客户端状态异常，也不连续向他人广播大特效 */
    remoteFlourishMinIntervalMs: 8000,
    remoteEffectRadius: 22,
    particleCaps: { regular: 16, burst: 60 },
  },

  bloom: {
    targetRadius: 0.8,
    finaleDurationMs: 6500,
    finaleFlowers: 18,
  },

  wish: {
    maxLength: 60,
    /** 许愿前需要今天至少投过一次币 */
    requireCoinFirst: true,
  },

  nickname: {
    maxLength: 18,
  },

  emote: {
    durationMs: 2200,
    cooldownMs: 1500,
  },

  net: {
    /**
     * offline：单机，无其他玩家，统计显示"未连接"；
     * local：同一浏览器多个标签页之间用 BroadcastChannel 互相可见，仅用于本机调试，不发出任何网络请求；
     * ws：连接 WebSocket 服务（server/），默认。
     * 可用 URL 参数 ?net=offline|local 覆盖。
     */
    mode: 'ws' as 'offline' | 'local' | 'ws',
    /** WebSocket 路径，与页面同源；开发时由 vite 代理到服务端 */
    wsPath: '/ws',
    /** 服务端端口（开发时 vite 代理到这里；生产时服务端同时托管页面） */
    serverPort: 8787,
    /** 断线重连间隔（毫秒），按次数递增到上限 */
    reconnectMs: [1000, 2000, 4000, 8000],
    /** 房间列表推送的最短间隔 */
    roomsPushMs: 1000,
    /** 服务端限流：每个连接每秒最多处理的消息数、单条消息最大字节 */
    maxMsgPerSec: 30,
    maxMsgBytes: 2048,
    sendIntervalMs: 100,
    heartbeatMs: 2000,
    peerTimeoutMs: 6500,
  },

  camera: {
    fov: 50,
    followLerp: 4,
    /** 离栏杆较远时，镜头相对玩家的偏移（上方、后方），以及看向玩家前方多远、多高的点 */
    far: { height: 4.6, back: 10, lookAhead: 7, lookHeight: 1.4 },
    /** 站在栏杆边或桥上时，镜头略低，视线抬高看向赑屃和远景 */
    rail: { height: 5.3, back: 8.5, lookAhead: 8.5, lookHeight: 0.6 },
    /**
     * 在对岸时镜头绕到对岸一侧、回头看池塘和前岸。镜头会退到远景画后面，
     * 远景画只画正面，所以不会挡住视线。
     */
    farBank: { height: 5, back: 8, lookAhead: 7, lookHeight: 0.8 },
    /** 镜头绕玩家转向的速度（越大越快） */
    turnLerp: 2.5,
    /** 竖屏时镜头再拉远的倍数 */
    portraitScale: 1.45,
  },
} as const
