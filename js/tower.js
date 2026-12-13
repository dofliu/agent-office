// 三層樓辦公室（2026-12-13，老師核准的改版提案第二步；第一步是人資機制）。
// 房間照提案分配：
//   3F 決策・會議：大會議室、小會議室、老師辦公室（桌上的文件夾＝老師待辦）
//   2F 辦公：每個有兩人以上的 TEAM 一間辦公室，一個人的 TEAM 合用「專案室」
//   1F 大廳・人資：夥伴辦公室（其他 AI）、人資・培訓教室（人資的座位、培訓座位）、大廳（大螢幕、接待櫃台、沙發、咖啡吧）
// 東側玻璃電梯通三層樓。老師要「更細緻的辦公室、家具與建築模型」：五爪辦公椅、抽屜櫃、雙螢幕、檯燈、隔板、書架上的書、
// 白板、沙發、咖啡機…；建築有樓板、柱子、北面窗帶、南面玻璃帷幕（轉到鏡頭這一側時自動壓低）、入口雨遮與庭園、小風機。
// 外觀有晨光、夜班兩種（js/themes.js 的 tower、towerNight）。
// 樓層之間刻意拉開（像建築的分解圖），從斜上方看得到每一層裡面。
// 靜態物件依材質合併成少數幾個網格（Builder）；跟著座位主人變色、開燈的東西（椅子、隔板、檯燈）每個座位各自一個材質。
// 樓層間距 H 要夠大：鏡頭從南邊斜上方看，上一層的樓板不能擋住北牆的窗與螢幕（北牆看得到的高度 ≈ H − 樓板 − 進深 × tan 俯角）。
// 收：{ P 配色, portrait 直式畫面, people:[{ team, label, ext, hr, color }], teamOrder:[team key], night 夜班, brand 大樓招牌（空字串就不掛）}
// 回傳的欄位和 scenes.js 的其他場景一樣（見 scenes.js 開頭），另外有：
//   rooms[].who 誰坐這間：{ teams:[team key] }、{ ext:true } 其他 AI、{ hr:true } 人資、{ rest:true } 其他人；
//   rooms[].kind 多了 'train'（人資・培訓教室）、'lobby'（大廳）、'boss'（老師辦公室）
//   train 培訓座位、todo 老師桌上文件夾的位置、boards 牆上的小螢幕（培訓教室、兩間會議室）、entry 新來的人從大門走進來
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI = Math.PI, WH = 2.75, SLAB = .32;
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const rng = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// ---------- 合併網格：同一個材質的零件合成一個網格 ----------
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const KEEP = new Set(['position', 'normal', 'uv']);
function mergeParts(list) {
  const gs = list.map(([g, m]) => { const c = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(c.attributes)) if (!KEEP.has(k)) c.deleteAttribute(k); c.clearGroups(); c.applyMatrix4(m); return c; });
  if (gs.length === 1) return gs[0];
  const out = mergeGeometries(gs, false); gs.forEach(g => g.dispose()); return out;
}
class Builder {
  constructor() { this.parts = new Map(); this.st = [new THREE.Matrix4()]; }
  get top() { return this.st[this.st.length - 1]; }
  add(g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.top);
    let a = this.parts.get(mat); if (!a) this.parts.set(mat, a = []); a.push([g, m]); return this;
  }
  at(x, y, z, ry, fn) { this.st.push(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry || 0, 0)), _s.set(1, 1, 1)).premultiply(this.top)); try { fn(); } finally { this.st.pop(); } }
  pt(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
  build(parent) {
    for (const [mat, list] of this.parts) {
      const g = mergeParts(list); if (!g) continue; const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mat.userData.cast !== false && !mat.transparent; mesh.receiveShadow = mat.userData.recv !== false;
      if (mat.userData.order) mesh.renderOrder = mat.userData.order; parent.add(mesh);
    }
    this.parts.clear(); return parent;
  }
}

// 晨光的配色（themes.js 沒給的欄位用這裡的）
const DEF = {
  sky: ['#a9cfe8', '#f7e7d3'], ground: '#a8cf8e', ground2: '#93bf7b', path: '#e8dfcf', terrace: '#ddd5c6', flower: ['#e8705a', '#f2c14e', '#f6f1e7', '#c86fb4'],
  slab: '#e9e4da', fascia: '#c9c0b0', col: '#d9d3c8', wall: '#f7f4ee', wallLow: '#ebe5da', trim: '#8f989f', glass: '#cfe6f2', frost: '#eef5f8',
  carpet: '#cdd6da', carpetLine: '#bec8cc', wood: '#d9bd96', woodLine: '#c4a57e', woodDark: '#a07a55', woodDarkLine: '#8a6742', stone: '#ece8df', stoneDot: '#d1cabd', corridor: '#e4dfd5', corridorDot: '#cbc4b6',
  desk: '#f7f5f0', leg: '#b9c0c6', metal: '#8c949c', chrome: '#c9ced4', cab: '#eeeae2', panel: '#e7e3da', chair: '#7d8792', chairBase: '#454c55', meetChair: '#5d6b7a',
  monitor: '#232931', screen: '#3a4a5a', kbd: '#3b434d', paper: '#ffffff', mug: '#f2f0ea',
  table: '#c8a174', tableLeg: '#3e4651', sofa: '#6f8f96', cushion: '#ece2cc', pillow: '#e0a43a', shelf: '#d8c3a3',
  books: ['#2a9db5', '#e0a43a', '#d9694f', '#5b6bbd', '#4c9a6a', '#ece7dc', '#8a5a44'],
  plantA: '#4f9666', plantB: '#74b27d', plantC: '#3d7f57', pot: '#ece7dc', pot2: '#c88e6c', trunk: '#8b6b4f',
  rugBase: '#f3efe7', lamp: '#e9e4d8', lampOn: '#ffe1a0', glow: '#ffd98a', led: '#fff4dc', wb: '#ffffff',
  sign: '#3f4852', signInk: '#ffffff', emptyBg: '#e6e0d4', emptyInk: '#8a7f6c', turbine: '#f4f5f6', steel: '#8d96a0', carFloor: '#6b7480', frame: '#2a2f36',
  accent: { partner: '#7d6ddb', train: '#d9694f', lobby: '#2a9db5', meet: '#d59b3c', boss: '#65717e', share: '#3f9480', office: '#4f8bc9' },
  night: false
};

export function tower({ P: P0 = {}, portrait = false, people = [], teamOrder = [], night = false, brand = '' }) {
  const C = { ...DEF, ...P0, accent: { ...DEF.accent, ...(P0.accent || {}) } }, NIGHT = night || !!C.night;
  const G = new THREE.Group(), B = new Builder(), mats = new Map(), GC = new Map(), rotors = [], lights = [];
  // ---------- 材質、幾何、貼圖 ----------
  const M = (key, color, o = {}) => {
    const k = key + '|' + color; let m = mats.get(k); if (m) return m;
    if (o.basic) m = new THREE.MeshBasicMaterial({ color, map: o.map || null, alphaMap: o.alpha || null, transparent: !!(o.alpha || o.op), opacity: o.op || 1, depthWrite: !(o.alpha || o.op), toneMapped: o.tone !== false });
    else m = new THREE.MeshStandardMaterial({ color, map: o.map || null, roughness: o.rough ?? .8, metalness: o.metal ?? 0, emissive: o.emis || '#000000', emissiveIntensity: o.ei ?? 1 });
    if (o.glass) { m.transparent = true; m.opacity = o.glass; m.depthWrite = false; m.roughness = .06; m.metalness = .1; m.userData.cast = false; m.userData.recv = false; m.userData.order = 6; }
    if (o.add) { m.blending = THREE.AdditiveBlending; m.transparent = true; m.depthWrite = false; m.userData.cast = false; m.userData.recv = false; m.userData.order = 4; }
    if (o.decal) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.userData.cast = false; m.userData.recv = false; m.userData.order = 2; }
    if (o.cast === false) m.userData.cast = false; if (o.recv === false) m.userData.recv = false;
    mats.set(k, m); return m;
  };
  const gk = (k, f) => { let g = GC.get(k); if (!g) GC.set(k, g = f()); return g; };
  const bx = (w, h, d) => gk('b' + [w, h, d], () => new THREE.BoxGeometry(w, h, d));
  const rb = (w, h, d, r = .02, s = 1) => gk('r' + [w, h, d, r, s], () => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2, h / 2, d / 2) * .98));
  const cy = (rt, rbt, h, n = 14) => gk('c' + [rt, rbt, h, n], () => new THREE.CylinderGeometry(rt, rbt, h, n));
  const sp = (r, a = 10, b = 7) => gk('s' + [r, a, b], () => new THREE.SphereGeometry(r, a, b));
  const ic = (r, d = 1) => gk('i' + [r, d], () => new THREE.IcosahedronGeometry(r, d));
  const cone = (r, h, n = 12) => gk('k' + [r, h, n], () => new THREE.ConeGeometry(r, h, n));
  const pad = (w, d, r, h) => gk('p' + [w, d, r, h], () => {   // 圓角長方形的板子，平放，y 從 0 到 h
    const s = new THREE.Shape(), x = -w / 2, y = -d / 2; r = Math.max(.001, Math.min(r, w / 2 - .001, d / 2 - .001));
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-PI / 2); return g; });
  const flat = gk('flat', () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2); return g; });
  const disc = gk('disc', () => { const g = new THREE.CircleGeometry(.5, 28); g.rotateX(-PI / 2); return g; });
  const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const texWood = (base, line, plank = 32) => tex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(7);
    for (let y = 0; y < h; y += plank) { let x = -r() * 80; while (x < w) { const pw = 80 + r() * 100; g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '70,45,20'},${.03 + r() * .07})`; g.fillRect(x, y, pw, plank);
      g.strokeStyle = `rgba(70,45,20,${.04 + r() * .05})`; g.lineWidth = 1; for (let k = 0; k < 3; k++) { const yy = y + 4 + r() * (plank - 8); g.beginPath(); g.moveTo(x + 4, yy); g.bezierCurveTo(x + pw * .3, yy + r() * 4 - 2, x + pw * .7, yy + r() * 4 - 2, x + pw - 4, yy); g.stroke(); }
      g.fillStyle = line; g.fillRect(x + pw - 1, y, 1.5, plank); x += pw; } g.fillStyle = line; g.fillRect(0, y, w, 1.2); } }, true);
  const texCarpet = (base, line) => tex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(3);
    for (let i = 0; i < 3200; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '30,40,50'},${.03 + r() * .05})`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (const [a, b] of [[0, 0], [128, 128]]) { g.fillStyle = `rgba(30,40,50,.035)`; g.fillRect(a, b, 128, 128); }
    g.fillStyle = line; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h); g.fillRect(0, 128, w, 1.5); g.fillRect(128, 0, 1.5, h); }, true);
  const texStone = (base, dot) => tex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(11);
    for (let i = 0; i < 600; i++) { g.fillStyle = r() < .6 ? dot : 'rgba(255,255,255,.7)'; g.globalAlpha = .2 + r() * .5; g.beginPath(); g.arc(r() * w, r() * h, .6 + r() * 2.2, 0, 7); g.fill(); }
    g.globalAlpha = .5; g.fillStyle = dot; g.fillRect(0, 0, w, 1.2); g.fillRect(0, 0, 1.2, h); g.globalAlpha = 1; }, true);
  const texRadial = () => { const t = tex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2 - 1); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, '#a8a8a8'); gr.addColorStop(.7, '#2c2c2c'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }); t.colorSpace = THREE.NoColorSpace; return t; };
  const radial = texRadial();
  // 窗外的景色：晨光是天空、雲和遠山；夜班是夜空、星星和遠方城市的燈
  const texView = () => tex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, C.sky[0]); gr.addColorStop(1, C.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(5);
    if (NIGHT) {
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${.3 + r() * .6})`; g.fillRect(r() * w, r() * h * .6, 1.5, 1.5); }
      let x = 0; while (x < w) { const bw = 30 + r() * 70, bh = 30 + r() * 110; g.fillStyle = '#0c1424'; g.fillRect(x, h - bh, bw, bh);
        for (let yy = h - bh + 8; yy < h - 6; yy += 12) for (let xx = x + 5; xx < x + bw - 6; xx += 10) if (r() < .32) { g.fillStyle = r() < .7 ? 'rgba(255,214,140,.9)' : 'rgba(190,220,255,.8)'; g.fillRect(xx, yy, 4, 5); }
        x += bw + 4 + r() * 12; }
    } else {
      g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 9; i++) { const cx = r() * w, cyy = 30 + r() * 80; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + k * 18 - 36, cyy + (k % 2) * 6, 26 + r() * 14, 12 + r() * 6, 0, 0, 7); g.fill(); } }
      g.fillStyle = '#9dbd9a'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 46 - Math.sin(x / 90) * 18 - Math.sin(x / 37) * 7); g.lineTo(w, h); g.fill();
      g.fillStyle = '#7fa684'; for (let i = 0; i < 26; i++) { const tx = r() * w, th = 22 + r() * 26; g.beginPath(); g.ellipse(tx, h - 30 - th / 2, 10 + r() * 8, th / 2, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 4; i++) { const tx = 80 + i * 260 + r() * 60, ty = h - 70 - r() * 20; g.fillRect(tx - 1, ty, 2, 40); for (let k = 0; k < 3; k++) { g.save(); g.translate(tx, ty); g.rotate(k * 2.094 + i); g.fillRect(-1, -22, 2, 22); g.restore(); } }
    }
  }, true);
  const viewTex = texView();
  // 文字牌（面向 +z）；同樣的字和顏色共用一張貼圖
  const signCache = new Map();
  const plate = (text, h, bg, fg, weight = 800) => {
    const key = [text, bg, fg, weight].join('|'); let s = signCache.get(key);
    if (!s) { const c0 = document.createElement('canvas').getContext('2d'); c0.font = `${weight} 60px ${FONT}`; const w = Math.ceil(c0.measureText(text).width) + 64;
      const t = tex(w, 96, x => { if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, 96, 26); x.fill(); } x.fillStyle = fg; x.font = `${weight} 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 51); });
      s = { w, mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }) }; signCache.set(key, s); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * s.w / 96, h), s.mat); m.renderOrder = 3; return m;
  };
  const put = (obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; G.add(obj); return obj; };
  const floorRect = (mat, x0, z0, x1, z1, y, tile) => { const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
    if (tile) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile); g.rotateX(-PI / 2); B.add(g, mat, (x0 + x1) / 2, y, (z0 + z1) / 2); };
  const blob = (x, y, z, w, d, k = 1) => B.add(flat, M('blob' + k, C.frame, { basic: true, alpha: radial, op: (NIGHT ? .55 : .3) * k, decal: true }), x, y + .012, z, 0, 0, 0, w, 1, d);
  const pool = (x, y, z, r, k = 1) => { if (NIGHT) B.add(flat, M('pool' + k, C.glow, { basic: true, alpha: radial, op: .5 * k, add: true }), x, y + .02, z, 0, 0, 0, r * 2, 1, r * 2); };

  // 常用材質（小東西不投影：影子貼圖的一格比它們還大，投了也看不出來，只是多畫）
  const mm = {
    leg: M('leg', C.leg, { rough: .45, metal: .45 }), metal: M('metal', C.metal, { rough: .4, metal: .5 }), chrome: M('chrome', C.chrome, { rough: .25, metal: .8, cast: false }),
    desk: M('desk', C.desk, { rough: .5 }), cab: M('cab', C.cab, { rough: .6 }), mon: M('mon', C.monitor, { rough: .35 }), scr: M('scr', C.screen, { basic: true }),
    kbd: M('kbd', C.kbd, { rough: .7, cast: false }), paper: M('paper', C.paper, { rough: .9, cast: false }), mug: M('mug', C.mug, { rough: .5, cast: false }), base: M('chairBase', C.chairBase, { rough: .45, metal: .4 }),
    caster: M('caster', '#2a2d33', { rough: .6, cast: false }), table: M('table', C.table, { rough: .45 }), tleg: M('tableLeg', C.tableLeg, { rough: .55, metal: .2 }),
    shelf: M('shelf', C.shelf, { rough: .7 }), pot: M('pot', C.pot, { rough: .7 }), pot2: M('pot2', C.pot2, { rough: .8 }), trunk: M('trunk', C.trunk, { rough: .9 }),
    plA: M('plA', C.plantA, { rough: .9 }), plB: M('plB', C.plantB, { rough: .9 }), plC: M('plC', C.plantC, { rough: .9 }), soil: M('soil', '#5a4636', { rough: 1 }),
    wall: M('wall', C.wall, { rough: .92 }), wallLow: M('wallLow', C.wallLow, { rough: .92 }), trim: M('trim', C.trim, { rough: .45, metal: .35 }), frame: M('frame', C.frame, { rough: .45, metal: .3 }),
    glass: M('glass', C.glass, { glass: .16 }), frost: M('frost', C.frost, { glass: .5 }), view: M('view', '#ffffff', { basic: true, map: viewTex }),
    led: M('led', C.led, { basic: true }), wb: M('wb', C.wb, { rough: .3 }), cush: M('cush', C.cushion, { rough: 1 }), meetChair: M('meetChair', C.meetChair, { rough: .85 }),
    lampOn: M('lampOn', C.lampOn, { emis: NIGHT ? C.lampOn : '#000000', ei: NIGHT ? 1.2 : 0, rough: .5 }), steel: M('steel', C.steel, { rough: .4, metal: .5 })
  };

  // ---------- 家具 ----------
  // 五爪辦公椅（人面向 -z，椅背在 +z）；mat 是椅墊與椅背（要跟著 TEAM 換色時傳每個座位自己的材質）
  const chair = (x, y, z, rot, mat, o = {}) => B.at(x, y, z, rot, () => {
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; B.add(bx(.045, .035, .3), mm.base, Math.sin(a) * .15, .075, Math.cos(a) * .15, 0, a, 0); B.add(sp(.033, 6, 3), mm.caster, Math.sin(a) * .29, .034, Math.cos(a) * .29); }
    B.add(cy(.055, .055, .06, 10), mm.base, 0, .1, 0); B.add(cy(.024, .024, .3, 8), mm.chrome, 0, .27, 0);
    B.add(rb(.5, .085, .48, .035, 1), mat, 0, .438, 0);
    B.add(bx(.06, .34, .035), mm.base, 0, .6, .25, -.12); B.add(rb(.47, o.high ? .7 : .5, .075, .035, 1), mat, 0, o.high ? .93 : .82, .28, -.1);
    if (!o.noArms) for (const s of [-1, 1]) { B.add(bx(.03, .19, .03), mm.base, s * .27, .56, .03); B.add(bx(.07, .03, .26), mm.base, s * .27, .665, .03); }
  });
  const smallPlant = (x, y, z, k = 0) => { B.add(cy(.055, .042, .09, 10), k % 2 ? mm.pot2 : mm.pot, x, y + .045, z); B.add(ic(.075, 1), mm.plA, x, y + .15, z); B.add(ic(.055, 1), mm.plB, x + .04, y + .21, z + .02); B.add(ic(.05, 1), mm.plC, x - .03, y + .19, z - .03); };
  const mugAt = (x, y, z, c) => { B.add(cy(.037, .033, .095, 12), c || mm.mug, x, y + .048, z); B.add(bx(.012, .05, .04), c || mm.mug, x + .045, y + .05, z); };
  const bookM = c => M('bk' + c, c, { rough: .85, cast: false });
  const books = (x, y, z, n, r, ry = 0) => B.at(x, y, z, ry, () => { let px = 0; for (let i = 0; i < n; i++) { const bw = .03 + r() * .03, bh = .17 + r() * .07, c = C.books[Math.floor(r() * C.books.length)];
    B.add(bx(bw, bh, .15), bookM(c), px, bh / 2, 0); px += bw + .004; } });
  // 辦公桌一套：人坐在 (x, z) 面向 rot，桌子在前面。主螢幕由 office.js 放（座位前方 0.86 m、高 1.04 m），這裡畫桌子、隔板、副螢幕、鍵盤、抽屜櫃、檯燈、小東西。
  // 回傳 deco：tint（隔板、椅子跟著座位主人的 TEAM 變色）、empty（沒人時的「空位」牌）、lamp（主人工作中才亮）、glow（檯燈的光）
  const deskUnit = (x, fy, z, rot, i) => {
    const r = rng(i * 7919 + 101), panelM = M('panel' + i, C.panel, { rough: .95 }), seatM = M('seat' + i, C.chair, { rough: .9 }), lampM = M('lamp' + i, C.lamp, { rough: .5, emis: '#000000' });
    let glowAt, emptyAt;
    B.at(x, fy, z, rot, () => {
      const dz = -.8;
      B.add(rb(1.4, .04, .72, .015, 1), mm.desk, 0, .735, dz);
      for (const s of [-1, 1]) { B.add(bx(.05, .04, .66), mm.leg, s * .64, .02, dz); B.add(bx(.05, .69, .05), mm.leg, s * .64, .36, dz); B.add(bx(.05, .04, .6), mm.leg, s * .64, .695, dz); }
      B.add(bx(1.22, .28, .018), mm.leg, 0, .53, dz - .3);
      B.add(rb(1.4, .42, .035, .015, 1), panelM, 0, .96, dz - .38);   // 隔板（TEAM 色）
      B.add(bx(1.4, .02, .045), mm.leg, 0, 1.18, dz - .38);
      B.add(rb(.42, .56, .52, .02, 1), mm.cab, .43, .295, dz + .02); for (let k = 0; k < 3; k++) B.add(bx(.16, .016, .014), mm.chrome, .43, .14 + k * .175, dz + .285);
      B.at(.58, 0, dz - .1, -.5, () => { B.add(cy(.06, .07, .012, 12), mm.mon, 0, .762, 0); B.add(bx(.03, .17, .025), mm.mon, 0, .85, -.01); B.add(rb(.38, .24, .024, .008, 1), mm.mon, 0, 1.0, .005); B.add(bx(.35, .21, .004), mm.scr, 0, 1.0, .018); });
      B.add(rb(.44, .018, .14, .006, 1), mm.kbd, -.02, .763, dz + .2); B.add(sp(.03, 8, 4), mm.kbd, .3, .765, dz + .22, 0, 0, 0, 1, .45, 1.4);
      // 檯燈（主人工作中才亮）
      B.add(cy(.07, .08, .02, 14), mm.metal, -.58, .765, dz - .18); B.add(bx(.018, .34, .018), mm.metal, -.58, .93, dz - .18, .25, 0, 0); B.add(bx(.018, .26, .018), mm.metal, -.58, 1.12, dz - .06, -.9, 0, 0);
      B.add(cy(.05, .085, .08, 14), lampM, -.58, 1.08, dz + .05, -.35, 0, 0);
      glowAt = B.pt(-.5, .758, dz + .12);
      // 桌上的小東西（每張桌不一樣）
      const pick = Math.floor(r() * 4);
      if (pick === 0) { mugAt(.18, .755, dz + .05); B.add(bx(.22, .025, .3), mm.paper, -.3, .768, dz + .1, 0, .2, 0); }
      else if (pick === 1) { smallPlant(-.3, .755, dz - .2, i); mugAt(.2, .755, dz + .02, M('mug2', C.pillow, { rough: .5 })); }
      else if (pick === 2) { books(-.36, .755, dz - .22, 4, r, PI / 2); B.add(bx(.22, .02, .3), mm.paper, .18, .766, dz + .05, 0, -.15, 0); }
      else { B.add(rb(.12, .09, .02, .006, 1), mm.frame, -.32, .8, dz - .25, -.2, .3, 0); mugAt(.16, .755, dz + .03); }
      emptyAt = B.pt(0, .86, dz + .12);
    });
    chair(x, fy, z, rot, seatM);
    const glow = put(new THREE.Mesh(disc, M('deskGlow', C.glow, { basic: true, alpha: radial, op: .55, add: true })), glowAt.x, glowAt.y + .004, glowAt.z); glow.scale.set(.9, 1, .9); glow.visible = false;
    const empty = put(plate('空位', .16, C.emptyBg, C.emptyInk), emptyAt.x, emptyAt.y, emptyAt.z, rot);
    blob(x, fy, z - .05 * Math.cos(rot), 1.6, 1.6, .7);
    return { tint: [[panelM, .58, C.panel], [seatM, .1, C.chair]], empty, lamp: lampM, glow };
  };
  const plant = (x, y, z, s = 1, kind = 'bush', seed = 1) => B.at(x, y, z, 0, () => {
    const r = rng(seed * 131 + 7);
    if (kind === 'tree') {
      B.add(cy(.2 * s, .15 * s, .36 * s, 16), mm.pot, 0, .18 * s, 0); B.add(cy(.18 * s, .18 * s, .02, 16), mm.soil, 0, .355 * s, 0);
      B.add(cy(.022 * s, .032 * s, .9 * s, 8), mm.trunk, 0, .78 * s, 0);
      for (let i = 0; i < 9; i++) B.add(ic(.2 * s, 1), [mm.plA, mm.plB, mm.plC][i % 3], (r() - .5) * .5 * s, (1.1 + r() * .65) * s, (r() - .5) * .5 * s, r() * 3, r() * 3, 0, .8 + r() * .5);
    } else if (kind === 'snake') {
      B.add(rb(.3 * s, .32 * s, .3 * s, .04, 1), mm.pot2, 0, .16 * s, 0);
      for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, d = .06 * s; B.add(cone(.035 * s, (.55 + r() * .3) * s, 5), i % 2 ? mm.plC : mm.plA, Math.sin(a) * d, (.55 + r() * .1) * s, Math.cos(a) * d, (r() - .5) * .3, 0, (r() - .5) * .3); }
    } else if (kind === 'monstera') {
      B.add(cy(.22 * s, .17 * s, .34 * s, 16), mm.pot, 0, .17 * s, 0);
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + r(), d = .18 * s; B.add(sp(.17 * s, 10, 6), i % 2 ? mm.plA : mm.plC, Math.sin(a) * d, (.55 + r() * .35) * s, Math.cos(a) * d, .5 + r() * .4, a, 0, 1, .22, 1.4); }
    } else {
      B.add(cy(.19 * s, .14 * s, .3 * s, 14), mm.pot, 0, .15 * s, 0);
      for (let i = 0; i < 7; i++) B.add(ic(.19 * s, 1), [mm.plA, mm.plB, mm.plC][i % 3], (r() - .5) * .34 * s, (.42 + r() * .34) * s, (r() - .5) * .34 * s, r() * 3, r() * 3, 0, .75 + r() * .5);
    }
  });
  const sofa = (x, y, z, rot, w, col, pillow = C.pillow) => B.at(x, y, z, rot, () => {   // 人坐著面向 -z
    const m = M('sofa' + col, col, { rough: .95 });
    B.add(rb(w, .26, .84, .08, 2), m, 0, .24, 0); B.add(rb(w, .5, .2, .09, 2), m, 0, .58, .33);
    for (const s of [-1, 1]) { B.add(rb(.18, .4, .84, .08, 2), m, s * (w / 2 - .09), .43, 0); B.add(cy(.025, .02, .12, 8), mm.leg, s * (w / 2 - .12), .06, -.32); B.add(cy(.025, .02, .12, 8), mm.leg, s * (w / 2 - .12), .06, .32); }
    const n = w > 1.5 ? 2 : 1, cw = (w - .4) / n;
    for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * cw; B.add(rb(cw - .04, .13, .6, .05, 2), mm.cush, cx, .43, -.07); B.add(rb(cw - .06, .36, .13, .06, 2), mm.cush, cx, .69, .2, -.12); }
    B.add(rb(.32, .3, .1, .05, 2), M('pillow' + pillow, pillow, { rough: 1 }), -(w / 2 - .4), .66, .1, -.2, .25, 0);
  });
  const sofaSeats = (x, z, rot, w) => { const n = w > 1.5 ? 2 : 1, cw = (w - .4) / n, out = []; for (let i = 0; i < n; i++) { const ox = (i - (n - 1) / 2) * cw, oz = -.05;   // 沙發的區域座標轉成場景座標
    out.push({ x: x + ox * Math.cos(rot) + oz * Math.sin(rot), z: z - ox * Math.sin(rot) + oz * Math.cos(rot), rot }); } return out; };
  const coffeeTable = (x, y, z, r0, rect) => { if (rect) { B.add(rb(rect[0], .04, rect[1], .02, 1), mm.table, x, y + .4, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(bx(.04, .38, .04), mm.tleg, x + sx * (rect[0] / 2 - .08), y + .19, z + sz * (rect[1] / 2 - .08)); }
    else { B.add(cy(r0, r0, .04, 28), mm.table, x, y + .4, z); B.add(cy(r0 * .55, r0 * .65, .38, 20), M('ctBase', C.cab, { rough: .6 }), x, y + .19, z); }
    B.add(bx(.22, .03, .3), M('mag', C.books[0], { rough: .8 }), x - .08, y + .435, z + .02, 0, .3, 0); mugAt(x + .14, y + .42, z - .06); blob(x, y, z, (rect ? rect[0] : r0 * 2) + .6, (rect ? rect[1] : r0 * 2) + .6, .8); };
  const shelf = (x, y, z, w, h, seed, ry = 0, binders = false) => B.at(x, y, z, ry, () => {   // 背板貼在 -z（靠牆），書朝 +z
    const r = rng(seed); B.add(bx(w, h, .03), mm.shelf, 0, h / 2, -.15); for (const s of [-1, 1]) B.add(rb(.035, h, .32, .01, 1), mm.shelf, s * (w / 2 - .018), h / 2, 0);
    const lv = Math.max(3, Math.round(h / .42));
    for (let i = 0; i <= lv; i++) { const yy = .05 + i * (h - .08) / lv; B.add(bx(w - .05, .03, .3), mm.shelf, 0, yy, 0); if (i === lv) break;
      let px = -w / 2 + .06; const end = w / 2 - .06;
      while (px < end - .06) {
        if (binders && i === 1) { const c = C.books[Math.floor(r() * 4)]; B.add(bx(.07, .3, .24), M('bd' + c, c, { rough: .7, cast: false }), px + .035, yy + .165, .01); B.add(bx(.04, .06, .005), mm.paper, px + .035, yy + .22, .13); px += .075; continue; }
        if (r() < .05) { B.add(sp(.06, 8, 5), M('orn', C.accent.lobby, { rough: .4, cast: false }), px + .08, yy + .075, 0); px += .2; continue; }
        const bw = .028 + r() * .04, bh = .19 + r() * .14, c = C.books[Math.floor(r() * C.books.length)], lean = r() < .08 ? .25 : 0;
        if (r() < .9) B.add(bx(bw, bh, .2), bookM(c), px + bw / 2, yy + .015 + bh / 2, .01, 0, 0, lean); px += bw + (r() < .1 ? .1 : .005); }
    }
  });
  const whiteboard = (x, y, z, w, rot) => B.at(x, y, z, rot, () => {   // 有輪子的白板，板面朝 +z
    for (const s of [-1, 1]) { B.add(bx(.04, 1.75, .04), mm.metal, s * (w / 2 + .03), .875, 0); B.add(bx(.05, .04, .5), mm.metal, s * (w / 2 + .03), .06, 0); for (const zz of [-.22, .22]) B.add(sp(.03, 6, 3), mm.caster, s * (w / 2 + .03), .03, zz); }
    B.add(rb(w + .04, .98, .04, .015, 1), mm.trim, 0, 1.28, 0); B.add(bx(w, .92, .01), mm.wb, 0, 1.28, .022);
    const r = rng(Math.round(x * 97 + z * 13) >>> 0), cols = [C.accent.lobby, C.accent.train, C.accent.meet, '#3a424c'];
    for (let i = 0; i < 7; i++) B.add(bx(.18 + r() * w * .4, .02, .004), M('mk' + (i % 4), cols[i % 4], { rough: .6, cast: false }), -w * .18 + (r() - .5) * w * .3, 1.62 - i * .1, .03);
    for (let i = 0; i < 4; i++) B.add(bx(.12, .12, .004), M('note' + (i % 3), ['#f7e26b', '#f6a5c0', '#a6e3f0'][i % 3], { rough: .8, cast: false }), w * .28 + (i % 2) * .15, 1.55 - Math.floor(i / 2) * .16, .03);
    B.add(bx(w * .5, .03, .07), mm.trim, 0, .8, .04);
  });
  const cabinet = (x, y, z, w, rot, h = .78) => B.at(x, y, z, rot, () => {   // 矮櫃，門朝 +z
    B.add(rb(w, h, .45, .02, 1), mm.cab, 0, h / 2 + .03, 0); B.add(bx(w + .02, .03, .47), mm.table, 0, h + .045, 0);
    const n = Math.max(1, Math.round(w / .5)); for (let i = 0; i < n; i++) { const xx = -w / 2 + (i + .5) * w / n; B.add(bx(.012, h - .12, .005), mm.trim, xx + w / n / 2 - .003, h / 2 + .03, .227); B.add(bx(.015, .12, .02), mm.chrome, xx + w / n / 2 - .06, h / 2 + .1, .235); }
  });
  const floorLamp = (x, y, z) => { B.add(cy(.14, .16, .03, 16), mm.metal, x, y + .015, z); B.add(cy(.014, .014, 1.45, 8), mm.metal, x, y + .75, z); B.add(cy(.16, .22, .28, 18), mm.lampOn, x, y + 1.55, z); pool(x, y, z, 1.4); };
  const printer = (x, y, z, rot) => B.at(x, y, z, rot, () => { B.add(rb(.62, .6, .5, .03, 1), mm.cab, 0, .3, 0); B.add(rb(.58, .32, .46, .03, 1), M('printer', '#dfe3e6', { rough: .5 }), 0, .76, 0); B.add(bx(.3, .02, .2), mm.paper, .05, .93, .05); B.add(bx(.14, .05, .02), M('lcd', '#2a9db5', { basic: true }), -.18, .9, .23); });
  const roundTable = (x, y, z, r0) => { B.add(cy(r0, r0, .04, 28), mm.desk, x, y + .72, z); B.add(cy(.04, .04, .68, 10), mm.leg, x, y + .36, z); B.add(cy(.26, .28, .03, 20), mm.leg, x, y + .015, z); blob(x, y, z, r0 * 2 + .6, r0 * 2 + .6, .8); };
  const rug = (x, y, z, w, d, col, r = .3) => B.add(pad(w, d, r, .012), M('rug' + col, col, { rough: 1, cast: false }), x, y + .004, z);
  const turbine = (x, y, z, h, rr, rot = 0, sp0 = .9) => {   // 風機：塔、機艙、三片葉片（葉片由 tick 轉）
    const mt = M('turb', C.turbine, { rough: .35 });
    B.add(cy(.035 * h / 2, .07 * h / 2, h, 14), mt, x, y + h / 2, z); B.at(x, y, z, rot, () => B.add(rb(.12 * h / 2, .12 * h / 2, .32 * h / 2, .03, 1), mt, 0, y * 0 + h + .02, .02));
    const g = new THREE.Group(); g.position.set(x + Math.sin(rot) * .2 * h / 2, y + h + .02, z + Math.cos(rot) * .2 * h / 2); g.rotation.y = rot; G.add(g);
    const blade = new THREE.Mesh(gk('blade' + rr, () => { const s = new THREE.Shape(); s.moveTo(-.04 * rr, 0); s.quadraticCurveTo(-.09 * rr, .35 * rr, -.015 * rr, rr); s.lineTo(.015 * rr, rr); s.quadraticCurveTo(.05 * rr, .3 * rr, .04 * rr, 0); return new THREE.ExtrudeGeometry(s, { depth: .02 * rr, bevelEnabled: false }); }), mt);
    for (let i = 0; i < 3; i++) { const b = blade.clone(); b.rotation.z = i * 2.094; b.castShadow = true; g.add(b); }
    const hub = new THREE.Mesh(sp(.06 * rr + .02, 12, 8), mt); hub.scale.z = 1.4; g.add(hub); rotors.push({ obj: g, sp: sp0 });
  };

  // ---------- 房間配置：誰坐哪一層、每間多寬 ----------
  // D 進深（房間＋南側走廊 COR）、H 樓層間距（橫式俯角 0.47、直式 0.55 時北牆分別看得到 2.9 m、2.2 m 高）、pitch 桌距、side 辦公室側邊的空間、gar 南邊庭院、GW 西邊庭院
  const L = portrait ? { D: 8.0, COR: 1.5, H: 7.6, pitch: 1.5, side: 1.0, gar: 3.0, GW: 1.8 } : { D: 7.6, COR: 1.6, H: 7.4, pitch: 1.6, side: 2.4, gar: 3.6, GW: 3.4 };
  const ZN = -L.D / 2, ZF = L.D / 2, ZS = ZF - L.COR, ZC = (ZS + ZF) / 2, RD = ZS - ZN, TVY = portrait ? 1.42 : 1.62;   // TVY 牆上螢幕中心的高度
  const rank = k => { const i = teamOrder.indexOf(k); return i < 0 ? 99 : i; };
  const extP = people.filter(p => p.ext && !p.hr), staff = people.filter(p => !p.ext && !p.hr);   // 人資坐培訓教室，其他 AI 坐夥伴辦公室
  const byTeam = new Map(); for (const p of staff) { if (!byTeam.has(p.team)) byTeam.set(p.team, []); byTeam.get(p.team).push(p); }
  const teamList = [...byTeam.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const own = teamList.filter(([, l]) => l.length >= 2).slice(0, portrait ? 2 : 3), ownKeys = new Set(own.map(([k]) => k)), shared = staff.filter(p => !ownKeys.has(p.team));
  const officeSize = n => { const seats = Math.max(2, n + 1), rows = seats <= (portrait ? 2 : 4) ? 1 : 2, cols = Math.ceil(seats / rows);   // 多一個空位給新人
    return { rows, cols, w: Math.max(portrait ? 3.8 : 5, cols * L.pitch + L.side + .6) }; };
  const office = (id, label, who, list, accent) => ({ id, kind: 'office', label, who, n: list.length, accent, size: officeSize(list.length), w: officeSize(list.length).w });
  const F2 = own.map(([k, l]) => office('o:' + k, `${l[0].label || k} 辦公室`, { teams: [k] }, l, l[0].color || C.accent.office));
  if (shared.length || !F2.length) F2.push(office('o:share', '專案室', { rest: true }, shared, C.accent.share));
  const F1 = [];
  if (extP.length) F1.push(office('o:partner', '夥伴辦公室', { ext: true }, extP, C.accent.partner));
  F1.push({ id: 'hr', kind: 'train', label: '人資・培訓教室', who: { hr: true }, accent: C.accent.train, w: portrait ? 4.8 : 7.8 });
  F1.push({ id: 'lobby', kind: 'lobby', label: '大廳', accent: C.accent.lobby, w: portrait ? 4.8 : 8.2 });
  const F3 = [{ id: 'meetA', kind: 'meet', label: '大會議室', cap: portrait ? 10 : 12, accent: C.accent.meet, w: portrait ? 5.2 : 8.8 },
    { id: 'meetB', kind: 'meet', label: '小會議室', cap: 6, accent: C.accent.meet, w: portrait ? 4.2 : 5.8 },
    { id: 'boss', kind: 'boss', label: '老師辦公室', accent: C.accent.boss, w: portrait ? 4.6 : 6.8 }];
  const FLOORS = [{ tag: '1F', name: '大廳・人資', rooms: F1 }, { tag: '2F', name: '辦公', rooms: F2 }, { tag: '3F', name: '決策・會議', rooms: F3 }];
  // 每層一樣寬（W）；比較窄的樓層把多出來的寬度依 FLEX 分給房間（大廳、辦公室、大會議室多分一點，它們的家具會跟著寬度增加）。
  // 橫式畫面很寬（約 2.3～2.5：1），三層樓的高度決定縮放，所以大樓加寬不會讓人物變小；至少 32 m 寬才不會在畫面中間只佔一小塊。
  const FLEX = R => R.kind === 'meet' ? (R.cap > 8 ? 1 : .6) : ({ lobby: 1.5, office: 1, train: .7, boss: .8 })[R.kind] || 1;
  const W = Math.max(portrait ? 12.5 : 32, ...FLOORS.map(f => f.rooms.reduce((s, r) => s + r.w, 0))), X0 = -W / 2, X1 = W / 2;
  for (const [fi, f] of FLOORS.entries()) { const extra = W - f.rooms.reduce((s, r) => s + r.w, 0), fs = f.rooms.reduce((s, r) => s + FLEX(r), 0); let x = X0;
    for (const R of f.rooms) { R.w += extra * FLEX(R) / fs; R.x0 = x; R.x1 = x + R.w; R.xc = x + R.w / 2; R.fi = fi; R.fy = fi * L.H; x += R.w;
      if (R.kind === 'train') R.boardX = portrait ? R.xc - .5 : R.x0 + (R.w - 2.6) / 2; } }   // 培訓教室：螢幕與培訓桌的中心（右邊留給人資的座位）
  const TOPY = 2 * L.H + WH;

  // ---------- 可走範圍與擋路的東西（每層一份） ----------
  const EW = 1.8, ED = 1.5, EX = X1 + .32 + EW / 2, EZ = ZC;
  const entX = FLOORS[0].rooms.find(r => r.id === 'lobby').xc + (portrait ? .2 : .9);   // 大門
  const levels = FLOORS.map((f, fi) => ({ y: fi * L.H, blocks: [],
    walk: (x, z) => (x > X0 + .22 && x < X1 - .18 && z > ZN + .26 && z < ZF - .2) || (fi === 0 && x > X0 - L.GW + .8 && x < X1 + .2 && z >= ZF - .2 && z < ZF + L.gar - .35) }));
  const blk = (fi, x0, z0, x1, z1) => levels[fi].blocks.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  const walls = [], desks = [], rest = [], stands = [], train = [], boards = [], rooms = [];
  const wallGroup = (fi, nx, nz, cut) => { const g = new THREE.Group(); g.position.y = fi * L.H; G.add(g); walls.push({ obj: g, nx, nz, cut }); return { g, b: new Builder() }; };

  // ---------- 建築：樓板、地板、牆、帷幕、柱子 ----------
  const fl = { carpet: M('fCarpet', '#ffffff', { map: texCarpet(C.carpet, C.carpetLine), rough: 1, cast: false }), wood: M('fWood', '#ffffff', { map: texWood(C.wood, C.woodLine), rough: .7, cast: false }),
    dark: M('fDark', '#ffffff', { map: texWood(C.woodDark, C.woodDarkLine, 40), rough: .65, cast: false }), stone: M('fStone', '#ffffff', { map: texStone(C.stone, C.stoneDot), rough: .55, cast: false }),
    cor: M('fCor', '#ffffff', { map: texStone(C.corridor, C.corridorDot), rough: .6, cast: false }) };
  const kindFloor = { office: 'carpet', train: 'carpet', meet: 'wood', boss: 'dark', lobby: 'stone' };
  const colXs = []; { const n = Math.max(3, Math.round(W / 6)); for (let i = 0; i <= n; i++) colXs.push(X0 + i * W / n); }
  // 樓板不投影：樓層拉開之後，上一層的樓板會把下一層整個蓋在影子裡
  const mCol = M('col', C.col, { rough: .7 }), mSlab = M('slab', C.slab, { rough: .85, cast: false }), mFascia = M('fascia', C.fascia, { rough: .7, cast: false });
  FLOORS.forEach((F, fi) => {
    const fy = fi * L.H;
    B.add(rb(W + .7, SLAB, L.D + .7, .06, 1), mSlab, 0, fy - SLAB / 2, 0);
    B.add(bx(W + .72, .09, .05), mFascia, 0, fy - .06, ZF + .37); B.add(bx(W + .72, .04, .04), mm.trim, 0, fy - SLAB + .02, ZF + .37);
    floorRect(fl.cor, X0, ZS, X1, ZF, fy + .002, 2.2);
    for (const R of F.rooms) floorRect(fl[kindFloor[R.kind]], R.x0, ZN, R.x1, ZS, fy + .002, R.kind === 'office' || R.kind === 'train' ? 1.2 : 2.4);
    // 柱子：南北兩排，頂到上一層樓板（三樓頂到屋頂的樑）
    const top = fi < 2 ? L.H - SLAB : WH + .32;
    for (const x of colXs) for (const z of [ZN - .3, ZF + .26]) B.add(rb(.22, top, .22, .03, 1), mCol, x, fy + top / 2, z);
    // 北牆：下段實牆、窗帶（窗外的景色＋窗框）、上段實牆；房間掛螢幕的地方是整片實牆
    const nw = wallGroup(fi, 0, -1), zw = ZN - .09;
    const solid = [];
    for (const R of F.rooms) { const sw = R.kind === 'meet' ? (R.cap > 8 ? 3.4 : 2.4) : R.kind === 'train' ? (portrait ? 2.6 : 3.4) : 0;   // 掛螢幕的地方是實牆
      if (sw) { const cx = R.kind === 'train' ? R.boardX : R.xc; solid.push([cx - sw / 2, cx + sw / 2]); } }
    const nb = nw.b, run = (a, b) => {   // a..b 這一段開窗
      if (b - a < .5) { nb.add(bx(b - a, WH - 1.73, .18), mm.wall, (a + b) / 2, .87 + (WH - 1.73) / 2, zw); return; }
      nb.add(bx(b - a, 1.44, .02), mm.view, (a + b) / 2, 1.6, zw - .02);
      const n = Math.max(1, Math.round((b - a) / 1.15)); for (let i = 0; i <= n; i++) nb.add(bx(.05, 1.46, .07), mm.trim, a + i * (b - a) / n, 1.6, zw + .05);
      nb.add(bx(b - a, .05, .09), mm.trim, (a + b) / 2, .87, zw + .06); nb.add(bx(b - a, .045, .07), mm.trim, (a + b) / 2, 2.33, zw + .05); nb.add(bx(b - a, .03, .14), mm.wallLow, (a + b) / 2, .85, zw + .1);
    };
    nb.add(bx(W, .87, .18), mm.wall, 0, .435, zw); nb.add(bx(W, WH - 2.35, .18), mm.wall, 0, 2.35 + (WH - 2.35) / 2, zw); nb.add(bx(W, .1, .02), mm.wallLow, 0, .05, ZN + .01);
    let cur = X0; for (const [a, b] of solid.sort((p, q) => p[0] - q[0])) { if (a > cur) run(cur, a); nb.add(bx(b - a, 1.48, .18), mm.wall, (a + b) / 2, .87 + .74, zw); cur = b; } if (cur < X1) run(cur, X1);
    nb.add(bx(W, .035, .05), mm.led, 0, WH - .1, ZN + .03);   // 牆頂的燈條
    for (const R of F.rooms) nb.add(bx(R.w - .2, .06, .012), M('acc' + R.accent, R.accent, { rough: .7 }), R.xc, 2.43, ZN + .008);
    nb.build(nw.g); blk(fi, X0 - 1, ZN - .5, X1 + 1, ZN + .02);
    // 西牆、東牆（東牆在走廊那段開電梯門）：中間一段窗；鏡頭稍微轉向這一面就壓低（cut 0.15）
    const ew = (x, nx, door) => { const w = wallGroup(fi, nx, 0, .15), b = w.b, zA = ZN, zB = door ? ZS + .1 : ZF, wa = zA + .7, wb2 = zB - .7;
      if (wb2 - wa > .8) {
        b.add(bx(.18, .87, zB - zA), mm.wall, x, .435, (zA + zB) / 2); b.add(bx(.18, WH - 2.33, zB - zA), mm.wall, x, 2.33 + (WH - 2.33) / 2, (zA + zB) / 2);
        b.add(bx(.18, 1.46, wa - zA), mm.wall, x, 1.6, (zA + wa) / 2); b.add(bx(.18, 1.46, zB - wb2), mm.wall, x, 1.6, (wb2 + zB) / 2);
        b.add(bx(.02, 1.46, wb2 - wa), mm.view, x, 1.6, (wa + wb2) / 2);
        const n = Math.max(1, Math.round((wb2 - wa) / 1.15)); for (let i = 0; i <= n; i++) b.add(bx(.07, 1.48, .05), mm.trim, x - nx * .06, 1.6, wa + i * (wb2 - wa) / n);
        b.add(bx(.1, .05, wb2 - wa), mm.trim, x - nx * .07, .87, (wa + wb2) / 2); b.add(bx(.08, .045, wb2 - wa), mm.trim, x - nx * .06, 2.33, (wa + wb2) / 2);
      } else b.add(bx(.18, WH, zB - zA), mm.wall, x, WH / 2, (zA + zB) / 2);
      if (door) { b.add(bx(.18, WH - 2.25, ZF - zB), mm.wall, x, 2.25 + (WH - 2.25) / 2, (zB + ZF) / 2); b.add(bx(.2, .08, ZF - zB), mm.trim, x - .02, 2.21, (zB + ZF) / 2);
        for (const zz of [zB, ZF - .04]) b.add(bx(.2, 2.25, .07), mm.trim, x - .02, 1.12, zz);
        b.add(rb(.05, .2, .12, .01, 1), mm.chrome, x - .11, 1.15, zB - .2); b.add(cy(.022, .022, .015, 10), M('btn', C.lampOn, { basic: true }), x - .14, 1.18, zB - .2, 0, 0, PI / 2); }
      b.build(w.g); };
    ew(X0 - .09, -1, false); ew(X1 + .09, 1, true);
    blk(fi, X0 - .5, ZN, X0 + .02, ZF); blk(fi, X1 - .02, ZN, X1 + .5, ZS + .12);
    // 南面玻璃帷幕（從南邊看時壓低成矮矮的玻璃欄杆）；一樓大廳那段是自動門
    const sw = wallGroup(fi, 0, 1), sb = sw.b, zs = ZF - .05, gap = fi === 0 ? [entX - 1.05, entX + 1.05] : null;
    const pane = (a, b) => { if (b - a < .05) return; sb.add(bx(b - a, WH - .1, .025), mm.glass, (a + b) / 2, .05 + (WH - .1) / 2, zs);
      const n = Math.max(1, Math.round((b - a) / 1.5)); for (let i = 0; i <= n; i++) sb.add(bx(.06, WH, .09), mm.trim, a + i * (b - a) / n, WH / 2, zs);
      sb.add(bx(b - a, .06, .1), mm.trim, (a + b) / 2, .03, zs); sb.add(bx(b - a, .08, .1), mm.trim, (a + b) / 2, WH - .04, zs); sb.add(bx(b - a, .04, .1), mm.trim, (a + b) / 2, 1.05, zs); };
    if (gap) { pane(X0, gap[0]); pane(gap[1], X1); sb.add(bx(gap[1] - gap[0], WH - 2.3, .1), mm.trim, entX, 2.3 + (WH - 2.3) / 2, zs);
      for (const s of [-1, 1]) sb.add(bx(.9, 2.25, .03), mm.glass, entX + s * 1.5, 1.13, zs - .06); }
    else pane(X0, X1);
    sb.build(sw.g);
    if (gap) { blk(fi, X0 - 3, ZF - .2, gap[0], ZF + .12); blk(fi, gap[1], ZF - .2, X1 + 1, ZF + .12); } else blk(fi, X0 - 1, ZF - .2, X1 + 1, ZF + .3);
    // 房間之間的玻璃隔間（中間一條霧面）、房間前面的玻璃牆與門
    for (const [ri, R] of F.rooms.entries()) {
      if (ri) { const x = R.x0; B.add(bx(.04, WH - .1, RD), mm.glass, x, WH / 2, (ZN + ZS) / 2); B.add(bx(.045, .5, RD), mm.frost, x, 1.25, (ZN + ZS) / 2);
        B.add(bx(.07, .07, RD), mm.trim, x, WH - .035, (ZN + ZS) / 2); B.add(bx(.07, .06, RD), mm.trim, x, .03, (ZN + ZS) / 2); blk(fi, x - .1, ZN, x + .1, ZS + .05); }
      const dx = R.doorX = R.kind === 'lobby' ? R.xc : R.kind === 'office' || R.kind === 'train' ? Math.min(R.x1 - .85, R.x0 + R.w * .62) : R.x1 - .9, dw = R.kind === 'lobby' ? Math.min(3, R.w - 1.2) : 1.05;
      const front = (a, b) => { if (b - a < .05) return; B.add(bx(b - a, WH - .1, .03), mm.glass, (a + b) / 2, WH / 2, ZS); B.add(bx(b - a, .06, .07), mm.trim, (a + b) / 2, .03, ZS); blk(fi, a - .05, ZS - .1, b + .05, ZS + .1); };
      front(R.x0 + .02, dx - dw / 2); front(dx + dw / 2, R.x1 - .02);
      B.add(bx(R.w, .08, .08), mm.trim, R.xc, WH - .04, ZS); for (const s of [-1, 1]) B.add(bx(.06, WH, .08), mm.trim, dx + s * dw / 2, WH / 2, ZS);
      if (R.kind !== 'lobby') B.add(bx(dw * .92, WH - .2, .025), mm.glass, dx - dw * .95, (WH - .2) / 2 + .05, ZS - .07);   // 拉門開在旁邊
      const sgn = put(plate(R.kind === 'meet' ? `${R.label}（${R.cap} 人）` : R.label, .34, mix(R.accent, '#1f2933', .25), '#ffffff'), R.xc, fy + WH - .3, ZS + .06);
      sgn.position.x = Math.max(R.x0 + sgn.geometry.parameters.width / 2 + .1, Math.min(R.x1 - sgn.geometry.parameters.width / 2 - .1, dx));
      R.door = { x: dx, z: ZS + .5, fy };
    }
    // 樓層牌由 office.js 畫成固定像素大小的牌子（全景也看得清楚），位置見最後回傳的 floors
    // 走廊：靠帷幕的盆栽
    for (const x of [X0 + 1.1, X0 + W * .5 - .4]) if (!(fi === 0 && Math.abs(x - entX) < 1.8)) { plant(x, fy, ZF - .42, .8, 'snake', fi * 7 + Math.round(x)); blk(fi, x - .25, ZF - .7, x + .25, ZF - .1); }
    // 夜班：每層兩盞暖色點光源，每間房間地上一圈燈光
    if (NIGHT) { for (const k of [.27, .73]) { const pl = new THREE.PointLight('#ffd29a', 18, 0, 1.6); pl.position.set(X0 + W * k, fy + 2.5, (ZN + ZS) / 2); G.add(pl); lights.push(pl); }
      for (const R of F.rooms) pool(R.xc, fy, ZN + RD * .5, Math.min(R.w, RD) * .42, .3); }
  });
  // 屋頂的樑（三樓上面一圈）、電梯塔頂的招牌
  { const y = TOPY + .2; B.add(rb(W + .5, .28, .26, .04, 1), mCol, 0, y, ZN - .3); B.add(rb(W + .5, .28, .26, .04, 1), mCol, 0, y, ZF + .26);
    for (const x of [colXs[0], colXs[colXs.length - 1]]) B.add(rb(.26, .28, L.D + .3, .04, 1), mCol, x, y, -.02); }

  // ---------- 房間裡面 ----------
  let deskN = 0;
  const seatOf = (x, z, rot, fy, extra = {}) => ({ x, z, rot, fy, ...extra });
  for (const F of FLOORS) for (const R of F.rooms) {
    const { x0, x1, xc, fy, fi } = R, room = { id: R.id, kind: R.kind, label: R.label, who: R.who, cap: R.cap, seats: [], door: R.door, area: [x0, ZN, x1, ZS], ys: [fy] };
    rooms.push(room); const acc = R.accent, rugC = mix(acc, C.rugBase, .7);
    if (R.kind === 'office') {
      const { rows, cols } = R.size, rowPitch = portrait ? 2.0 : 2.25, dx0 = x0 + .55, deskW = cols * L.pitch, rowZ = r => ZN + 2.25 + r * rowPitch;
      rug(dx0 + deskW / 2, fy, ZN + 1.55 + (rows - 1) * rowPitch / 2 + .45, deskW + .45, rows * rowPitch + .2, rugC);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = dx0 + (c + .5) * L.pitch, z = rowZ(r), deco = deskUnit(x, fy, z, 0, deskN++);
        const s = seatOf(x, z, 0, fy, { deco, desk: true, room: R.id }); room.seats.push(s); desks.push(s); blk(fi, x - .72, z - 1.2, x + .72, z - .42);
      }
      const sx0 = dx0 + deskW + .3, sx1 = x1 - .25, sw = sx1 - sx0, lounge = sw > 4.4, sxc = lounge ? sx0 + 1.05 : (sx0 + sx1) / 2;
      if (lounge) {   // 寬的辦公室：東邊再一個沙發角（靠北窗、面向南，坐的人看得到正面）
        const za = sx0 + 2.3, zb = sx1 - .6, lx = (za + zb) / 2, lw = Math.min(2.2, zb - za - .2), lz = ZN + .78;
        rug(lx, fy, ZN + 1.5, lw + .9, 2.2, mix(acc, C.rugBase, .82), .35);
        sofa(lx, fy, lz, PI, lw, C.sofa); coffeeTable(lx, fy, lz + 1.05, 0, [Math.max(.6, Math.min(1.1, lw - .5)), .5]);
        for (const s of sofaSeats(lx, lz, PI, lw)) rest.push({ ...s, fy, sit: true, y: -.05, use: '在辦公室沙發休息' });
        blk(fi, lx - lw / 2 - .05, ZN, lx + lw / 2 + .05, lz + .45); blk(fi, lx - .6, lz + .75, lx + .6, lz + 1.35);
        if (sw > 7.2) { plant(za - .1, fy, ZS - .55, 1.05, 'monstera', deskN + 3); blk(fi, za - .45, ZS - .9, za + .25, ZS - .2); }
      }
      if (sw > 1.6) {
        shelf(sxc, fy, ZN + .2, Math.min(1.7, (lounge ? 2.1 : sw) - .2), 1.95, deskN * 3 + 5); blk(fi, sxc - .9, ZN, sxc + .9, ZN + .4);
        roundTable(sxc, fy, ZN + 2.35, .5); blk(fi, sxc - .55, ZN + 1.8, sxc + .55, ZN + 2.9);
        for (const [a, use] of [[1.2, '在辦公室角落看書'], [-1.9, '在辦公室角落喝咖啡']]) { const px = sxc + Math.sin(a) * .9, pz = ZN + 2.35 + Math.cos(a) * .9, rot = Math.atan2(px - sxc, pz - (ZN + 2.35));
          chair(px, fy, pz, rot, mm.meetChair, { noArms: true }); rest.push({ x: px, z: pz, rot, fy, sit: true, y: 0, use }); }
        smallPlant(sxc + .12, fy + .74, ZN + 2.3, 3); mugAt(sxc - .15, fy + .74, ZN + 2.42);
        if (RD > 5.4) { whiteboard(sxc, fy, ZS - 1.15, Math.min(1.5, (lounge ? 2.1 : sw) - .4), -.3); blk(fi, sxc - .85, ZS - 1.45, sxc + .85, ZS - .85); }
        plant(sx1 - .2, fy, ZN + .55, 1.05, 'tree', deskN); blk(fi, sx1 - .5, ZN + .2, sx1 + .1, ZN + .9);
      } else { plant(x1 - .42, fy, ZN + .5, .95, 'tree', deskN); blk(fi, x1 - .72, ZN + .15, x1 - .1, ZN + .85); }
      if (rows === 1 && RD > 5.2) {   // 只有一排桌：後面放印表機和櫃子
        printer(x0 + .5, fy, ZS - .6, PI / 2); blk(fi, x0 + .15, ZS - .95, x0 + .85, ZS - .25);
        cabinet(dx0 + deskW * .5, fy, ZS - .45, Math.min(2.4, deskW - .6), PI); blk(fi, dx0 + deskW * .5 - 1.25, ZS - .72, dx0 + deskW * .5 + 1.25, ZS - .2);
      }
    } else if (R.kind === 'meet') {
      const n = R.cap, alongX = R.w >= RD - .4, k = Math.ceil((n - 2) / 2), pitch = .82, len = k * pitch + .55, tw = n > 8 ? 1.3 : 1.12, cx = xc, cz = alongX ? ZN + RD * .56 : ZN + 1.9 + len / 2;
      const rot0 = alongX ? 0 : PI / 2, loc = (lx, lz) => alongX ? [cx + lx, cz + lz] : [cx + lz, cz - lx];
      rug(cx, fy, cz, alongX ? len + 2.3 : tw + 2.4, alongX ? tw + 2.4 : len + 2.3, rugC, .5);
      B.at(cx, fy, cz, rot0, () => { B.add(pad(len, tw, Math.min(.5, tw / 2 - .02), .055), mm.table, 0, .7, 0);
        for (const s of [-1, 1]) B.add(rb(.5, .66, .4, .06, 2), mm.tleg, s * (len / 2 - .75), .35, 0);
        B.add(cy(.12, .14, .04, 16), mm.mon, 0, .775, 0); B.add(cy(.05, .05, .01, 12), M('phoneLed', C.accent.lobby, { basic: true }), 0, .8, 0);
        for (let i = 0; i < k; i++) for (const sd of [1, -1]) { const lx = (i - (k - 1) / 2) * pitch, lz = sd * (tw / 2 - .22);
          if ((i + (sd > 0 ? 0 : 1)) % 3 === 0) B.at(lx, .755, lz, sd > 0 ? 0 : PI, () => { B.add(bx(.32, .012, .22), mm.mon, 0, .006, 0); B.add(bx(.32, .2, .01), mm.mon, 0, .1, -.11, -.25); B.add(bx(.29, .17, .004), mm.scr, 0, .1, -.104, -.25); });
          else if (i % 2) B.add(bx(.2, .012, .28), mm.paper, lx, .762, lz, 0, .2, 0);
          if (i % 2 === 0) { B.add(cy(.03, .03, .2, 10), M('bottle', '#bfe3ef', { rough: .1, metal: .1 }), lx + .2, .855, lz * .6); B.add(cy(.012, .012, .03, 8), mm.trim, lx + .2, .97, lz * .6); } } });
      blob(cx, fy, cz, alongX ? len + 1.2 : tw + 1.4, alongX ? tw + 1.4 : len + 1.2, 1);
      const list = []; for (let i = 0; i < k; i++) for (const sd of [1, -1]) list.push([(i - (k - 1) / 2) * pitch, sd * (tw / 2 + .42), Math.abs(i - (k - 1) / 2)]);
      list.sort((a, b) => a[2] - b[2]); list.push([len / 2 + .48, 0, 9], [-(len / 2 + .48), 0, 9]);
      for (const [lx, lz] of list.slice(0, n)) { const [x, z] = loc(lx, lz), rot = Math.atan2(x - cx, z - cz); chair(x, fy, z, rot, mm.meetChair); room.seats.push(seatOf(x, z, rot, fy)); }
      if (alongX) blk(fi, cx - len / 2 - .05, cz - tw / 2 - .05, cx + len / 2 + .05, cz + tw / 2 + .05); else blk(fi, cx - tw / 2 - .05, cz - len / 2 - .05, cx + tw / 2 + .05, cz + len / 2 + .05);
      // 牆上的螢幕（office.js 畫這場會議）、下面的矮櫃、角落的植物與白板
      const tw2 = n > 8 ? 2.4 : 1.7, th = tw2 * .5625; B.add(rb(tw2 + .1, th + .1, .06, .02, 1), mm.mon, xc, fy + TVY, ZN + .04); boards.push({ id: R.id, kind: 'meet', room: R.id, x: xc, y: fy + TVY, z: ZN + .075, rot: 0, w: tw2, h: th });
      cabinet(xc, fy, ZN + .26, Math.min(2.6, R.w - 2.2), 0, .55); blk(fi, xc - 1.4, ZN, xc + 1.4, ZN + .52);
      plant(x0 + .45, fy, ZN + .5, 1, 'monstera', fi * 13 + 1); blk(fi, x0 + .1, ZN + .1, x0 + .85, ZN + .9);
      plant(x1 - .42, fy, ZN + .5, 1.05, 'tree', fi * 13 + 2); blk(fi, x1 - .75, ZN + .15, x1 - .1, ZN + .85);
      if (R.w > 7) { whiteboard(x1 - .9, fy, ZS - 1.0, 1.3, -.5); blk(fi, x1 - 1.6, ZS - 1.35, x1 - .2, ZS - .65); }
      if (R.w > 9.5) {   // 很寬的大會議室：西邊靠北牆的茶水櫃（咖啡機、杯子、水壺）
        const kx = x0 + 1.75; cabinet(kx, fy, ZN + .3, 1.5, 0, .82);
        B.add(rb(.34, .42, .3, .04, 1), M('coffee', '#2b2f36', { rough: .4, metal: .3 }), kx - .4, fy + 1.08, ZN + .3); B.add(bx(.08, .04, .08), mm.chrome, kx - .4, fy + 1.0, ZN + .45);
        for (let i = 0; i < 4; i++) mugAt(kx + .05 + i * .12, fy + .88, ZN + .38); B.add(cy(.07, .07, .26, 14), M('jug', '#bfe3ef', { glass: .55 }), kx + .58, fy + 1.01, ZN + .3);
        blk(fi, kx - .8, ZN, kx + .8, ZN + .58);
      }
    } else if (R.kind === 'boss') {
      // 老師辦公室：主管桌朝南（老師面向門口），桌上文件夾的數量＝老師待辦（office.js 放）；書牆、風機模型、沙發區
      const dx = x0 + Math.min(2.3, R.w * .42), dz = ZN + 2.35;
      rug(dx, fy, dz + .2, Math.min(R.w - .6, 3.6), 3.0, rugC, .35);
      B.at(dx, fy, dz, PI, () => {
        B.add(rb(2.0, .06, .9, .025, 1), mm.table, 0, .74, 0); B.add(rb(.5, .7, .82, .02, 1), mm.tleg, -.72, .36, 0); B.add(rb(.5, .7, .82, .02, 1), mm.tleg, .72, .36, 0); B.add(bx(.95, .45, .03), mm.tleg, 0, .48, -.4);
        B.add(rb(.5, .3, .02, .008, 1), mm.mon, 0, .98, -.18); B.add(bx(.46, .26, .004), mm.scr, 0, .98, -.168); B.add(bx(.04, .2, .04), mm.mon, 0, .85, -.21);
        B.add(rb(.42, .018, .14, .006, 1), mm.kbd, 0, .78, .08); mugAt(-.7, .77, .15); smallPlant(.75, .77, -.25, 2);
        B.add(cy(.06, .07, .02, 12), mm.metal, -.75, .78, -.25); B.add(bx(.02, .36, .02), mm.metal, -.75, .95, -.25); B.add(cy(.06, .1, .09, 14), mm.lampOn, -.72, 1.12, -.18, -.4);
      });
      chair(dx, fy, dz - .78, PI, M('bossChair', '#2f3540', { rough: .7 }), { high: true });
      for (const s of [-.55, .55]) chair(dx + s, fy, dz + .95, 0, mm.meetChair, { noArms: true });
      blob(dx, fy, dz, 2.6, 1.8, 1); blk(fi, dx - 1.05, dz - .5, dx + 1.05, dz + .5);
      R.todo = { x: dx - .45, y: fy + .77, z: dz + .12 };
      shelf(x0 + .95, fy, ZN + .2, 1.5, 2.1, 23); blk(fi, x0 + .15, ZN, x0 + 1.75, ZN + .4);
      if (R.w > 5.4) { shelf(x0 + 2.5, fy, ZN + .2, 1.3, 2.1, 29); blk(fi, x0 + 1.8, ZN, x0 + 3.2, ZN + .4); }
      // 風機模型（基座上）
      const tx = Math.min(x1 - .7, dx + 2.0), tz = ZN + .7; B.add(rb(.44, .8, .44, .04, 1), mm.cab, tx, fy + .4, tz); turbine(tx, fy + .8, tz, .9, .32, 0, 1.2); blk(fi, tx - .3, tz - .3, tx + .3, tz + .3);
      // 會客沙發：靠東牆、面向西（看得到正面），前面茶几；房間夠寬再加一張單人沙發
      if (R.w > 4.6) { const lz = ZN + 3.4; rug(x1 - 1.6, fy, lz, 3.0, 2.4, mix(acc, C.rugBase, .8), .4);
        sofa(x1 - .5, fy, lz, PI / 2, 1.9, C.sofa); coffeeTable(x1 - 1.5, fy, lz, 0, [.9, .55]); blk(fi, x1 - .95, lz - 1.0, x1 - .05, lz + 1.0); blk(fi, x1 - 1.95, lz - .32, x1 - 1.05, lz + .32);
        if (R.w > 6.5) { sofa(x1 - 2.5, fy, lz, -PI / 2, 1.0, mix(acc, '#ffffff', .25)); blk(fi, x1 - 2.95, lz - .55, x1 - 2.05, lz + .55); }
        floorLamp(x1 - .35, fy, ZN + 2.05); blk(fi, x1 - .5, ZN + 1.9, x1 - .2, ZN + 2.2); }
      plant(x0 + .45, fy, ZS - .5, 1, 'tree', 41); blk(fi, x0 + .1, ZS - .85, x0 + .8, ZS - .15);
    } else if (R.kind === 'train') {
      // 人資・培訓教室：牆上的螢幕（office.js 畫手冊狀況）、培訓桌（讀手冊的人坐這裡）、人資的座位、手冊的書架
      const cols = portrait ? 2 : 3, rws = 2, px = portrait ? 1.3 : 1.35, bx0 = R.boardX, sw2 = portrait ? 2.2 : 2.8, sh = sw2 * .5625, by = fy + TVY + (portrait ? .03 : .08);
      B.add(rb(sw2 + .12, sh + .12, .06, .02, 1), mm.mon, bx0, by, ZN + .04); boards.push({ id: 'train', kind: 'train', room: R.id, x: bx0, y: by, z: ZN + .075, rot: 0, w: sw2, h: sh });
      rug(bx0, fy, ZN + 2.7, cols * px + .5, rws * 1.5 + .5, rugC, .3);
      for (let r = 0; r < rws; r++) for (let c = 0; c < cols; c++) { const x = bx0 + (c - (cols - 1) / 2) * px, z = ZN + 2.25 + r * 1.5;
        B.add(rb(1.05, .04, .5, .015, 1), mm.desk, x, fy + .72, z - .55); for (const s of [-1, 1]) B.add(bx(.04, .7, .44), mm.leg, x + s * .47, fy + .35, z - .55);
        B.at(x, fy + .74, z - .55, 0, () => { B.add(bx(.3, .012, .21), mm.mon, 0, .006, .02); B.add(bx(.3, .19, .01), mm.mon, 0, .1, -.08, -.3); B.add(bx(.27, .16, .004), M('lap', NIGHT ? '#8fb9e0' : '#cfe3f2', { basic: true }), 0, .1, -.074, -.3); });
        chair(x, fy, z, 0, M('trainChair', mix(acc, '#ffffff', .15), { rough: .9 }), { noArms: true }); train.push(seatOf(x, z, 0, fy)); blk(fi, x - .55, z - .85, x + .55, z - .28); }
      // 人資的座位（有主螢幕、檯燈；人資兼任時坐這裡）
      const hx = portrait ? x1 - .85 : x1 - 1.35, hz = ZN + 2.4, deco = deskUnit(hx, fy, hz, 0, deskN++);
      const hs = seatOf(hx, hz, 0, fy, { deco, desk: true, room: R.id }); room.seats.push(hs); desks.push(hs); blk(fi, hx - .72, hz - 1.2, hx + .72, hz - .42);
      put(plate('人資', .2, mix(acc, '#1f2933', .2), '#ffffff'), hx, fy + 1.32, hz - 1.18);
      if (!portrait) { shelf(x1 - 1.0, fy, ZN + .2, 1.5, 1.6, 53, 0, true); blk(fi, x1 - 1.8, ZN, x1 - .2, ZN + .4); put(plate('手冊', .22, mix(acc, '#1f2933', .1), '#ffffff'), x1 - 1.0, fy + 1.78, ZN + .38); }
      plant(x0 + .42, fy, ZS - .5, 1, 'monstera', 61); blk(fi, x0 + .1, ZS - .85, x0 + .8, ZS - .15);
      if (!portrait) { whiteboard(x1 - .8, fy, ZS - .9, 1.2, -.4); blk(fi, x1 - 1.45, ZS - 1.2, x1 - .15, ZS - .55); }
    } else if (R.kind === 'lobby') {
      // 大廳：落地 LED 大螢幕（看板；離北牆一段距離，從南邊斜看不會被上一層的樓板擋住）、兩側報告的位置、面向螢幕的沙發區、咖啡吧、接待櫃台
      const sw2 = Math.min(3.7, R.w - 1.6), sh = sw2 * .5625, scx = portrait ? xc : xc - .4, scz = ZN + 1.5, sy = fy + .55 + sh / 2;
      B.add(rb(sw2 + .16, sh + .16, .12, .03, 1), mm.mon, scx, sy, scz);
      for (const s of [-1, 1]) B.add(rb(.12, .56, .3, .02, 1), mm.mon, scx + s * sw2 * .3, fy + .29, scz);
      B.add(rb(sw2 * .75, .05, .55, .02, 1), mm.mon, scx, fy + .025, scz); B.add(bx(sw2 * .4, .025, .02), mm.led, scx, fy + .5, scz + .07);
      R.screen = { x: scx, y: sy, z: scz + .065, rot: 0, w: sw2, h: sh };
      blk(fi, scx - sw2 / 2 - .12, scz - .32, scx + sw2 / 2 + .12, scz + .32);
      for (const s of [-1, 1]) stands.push({ x: scx + s * (sw2 / 2 + .4), z: scz + .8, rot: PI - s * .4, fy });
      const sofaZ = ZN + (portrait ? 4.1 : 4.0), armC = mix(acc, '#ffffff', .25);
      rug(scx, fy, sofaZ - .75, portrait ? R.w - .9 : 5.0, 2.3, rugC, .4);
      sofa(scx, fy, sofaZ, 0, portrait ? 2.0 : 2.4, C.sofa); coffeeTable(scx, fy, sofaZ - .95, 0, portrait ? [.9, .5] : [1.2, .55]);
      for (const s of sofaSeats(scx, sofaZ, 0, portrait ? 2.0 : 2.4)) rest.push({ ...s, fy, sit: true, y: -.05, use: '在大廳看大螢幕' });
      blk(fi, scx - (portrait ? 1.05 : 1.25), sofaZ - .45, scx + (portrait ? 1.05 : 1.25), sofaZ + .45); blk(fi, scx - .65, sofaZ - 1.25, scx + .65, sofaZ - .65);
      if (!portrait) {
        for (const s of [-1, 1]) { const ax = scx + s * 1.85, az = sofaZ - .55, rot = s * .35; sofa(ax, fy, az, rot, 1.0, armC);
          for (const p of sofaSeats(ax, az, rot, 1.0)) rest.push({ ...p, fy, sit: true, y: -.05, use: '在大廳看大螢幕' }); blk(fi, ax - .5, az - .45, ax + .5, az + .45); }
        plant(scx - sw2 / 2 - .55, fy, ZN + .5, 1.05, 'tree', 75); blk(fi, scx - sw2 / 2 - .85, ZN + .15, scx - sw2 / 2 - .25, ZN + .85);
        floorLamp(x0 + .35, fy, ZN + 2.4); plant(x0 + .45, fy, ZS - .5, 1.05, 'tree', 71); blk(fi, x0 + .1, ZS - .85, x0 + .8, ZS - .15); blk(fi, x0 + .2, ZN + 2.25, x0 + .5, ZN + 2.55);
        if (R.w > 10.5) {   // 很寬的大廳：西邊的展示台（罩著玻璃的風機模型）
          const vx = x0 + 1.55, vz = ZN + 1.1;
          B.add(rb(.9, .7, .9, .03, 1), mm.cab, vx, fy + .35, vz); B.add(bx(.92, .03, .92), mm.table, vx, fy + .715, vz); turbine(vx, fy + .73, vz, 1.2, .42, 0, 1.0);
          B.add(bx(.86, 1.75, .86), mm.glass, vx, fy + 1.61, vz); B.add(bx(.9, .04, .9), mm.trim, vx, fy + 2.5, vz); blob(vx, fy, vz, 1.4, 1.4, .8);
          blk(fi, vx - .5, vz - .5, vx + .5, vz + .5);
        }
        // 咖啡吧（東側靠北）
        const cx = x1 - .45, cz0 = ZN + .6, cz1 = ZN + 3.0;
        B.add(rb(.62, .92, cz1 - cz0, .03, 1), mm.cab, cx, fy + .46, (cz0 + cz1) / 2); B.add(bx(.66, .04, cz1 - cz0 + .04), M('ctTop', '#f6f4ef', { rough: .35 }), cx, fy + .94, (cz0 + cz1) / 2);
        B.add(rb(.38, .46, .34, .04, 1), M('coffee', '#2b2f36', { rough: .4, metal: .3 }), cx, fy + 1.19, cz0 + .4); B.add(bx(.1, .04, .1), mm.chrome, cx - .12, fy + 1.12, cz0 + .4);
        for (let i = 0; i < 4; i++) mugAt(cx - .1, fy + .96, cz0 + .95 + i * .14); B.add(rb(.34, .6, .32, .04, 1), M('dispenser', '#dfe7ec', { rough: .4 }), cx, fy + 1.26, cz1 - .4); B.add(cy(.14, .14, .4, 14), M('jug', '#bfe3ef', { glass: .55 }), cx, fy + 1.76, cz1 - .4);
        smallPlant(cx, fy + .96, (cz0 + cz1) / 2 + .2, 5); blk(fi, cx - .4, cz0, x1, cz1);
        for (const k of [0, 1]) rest.push({ x: cx - .75, z: cz0 + .6 + k * 1.2, rot: -PI / 2, fy, sit: false, use: '在大廳咖啡吧喝咖啡' });
        // 接待櫃台（大門內側）
        const rx = x1 - 1.6, rz = ZS - 1.1;
        B.at(rx, fy, rz, 0, () => { B.add(pad(2.0, .62, .3, 1.0), M('counter', C.table, { rough: .55 }), 0, 0, 0); B.add(pad(2.1, .7, .32, .04), M('ctTop', '#f6f4ef', { rough: .35 }), 0, 1.0, 0);
          B.add(bx(1.2, .3, .01), M('acc' + acc, acc, { rough: .7 }), 0, .62, .315); B.add(rb(.4, .26, .02, .008, 1), mm.mon, -.4, 1.2, -.12, 0, .3, 0); smallPlant(.7, 1.04, 0, 4); });
        if (brand) put(plate(brand, .2, null, '#ffffff'), rx, fy + .62, rz + .33);
        blk(fi, rx - 1.05, rz - .35, rx + 1.05, rz + .35);
      } else {
        B.add(rb(.55, .9, .9, .03, 1), mm.cab, x1 - .35, fy + .45, ZS - 1.1); B.add(rb(.3, .4, .3, .04, 1), M('coffee', '#2b2f36', { rough: .4, metal: .3 }), x1 - .35, fy + 1.1, ZS - 1.2); blk(fi, x1 - .7, ZS - 1.6, x1, ZS - .6);
        rest.push({ x: x1 - 1.0, z: ZS - 1.1, rot: -PI / 2, fy, sit: false, use: '在大廳咖啡吧喝咖啡' });
      }
    }
  }
  const screen = FLOORS[0].rooms.find(r => r.id === 'lobby').screen;
  const bossR = FLOORS[2].rooms.find(r => r.id === 'boss');

  // ---------- 電梯（東側玻璃電梯井，車廂上下由 office.js 控制） ----------
  { const HT = TOPY + 1.2, st = mm.steel, sg = M('liftGlass', C.glass, { glass: .13 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(rb(.1, HT, .1, .02, 1), st, EX + sx * (EW / 2 + .06), HT / 2, EZ + sz * (ED / 2 + .06));
    for (let fi = 0; fi < 3; fi++) for (const y of [fi * L.H - .05, fi * L.H + 2.5]) { for (const sz of [-1, 1]) B.add(bx(EW + .12, .08, .08), st, EX, y, EZ + sz * (ED / 2 + .06)); B.add(bx(.08, .08, ED + .12), st, EX + EW / 2 + .06, y, EZ); }
    B.add(bx(.03, HT, ED), sg, EX + EW / 2 + .06, HT / 2, EZ); for (const sz of [-1, 1]) B.add(bx(EW, HT, .03), sg, EX, HT / 2, EZ + sz * (ED / 2 + .06));
    B.add(rb(EW + .5, .5, ED + .5, .08, 2), mCol, EX, HT + .25, EZ);
    if (brand) put(plate(brand, .42, '#1f2933', '#ffffff'), EX, HT + .26, EZ + ED / 2 + .27);
    for (const [fi, F] of FLOORS.entries()) { const fy = fi * L.H; B.add(rb(EW + .4, .16, ED + .5, .03, 1), mSlab, EX - .1, fy - .08, EZ);
      if (!portrait) put(plate(F.tag, .34, '#1f2933', '#ffffff'), EX, fy + 2.95, EZ + ED / 2 + .14); }   // 直式畫面的樓層牌在這個位置，由 office.js 畫
  }
  const car = new THREE.Group(); car.position.set(EX, 0, EZ); G.add(car);
  { const cb = new Builder(); cb.add(rb(EW - .08, .08, ED - .08, .02, 1), M('carFloor', C.carFloor, { rough: .6 }), 0, -.04, 0); cb.add(bx(EW - .08, .06, ED - .08), mm.trim, 0, 2.2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.add(bx(.05, 2.2, .05), mm.steel, sx * (EW / 2 - .07), 1.1, sz * (ED / 2 - .07));
    cb.add(bx(.02, 2.05, ED - .14), M('carGlass', C.glass, { glass: .28 }), EW / 2 - .07, 1.1, 0); cb.add(bx(EW - .6, .04, .12), M('carLight', C.lampOn, { basic: true }), 0, 2.15, 0);
    cb.add(bx(EW - .2, .05, .05), mm.chrome, 0, 1.0, -ED / 2 + .1); cb.build(car); }

  // ---------- 庭園（草地、步道、樹、長椅、路燈、小風機） ----------
  { const gx0 = X0 - L.GW, gx1 = EX + EW / 2 + 1.8, gz0 = ZN - 1.6, gz1 = ZF + L.gar + .9;
    B.add(rb(gx1 - gx0, .5, gz1 - gz0, .2, 2), M('grass', C.ground, { rough: 1 }), (gx0 + gx1) / 2, -.27, (gz0 + gz1) / 2);
    floorRect(M('terrace', C.terrace, { rough: .9, cast: false }), X0 - 1.0, ZF + .3, X1 + .4, ZF + 1.55, .005);
    floorRect(M('path', C.path, { rough: .9, cast: false }), entX - .85, ZF + 1.5, entX + .85, gz1 - .15, .004);
    // 入口雨遮
    B.add(rb(3.2, .14, 1.7, .04, 1), mCol, entX, 2.95, ZF + .8); for (const s of [-1, 1]) B.add(cy(.05, .05, 2.9, 10), mm.steel, entX + s * 1.45, 1.45, ZF + 1.5);
    B.add(bx(3.0, .03, .05), mm.led, entX, 2.87, ZF + 1.55); B.add(pad(1.7, .9, .12, .015), M('mat', '#57606b', { rough: 1 }), entX, .005, ZF + .55); pool(entX, 0, ZF + .9, 1.6);
    blk(0, entX - 1.55, ZF + 1.4, entX - 1.35, ZF + 1.6); blk(0, entX + 1.35, ZF + 1.4, entX + 1.55, ZF + 1.6);
    // 樹籬、花圃
    const r = rng(77);
    for (const [a, b] of [[X0 + .2, entX - 1.8], [entX + 1.8, X1 - .2]]) if (b - a > .8) { B.add(rb(b - a, .5, .45, .12, 2), mm.plB, (a + b) / 2, .25, ZF + .58);
      for (let i = 0; i < (b - a) * 3; i++) B.add(ic(.06, 0), M('fl' + (i % 4), C.flower[i % 4], { rough: .8, cast: false }), a + .1 + r() * (b - a - .2), .5, ZF + .45 + r() * .26, r() * 3, r() * 3, 0); blk(0, a, ZF + .3, b, ZF + .85); }
    // 樹
    const tree = (x, z, s) => { B.add(cy(.08 * s, .12 * s, 1.5 * s, 8), mm.trunk, x, .75 * s, z); for (let i = 0; i < 8; i++) B.add(ic(.55 * s, 1), [mm.plA, mm.plB, mm.plC][i % 3], x + (r() - .5) * .9 * s, (1.7 + r() * .9) * s, z + (r() - .5) * .9 * s, r() * 3, r() * 3, 0); blob(x, 0, z, 2.2 * s, 2.2 * s, .8); blk(0, x - .35, z - .35, x + .35, z + .35); };
    if (!portrait) { tree(X0 - 2.5, ZF + 2.2, 1.15); tree(X0 - 2.3, ZN + .4, 1.0); tree(X1 + 1.0, ZF + L.gar - .3, .95); tree(X0 + W * .3, ZF + L.gar - .2, .85); }
    else { tree(X0 - .9, ZN + .3, .8); tree(X0 + W * .55, ZF + L.gar - .3, .8); }
    for (let i = 0; i < (portrait ? 8 : 16); i++) { const x = gx0 + .6 + r() * (gx1 - gx0 - 1.2), z = ZF + 1.9 + r() * (L.gar - 1.6); if (Math.abs(x - entX) < 1.4) continue; const s = .2 + r() * .18;
      B.add(ic(s, 0), i % 2 ? mm.plA : mm.plB, x, s * .7, z, r() * 3, r() * 3, 0); B.add(ic(s * .7, 0), mm.plC, x + s * .8, s * .45, z + .1, r() * 3, r() * 3, 0); }
    // 長椅（面向南邊的草地）、路燈
    const benchX = portrait ? [X0 + 1.4] : [X0 + 2.2, X1 - 2.6];
    for (const bxp of benchX) { const bz = ZF + 2.15;
      B.add(rb(1.7, .06, .44, .02, 1), mm.table, bxp, .44, bz); B.add(rb(1.7, .36, .05, .02, 1), mm.table, bxp, .72, bz - .2, -.15); for (const s of [-1, 1]) B.add(bx(.06, .44, .4), mm.steel, bxp + s * .75, .22, bz);
      blk(0, bxp - .9, bz - .3, bxp + .9, bz + .25);
      for (const s of [-1, 1]) rest.push({ x: bxp + s * .42, z: bz + .02, rot: PI, fy: 0, sit: true, y: -.03, use: NIGHT ? '在庭院看星星' : '在庭院曬太陽' }); }
    for (const lx of [entX - 2.3, entX + 2.3]) { B.add(cy(.05, .06, 2.6, 10), mm.steel, lx, 1.3, ZF + 1.75); B.add(rb(.3, .16, .3, .05, 1), mm.lampOn, lx, 2.65, ZF + 1.75); pool(lx, 0, ZF + 1.75, 1.3); blk(0, lx - .15, ZF + 1.6, lx + .15, ZF + 1.9); }
    // 小風機（老師的研究）
    const tbx = portrait ? X1 - .9 : X0 - 1.6, tbz = ZF + L.gar - .55;
    turbine(tbx, 0, tbz, portrait ? 3.2 : 4.2, portrait ? .9 : 1.15, 0, .9); blk(0, tbx - .3, tbz - .3, tbx + .3, tbz + .3);
  }
  B.build(G);

  // ---------- 給 office.js 的資料 ----------
  const patrol = []; for (let fi = 0; fi < 3; fi++) patrol.push({ x: X0 + 1.2, z: ZC, fy: fi * L.H }, { x: X1 - 1.9, z: ZC, fy: fi * L.H });
  // 全景要放進畫面的點（x, y, z）：庭園的四個角、樓板與屋頂的外緣、電梯塔頂（只用平面範圍乘高度會多算，畫面變小）
  const gA = X0 - L.GW + .4, gB = EX + EW / 2 + .8, yR = TOPY + .36, yE = TOPY + 1.85, outline = [];
  for (const x of [gA, gB]) for (const z of [ZN - 1.0, ZF + L.gar]) outline.push([x, -.3, z]);
  for (const x of [X0 - .4, X1 + .4]) for (const z of [ZN - .45, ZF + .4]) outline.push([x, yR, z], [x, -.3, z]);
  for (const x of [EX - EW / 2 - .3, EX + EW / 2 + .3]) for (const z of [EZ - ED / 2 - .3, EZ + ED / 2 + .35]) outline.push([x, yE, z]);
  let t0 = 0;
  return {
    group: G, desks, rooms, rest, stands, patrol, walls, levels, train, boards, blocks: [], walk: () => false, tall: true, groupSize: 99,
    screen, todo: bossR.todo, entry: { x: entX, z: ZF + L.gar - .6, fy: 0 },
    elevator: { car, x: EX, z: EZ, door: { x: X1 - .5, z: ZC }, stops: [0, L.H, 2 * L.H], slots: [[-.42, -.34], [.42, -.34], [-.42, .34], [.42, .34], [0, 0], [0, -.5]] },
    bounds: [X0 - L.GW, ZN - 1.6, EX + EW / 2 + 1.8, ZF + L.gar + .9], outline, hs: [-.3, TOPY + 1.8], title: '三層樓辦公室',
    // 樓層牌（office.js 畫成固定像素大小）：橫式在大樓西側外面、寫樓層和用途（ax 1＝牌子右端對齊這一點；畫面左邊放不下時改貼在大樓裡面的西端 xIn）；
    // 直式在電梯井上、只寫樓層
    floors: FLOORS.map((f, i) => ({ tag: f.tag, name: f.name, y: i * L.H,
      label: portrait ? { x: EX, y: i * L.H + 2.95, z: EZ + ED / 2 + .2, text: f.tag, ax: .5 }
        : { x: X0 - .4, y: i * L.H + 1.2, z: ZN - .45, ax: 1, xIn: X0 + .25, yIn: i * L.H + 2.2, zIn: ZF + .3, axIn: 0, text: `${f.tag}  ${f.name}` } })),
    tick: t => { const dt = t - t0; t0 = t; for (const r of rotors) r.obj.rotation.z -= r.sp * Math.min(.1, Math.max(0, dt)); }
  };
}
tower.portrait = true;   // 直式、橫式畫面的配置不同（轉手機時重建）
tower.byTeam = true;     // 房間依 TEAM 分：人員組成改變時要重建
