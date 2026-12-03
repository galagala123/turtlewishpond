// server/index.ts
import { existsSync as existsSync2, readFileSync as readFileSync2, statSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { extname, join, normalize as normalize2, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";

// src/config/game.ts
var GAME = {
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
    bridgeAssist: 32
  },
  room: {
    /** 每房人数上限，满员后服务端自动开新房间 */
    maxPlayers: 200,
    /** 空房间多久后回收（每个主题的 1 号房间永远保留） */
    emptyRoomTtlMs: 3e4
  },
  stats: {
    /** 今日投币数按此时区的自然日重置 */
    resetTimeZone: "Asia/Shanghai"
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
    speed: 3.2
  },
  turtle: {
    /** 立牌高度（米），序列帧画布 172px 对应这个高度 */
    height: 1.05,
    fps: { idle: 6, walk: 12, sit: 3 }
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
    water: { minX: -14.5, maxX: 14.5, minY: -12.1, maxY: -0.9 }
  },
  glow: {
    durationMs: 2400
  },
  wish: {
    maxLength: 60,
    /** 许愿前需要今天至少投过一次币 */
    requireCoinFirst: true
  },
  nickname: {
    maxLength: 18
  },
  emote: {
    durationMs: 2200,
    cooldownMs: 1500
  },
  net: {
    /**
     * offline：单机，无其他玩家，统计显示"未连接"；
     * local：同一浏览器多个标签页之间用 BroadcastChannel 互相可见，仅用于本机调试，不发出任何网络请求；
     * ws：连接 WebSocket 服务（server/），默认。
     * 可用 URL 参数 ?net=offline|local 覆盖。
     */
    mode: "ws",
    /** WebSocket 路径，与页面同源；开发时由 vite 代理到服务端 */
    wsPath: "/ws",
    /** 服务端端口（开发时 vite 代理到这里；生产时服务端同时托管页面） */
    serverPort: 8787,
    /** 断线重连间隔（毫秒），按次数递增到上限 */
    reconnectMs: [1e3, 2e3, 4e3, 8e3],
    /** 房间列表推送的最短间隔 */
    roomsPushMs: 1e3,
    /** 服务端限流：每个连接每秒最多处理的消息数、单条消息最大字节 */
    maxMsgPerSec: 30,
    maxMsgBytes: 2048,
    sendIntervalMs: 100,
    heartbeatMs: 2e3,
    peerTimeoutMs: 6500
  },
  camera: {
    fov: 50,
    followLerp: 4,
    /** 离栏杆较远时，镜头相对玩家的偏移（上方、后方），以及看向玩家前方多远、多高的点 */
    far: { height: 4.6, back: 10, lookAhead: 7, lookHeight: 1.4 },
    /** 站在栏杆边或桥上时，镜头略低，视线抬高看向赑屃和远景 */
    rail: { height: 3.6, back: 10, lookAhead: 10, lookHeight: 1.6 },
    /**
     * 在对岸时镜头绕到对岸一侧、回头看池塘和前岸。镜头会退到远景画后面，
     * 远景画只画正面，所以不会挡住视线。
     */
    farBank: { height: 5, back: 8, lookAhead: 7, lookHeight: 0.8 },
    /** 镜头绕玩家转向的速度（越大越快） */
    turnLerp: 2.5,
    /** 竖屏时镜头再拉远的倍数 */
    portraitScale: 1.45
  }
};

// src/content/emotes.ts
var EMOTES = [
  { id: "like", label: "Thumbs up", glyph: "\u{1F44D}" },
  { id: "heart", label: "Love", glyph: "\u{1F49B}" },
  { id: "confetti", label: "Flowers", glyph: "\u{1F338}" },
  { id: "wave", label: "Wave", glyph: "\u{1F44B}" }
];
function isEmoteId(v) {
  return EMOTES.some((e) => e.id === v);
}

// src/moderation/filter.ts
var BLOCKED_TERMS = [
  // 中文脏话、辱骂
  "\u50BB\u903C",
  "\u715E\u7B14",
  "\u6C99\u6BD4",
  "\u8349\u6CE5\u9A6C",
  "\u64CD\u4F60",
  "\u5C3C\u739B\u7684",
  "\u72D7\u65E5",
  "\u53BB\u6B7B",
  "\u8D31\u4EBA",
  "\u5A4A\u5B50",
  "\u6EDA\u86CB",
  "\u8111\u6B8B",
  "\u667A\u969C",
  // 色情
  "\u8272\u60C5",
  "\u7EA6\u70AE",
  "\u88F8\u804A",
  "\u9EC4\u7247",
  "\u63F4\u4EA4",
  // 引流、广告
  "\u52A0\u5FAE\u4FE1",
  "\u52A0\u7FA4",
  "\u4EE3\u7EC3",
  "\u5237\u5355",
  "\u535A\u5F69",
  "\u8D4C\u573A",
  "\u5F69\u7968",
  "\u8FD4\u5229",
  // 英文
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "nigger",
  "nigga",
  "faggot",
  "porn",
  "sex",
  "nazi",
  "hitler",
  "rape",
  // 冒充官方
  "\u7BA1\u7406\u5458",
  "\u5B98\u65B9",
  "\u5BA2\u670D",
  "admin",
  "moderator"
];
var ALLOWED = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}A-Za-z0-9_\-·・ー ]+$/u;
function normalize(s) {
  return s.normalize("NFKC").toLowerCase().replace(/[\s_\-·・.]+/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/\$/g, "s");
}
function checkNickname(raw) {
  const value = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!value) return { ok: false, reason: "Nickname cannot be empty" };
  if ([...value].length > GAME.nickname.maxLength) {
    return { ok: false, reason: `Nickname can be at most ${GAME.nickname.maxLength} characters` };
  }
  if (!ALLOWED.test(value)) return { ok: false, reason: "Nickname can only contain letters, numbers and spaces" };
  if (/\d{6,}/.test(value)) return { ok: false, reason: "Nickname cannot contain contact details" };
  if (/(https?|www|\.com|\.cn|\.net)/i.test(raw)) return { ok: false, reason: "Nickname cannot contain links" };
  const n = normalize(value);
  if (BLOCKED_TERMS.some((t) => n.includes(normalize(t)))) return { ok: false, reason: "Nickname contains inappropriate words" };
  return { ok: true, value };
}
function sanitizeRemoteNickname(raw, id) {
  if (typeof raw === "string") {
    const r = checkNickname(raw);
    if (r.ok) return r.value;
  }
  return `Turtle ${id.slice(0, 4)}`;
}

// src/game/terrain.ts
var S = GAME.scene;
var W = GAME.walkway;
var B = S.bridge;
var BRIDGE_HALF = B.width / 2 - 0.35;
var PLAZA = { x0: W.minX, x1: W.maxX, y0: W.plazaMinY, y1: W.plazaMaxY };
var FAR = { x0: W.minX, x1: W.maxX, y0: W.farMinY, y1: W.farMaxY };
var BRIDGE = { x0: B.x - BRIDGE_HALF, x1: B.x + BRIDGE_HALF, y0: W.farMaxY - 0.3, y1: W.plazaMinY + 0.3 };
var RECTS = [PLAZA, BRIDGE, FAR];
var NEAR_END = { x: B.x, y: W.plazaMinY + 0.15 };
var FAR_END = { x: B.x, y: W.farMaxY - 0.15 };
var inRect = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function isWalkable(x, y) {
  return RECTS.some((r) => inRect(r, x, y));
}
function nearestWalkable(x, y) {
  let best = { x, y };
  let bestD = Infinity;
  for (const r of RECTS) {
    const p = { x: clamp(x, r.x0, r.x1), y: clamp(y, r.y0, r.y1) };
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
function tossSide(x, y) {
  if (!isWalkable(x, y)) return null;
  const d = GAME.toss.zoneDepth;
  if (y >= W.plazaMinY) return y <= W.plazaMinY + d ? "front" : null;
  if (y <= W.farMaxY) return y >= W.farMaxY - d ? "back" : null;
  return y > S.island.y ? "front" : "back";
}

// src/game/toss.ts
var T = GAME.toss;
var ISLAND = GAME.scene.island;
function aimFor(side) {
  return { x: ISLAND.x, y: ISLAND.y + (side === "front" ? T.aimGap : -T.aimGap) };
}
function isHit(x, y) {
  return ["front", "back"].some((side) => {
    const a = aimFor(side);
    return Math.hypot(x - a.x, (y - a.y) / T.ySquash) <= T.hitRadius;
  });
}
function canTossAt(x, y) {
  return tossSide(x, y) !== null;
}

// src/themes/ids.ts
var THEME_IDS = ["garden", "fountain", "tropical"];
function isThemeId(v) {
  return THEME_IDS.includes(v);
}
function roomIdOf(theme, n) {
  return `${theme}-${n}`;
}
function parseRoomId(id) {
  const m = /^([a-z]+)-([1-9]\d{0,4})$/.exec(id);
  if (!m || !isThemeId(m[1])) return null;
  return { theme: m[1], n: Number(m[2]) };
}

// server/rooms.ts
var RoomManager = class {
  constructor(opts) {
    this.opts = opts;
    this.now = opts.now ?? Date.now;
    for (const theme of THEME_IDS) this.create(theme, 1);
  }
  opts;
  rooms = /* @__PURE__ */ new Map();
  where = /* @__PURE__ */ new Map();
  now;
  create(theme, n) {
    const room = { id: roomIdOf(theme, n), theme, n, members: /* @__PURE__ */ new Set(), emptySince: this.now() };
    this.rooms.set(room.id, room);
    return room;
  }
  hasSpace(r) {
    return r.members.size < this.opts.max;
  }
  /** 为新玩家挑一个房间（不会加入，需再调用 join） */
  assign(theme, requested) {
    if (requested) {
      const r = this.rooms.get(requested);
      if (r && r.theme === theme && this.hasSpace(r)) return r.id;
    }
    const ofTheme = [...this.rooms.values()].filter((r) => r.theme === theme).sort((a, b) => a.n - b.n);
    const open = ofTheme.find((r) => this.hasSpace(r));
    if (open) return open.id;
    const used = new Set(ofTheme.map((r) => r.n));
    let n = 1;
    while (used.has(n)) n++;
    return this.create(theme, n).id;
  }
  /** 能否切换进某个房间 */
  canJoin(roomId) {
    const r = this.rooms.get(roomId);
    if (!r) return "room_missing";
    return this.hasSpace(r) ? "ok" : "room_full";
  }
  /** 加入房间（会先离开原来的房间），返回原房间 ID */
  join(roomId, playerId) {
    const prev = this.leave(playerId);
    const r = this.rooms.get(roomId);
    if (!r) throw new Error(`room ${roomId} does not exist`);
    r.members.add(playerId);
    r.emptySince = null;
    this.where.set(playerId, roomId);
    return prev;
  }
  /** 离开当前房间，返回离开的房间 ID */
  leave(playerId) {
    const id = this.where.get(playerId);
    if (!id) return null;
    this.where.delete(playerId);
    const r = this.rooms.get(id);
    if (r) {
      r.members.delete(playerId);
      if (r.members.size === 0) r.emptySince = this.now();
    }
    return id;
  }
  roomOf(playerId) {
    return this.where.get(playerId) ?? null;
  }
  themeOf(roomId) {
    return this.rooms.get(roomId)?.theme ?? parseRoomId(roomId)?.theme ?? null;
  }
  members(roomId) {
    return [...this.rooms.get(roomId)?.members ?? []];
  }
  online(roomId) {
    return this.rooms.get(roomId)?.members.size ?? 0;
  }
  get total() {
    return this.where.size;
  }
  /** 回收空置超时的房间，返回是否有变化 */
  sweep() {
    let changed = false;
    const now = this.now();
    for (const r of this.rooms.values()) {
      if (r.n !== 1 && r.members.size === 0 && r.emptySince !== null && now - r.emptySince >= this.opts.ttlMs) {
        this.rooms.delete(r.id);
        changed = true;
      }
    }
    return changed;
  }
  list() {
    return [...this.rooms.values()].sort((a, b) => a.theme === b.theme ? a.n - b.n : THEME_IDS.indexOf(a.theme) - THEME_IDS.indexOf(b.theme)).map((r) => ({ id: r.id, theme: r.theme, online: r.members.size, max: this.opts.max }));
  }
};

// server/stats.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
function dayKey(timeZone, date = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
var DailyCoins = class {
  constructor(file, timeZone, now = () => /* @__PURE__ */ new Date()) {
    this.file = file;
    this.timeZone = timeZone;
    this.now = now;
    this.day = dayKey(timeZone, now());
    this.count = 0;
    if (file && existsSync(file)) {
      try {
        const saved = JSON.parse(readFileSync(file, "utf8"));
        if (saved.day === this.day && Number.isInteger(saved.count) && saved.count >= 0) this.count = saved.count;
      } catch {
      }
    }
  }
  file;
  timeZone;
  now;
  day;
  count;
  dirty = false;
  roll() {
    const d = dayKey(this.timeZone, this.now());
    if (d !== this.day) {
      this.day = d;
      this.count = 0;
      this.dirty = true;
    }
  }
  get value() {
    this.roll();
    return this.count;
  }
  add() {
    this.roll();
    this.count++;
    this.dirty = true;
    return this.count;
  }
  /** 定时调用，把计数写回文件 */
  flush() {
    if (!this.file || !this.dirty) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify({ day: this.day, count: this.count }) + "\n");
    this.dirty = false;
  }
};

// server/index.ts
var ACTIONS = ["idle", "walk", "toss", "wish", "sit"];
async function startServer(opts) {
  const rooms = new RoomManager({ max: opts.maxPlayers ?? GAME.room.maxPlayers, ttlMs: opts.emptyRoomTtlMs ?? GAME.room.emptyRoomTtlMs });
  const coins = new DailyCoins(opts.dataDir ? join(opts.dataDir, "coins.json") : null, GAME.stats.resetTimeZone);
  const clients = /* @__PURE__ */ new Map();
  let roomsDirty = true;
  const http = createHttpServer((req, res) => serveStatic(opts.staticDir, req, res));
  const allowedOrigins = process.env.ALLOWED_ORIGINS ? new Set(process.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean)) : null;
  const wss = new WebSocketServer({
    server: http,
    path: GAME.net.wsPath,
    maxPayload: GAME.net.maxMsgBytes,
    verifyClient: ({ origin }) => !allowedOrigins || allowedOrigins.has(origin)
  });
  const send = (c, msg) => {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg));
  };
  const toRoom = (roomId, msg, except) => {
    const data = JSON.stringify(msg);
    for (const id of rooms.members(roomId)) {
      if (id === except) continue;
      const c = clients.get(id);
      if (c && c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
    }
  };
  const statsFor = (roomId) => ({
    t: "stats",
    stats: { online: rooms.online(roomId), onlineTotal: rooms.total, todayCoins: coins.value }
  });
  const sanitizeState = (c, raw) => {
    const s = raw ?? {};
    const p = nearestWalkable(Number.isFinite(s.x) ? s.x : 0, Number.isFinite(s.y) ? s.y : GAME.walkway.plazaMinY + 2);
    return {
      id: c.id,
      nickname: sanitizeRemoteNickname(s.nickname, c.id),
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      facing: s.facing === -1 ? -1 : 1,
      action: ACTIONS.includes(s.action) ? s.action : "idle"
    };
  };
  const enter = (c, roomId) => {
    const prev = rooms.join(roomId, c.id);
    if (prev && prev !== roomId) {
      toRoom(prev, { t: "leave", playerId: c.id });
      toRoom(prev, statsFor(prev));
    }
    const theme = rooms.themeOf(roomId);
    const players = rooms.members(roomId).filter((id) => id !== c.id).map((id) => clients.get(id)?.state).filter((s) => !!s);
    send(c, { t: "welcome", roomId, theme, selfId: c.id, players });
    if (c.state) toRoom(roomId, { t: "join", state: c.state }, c.id);
    toRoom(roomId, statsFor(roomId));
    send(c, { t: "rooms", rooms: rooms.list() });
    roomsDirty = true;
  };
  const leave = (c) => {
    const prev = rooms.leave(c.id);
    clients.delete(c.id);
    if (prev) {
      toRoom(prev, { t: "leave", playerId: c.id });
      toRoom(prev, statsFor(prev));
      roomsDirty = true;
    }
  };
  const handle = (c, msg) => {
    const roomId = rooms.roomOf(c.id);
    switch (msg.t) {
      case "hello": {
        if (roomId) return;
        c.state = sanitizeState(c, msg.state);
        const theme = typeof msg.theme === "string" && isThemeId(msg.theme) ? msg.theme : "garden";
        enter(c, rooms.assign(theme, typeof msg.roomId === "string" ? msg.roomId : void 0));
        return;
      }
      case "switch": {
        if (!roomId || typeof msg.roomId !== "string" || msg.roomId === roomId) return;
        if (rooms.themeOf(msg.roomId) !== rooms.themeOf(roomId)) return send(c, { t: "notice", code: "room_missing" });
        const ok = rooms.canJoin(msg.roomId);
        if (ok !== "ok") return send(c, { t: "notice", code: ok });
        enter(c, msg.roomId);
        return;
      }
      case "state": {
        if (!roomId) return;
        c.state = sanitizeState(c, msg.state);
        toRoom(roomId, { t: "state", state: c.state }, c.id);
        return;
      }
      case "toss": {
        if (!roomId || !c.state) return;
        const now = Date.now();
        if (now - c.lastToss < GAME.toss.cooldownMs - 300) return;
        const t = msg.toss ?? {};
        const nums = [t.fromX, t.fromY, t.toX, t.toY];
        if (!nums.every((v) => typeof v === "number" && Number.isFinite(v))) return;
        if (!canTossAt(t.fromX, t.fromY) || Math.hypot(t.fromX - c.state.x, t.fromY - c.state.y) > 3) return;
        const W2 = GAME.toss.water;
        const toX = Math.min(W2.maxX, Math.max(W2.minX, t.toX));
        const toY = Math.min(W2.maxY, Math.max(W2.minY, t.toY));
        c.lastToss = now;
        coins.add();
        const toss = { playerId: c.id, fromX: t.fromX, fromY: t.fromY, toX, toY, hit: isHit(toX, toY) };
        toRoom(roomId, { t: "toss", toss }, c.id);
        toRoom(roomId, statsFor(roomId));
        return;
      }
      case "emote": {
        if (!roomId || !isEmoteId(msg.emote)) return;
        const now = Date.now();
        if (now - c.lastEmote < GAME.emote.cooldownMs - 300) return;
        c.lastEmote = now;
        toRoom(roomId, { t: "emote", playerId: c.id, emote: msg.emote }, c.id);
        return;
      }
      case "bye":
        c.ws.close();
        return;
    }
  };
  wss.on("connection", (ws) => {
    const c = {
      id: randomBytes(8).toString("hex"),
      ws,
      state: null,
      lastToss: 0,
      lastEmote: 0,
      windowStart: Date.now(),
      windowCount: 0,
      alive: true
    };
    clients.set(c.id, c);
    ws.on("pong", () => c.alive = true);
    ws.on("message", (data) => {
      const now = Date.now();
      if (now - c.windowStart > 1e3) {
        c.windowStart = now;
        c.windowCount = 0;
      }
      if (++c.windowCount > GAME.net.maxMsgPerSec) {
        if (c.windowCount > GAME.net.maxMsgPerSec * 3) ws.close(1008, "rate limit");
        return;
      }
      let msg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg && typeof msg === "object" && typeof msg.t === "string") handle(c, msg);
    });
    ws.on("close", () => leave(c));
    ws.on("error", () => ws.close());
  });
  const heartbeat = setInterval(() => {
    for (const c of clients.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }, 15e3);
  const pusher = setInterval(() => {
    if (rooms.sweep()) roomsDirty = true;
    if (!roomsDirty) return;
    roomsDirty = false;
    const list = { t: "rooms", rooms: rooms.list() };
    const data = JSON.stringify(list);
    for (const c of clients.values()) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      c.ws.send(data);
      const r = rooms.roomOf(c.id);
      if (r) send(c, statsFor(r));
    }
  }, GAME.net.roomsPushMs);
  const flusher = setInterval(() => coins.flush(), 5e3);
  await new Promise((ok) => http.listen(opts.port, opts.host, ok));
  const port = http.address().port;
  return {
    port,
    rooms,
    close: async () => {
      clearInterval(heartbeat);
      clearInterval(pusher);
      clearInterval(flusher);
      coins.flush();
      for (const c of clients.values()) c.ws.terminate();
      await new Promise((ok) => wss.close(() => ok()));
      await new Promise((ok) => http.close(() => ok()));
    }
  };
}
var MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};
function serveStatic(dir, req, res) {
  if (!dir) {
    res.writeHead(404).end();
    return;
  }
  const url = new URL(req.url ?? "/", "http://x");
  const root = resolve(dir);
  let file = resolve(join(root, normalize2(decodeURIComponent(url.pathname))));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync2(file) || statSync(file).isDirectory()) file = join(root, "index.html");
  const type = MIME[extname(file)] ?? "application/octet-stream";
  const cache = file.includes(`${join(root, "assets")}`) ? "public, max-age=31536000, immutable" : "no-cache";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" });
  res.end(readFileSync2(file));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), "../..");
  const host = process.env.HOST ?? "0.0.0.0";
  const staticDir = process.env.STATIC_DIR ?? join(root, "dist");
  const port = Number(process.env.PORT ?? GAME.net.serverPort);
  const dataDir = process.env.DATA_DIR ?? join(root, "data");
  const maxPlayers = process.env.MAX_PLAYERS ? Number(process.env.MAX_PLAYERS) : void 0;
  const s = await startServer({ host, port, dataDir, staticDir: existsSync2(staticDir) ? staticDir : null, maxPlayers });
  console.log(`Turtle Wish Pond server on http://${host}:${s.port}${existsSync2(staticDir) ? "" : " (WebSocket only; run npm run build to serve pages)"}`);
  const stop = () => void s.close().then(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
export {
  startServer
};
