// 場景共用的工具與家具（2026-12-13 從三層樓辦公室拆出來，離岸風場、桌上模型都用；三層樓本身同一天刪除）。
// Builder：同一個材質的零件合成一個網格（只留 position、normal、uv），draw call 少很多。
// kit(G, B, C, NIGHT)：G 場景的 group、B 這個場景的 Builder、C 配色（DEF 加上 themes.js 的 palette）、NIGHT 夜晚。
//   回傳材質 M(key, color, opts)、幾何（bx 方塊、rb 圓角方塊、cy 圓柱、sp 球、ic 二十面體、cone、pad 圓角板、flat、disc）、貼圖（tex、texWood、texCarpet、texStone）、
//   文字牌 plate、put（加進場景）、floorRect、blob（地上的影子）、pool（夜晚的燈光）、常用材質 mm，
//   以及家具：chair 五爪椅、deskUnit 辦公桌一套（回傳 deco：跟著座位主人變色、開燈的東西）、plant、sofa／sofaSeats、coffeeTable、shelf 書架、
//   whiteboard、cabinet、floorLamp、printer、roundTable、rug、turbine 風機（葉片由場景的 tick 轉：rotors）、smallPlant、mugAt、books。
// 材質 userData.cast === false 的不投影（小東西）；opts.glass 玻璃、opts.add 加亮（燈光）、opts.decal 貼地（影子）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PI = Math.PI;
export const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
export const rng = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
export const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// ---------- 合併網格：同一個材質的零件合成一個網格 ----------
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const KEEP = new Set(['position', 'normal', 'uv']);
export function mergeParts(list) {
  const gs = list.map(([g, m]) => { const c = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(c.attributes)) if (!KEEP.has(k)) c.deleteAttribute(k); c.clearGroups(); c.applyMatrix4(m); return c; });
  if (gs.length === 1) return gs[0];
  const out = mergeGeometries(gs, false); gs.forEach(g => g.dispose()); return out;
}
export class Builder {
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

// 家具與建築的預設配色（原本是三層樓的晨光；wind.js、table.js 蓋掉自己要的欄位）
export const DEF = {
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

export function kit(G, B, C, NIGHT) {
  const mats = new Map(), GC = new Map(), rotors = [];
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
    glass: M('glass', C.glass, { glass: .16 }), frost: M('frost', C.frost, { glass: .5 }),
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
  return { M, gk, bx, rb, cy, sp, ic, cone, pad, flat, disc, tex, texWood, texCarpet, texStone, radial, plate, put, floorRect, blob, pool, mm,
    chair, smallPlant, mugAt, bookM, books, deskUnit, plant, sofa, sofaSeats, coffeeTable, shelf, whiteboard, cabinet, floorLamp, printer, roundTable, rug, turbine, rotors };
}
