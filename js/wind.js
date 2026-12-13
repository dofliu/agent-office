// 離岸風場（2026-12-13，老師從六個改版提案選了 3 離岸風場、5 桌上模型，兩個都做、可以切換）。
// 整間研究室是海上的一座風場，從斜上方一眼看完，沒有牆和樓板擋住人：
//   每個兩人以上的 TEAM 一座風機平台（黃色轉接段、圓形甲板、欄杆、登船梯，中間是風機，葉片朝東西向，從鏡頭看是側面，不擋人），
//   一個人的 TEAM 合用「專案・個人」平台，其他 AI 坐「夥伴 AI」平台；一座平台最多 6 張桌子，人多就分兩座。
//   中間的變電站是會議甲板：北邊一面 LED 牆＝大螢幕（兩側的小螢幕是兩張會議桌的螢幕），前面是報告的位置，大會議桌 12 人、小會議桌 6 人；
//   南邊的運維母船（SOV）載著老師的桌子（文件夾＝老師待辦）、人資・培訓、咖啡角，船頭是駕駛台與直升機甲板，舷梯（walk-to-work）接到變電站。
//   換平台要坐交通船（CTV）：走到碼頭、下船、沿航道開過去、爬上對面的登船梯（office.js 的 startBoat／boatAnim）；交辦是無人機吊著黃色文件夾飛過去（courier）。
// 收：{ P 配色, portrait 直式畫面, people:[{ team, label, ext, hr, color }], teamOrder, night 夜晚 }；回傳的欄位見 scenes.js 開頭，另外有
//   islandAt(x, z) 在哪一座島（'main' 或平台的 id）、docks 每座島的碼頭、boatPath(a, b) 航道、makeBoat() 交通船、seaY、boatDeck、heightAt(x, z) 甲板高度、
//   courier { obj, spin(t), lift }、summary(數字) → 資訊列的說明。
import * as THREE from 'three';
import { PI, rng, mix, Builder, DEF, kit } from './kit.js';

const WDEF = {
  sea: '#2f86b5', foam: '#ffffff', deck: '#aab3bb', deckLine: '#7f8a94', topDeck: '#a3b2c0', tp: '#f2c230', jacket: '#e0b12e', module: '#c7cdd3',
  hull: '#24466b', hullLow: '#b0392c', sovDeck: '#dfe4e8', bridge: '#f4f6f8', window: '#24323f', heli: '#2f5d45',
  ctv: '#f4f6f8', ctvTop: '#f97316', drone: '#2b2f36', folder: '#f5c518', buoy: '#f26b2a',
  ink: { deck: '#2a3644', sov: '#ffffff', boss: '#5b4a1f', hr: '#1f6f63', cafe: '#8a5a1f', sub: '#24466b' },
  night: false
};

export function wind({ P: P0 = {}, portrait = false, people = [], teamOrder = [], night = false }) {
  const C = { ...DEF, ...WDEF, ...P0, accent: { ...DEF.accent, ...(P0.accent || {}) }, ink: { ...WDEF.ink, ...(P0.ink || {}) } }, NIGHT = night || !!C.night;
  const G = new THREE.Group(), B = new Builder();
  const { M, gk, bx, rb, cy, sp, pad, tex, plate, put, floorRect, blob, pool, mm, chair, deskUnit, sofa, sofaSeats, coffeeTable, shelf, smallPlant, mugAt, roundTable, turbine, rotors, plant, rug } = kit(G, B, C, NIGHT);
  const DY = 1.9, SY = 2.3, SV = 1.8, TH = 5.4, RR = 2.6, YAW = PI / 2 - .42, SZ = 0;   // 平台、變電站、母船甲板的高度；平台風機的塔高、葉片長、機艙方向（葉片掃過的寬度不到座位）
  const face = (dx, dz) => Math.atan2(-dx, -dz);   // 面向 (dx, dz) 時的 rot（0 = 面向北）
  const rectD = (x, z, [a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
  const blocks = [], blk = (x0, z0, x1, z1) => blocks.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  const desks = [], rooms = [], rest = [], train = [], boards = [], foams = [];
  let seatN = 0;
  const floorText = (text, x, y, z, col, h = .44) => { const m = put(plate(text, h, null, col, 900), x, y + .02, z); m.rotation.x = -PI / 2; return m; };

  // ---------- 誰坐哪一座平台（兩人以上的 TEAM 自己一座，最多三座；一座最多 6 張桌子，多一張空位給新人） ----------
  const rank = k => { const i = teamOrder.indexOf(k); return i < 0 ? 99 : i; };
  const extP = people.filter(p => p.ext && !p.hr), staff = people.filter(p => !p.ext && !p.hr);
  const byTeam = new Map(); for (const p of staff) { if (!byTeam.has(p.team)) byTeam.set(p.team, []); byTeam.get(p.team).push(p); }
  const teamList = [...byTeam.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const own = teamList.filter(([, l]) => l.length >= 2).slice(0, 3), ownKeys = new Set(own.map(([k]) => k)), shared = staff.filter(p => !ownKeys.has(p.team));
  const plats = [], zone = (id, label, who, n, color) => { const k = Math.ceil(n / 6);
    for (let i = 0; i < k; i++) plats.push({ id: id + (i ? '~' + (i + 1) : ''), label, who, n: Math.floor(n / k) + (i < n % k ? 1 : 0), color }); };
  own.forEach(([k, l]) => zone('o:' + k, l[0].label || k, { teams: [k] }, l.length + 1, l[0].color || C.accent.office));
  if (shared.length || !own.length) zone('o:share', '專案・個人', { rest: true }, Math.max(2, shared.length + 1), C.accent.share);
  if (extP.length) zone('o:partner', '夥伴 AI', { ext: true }, extP.length + 1, C.accent.partner);
  const ROWS = { 1: [.45], 2: [-.85, 1.15], 3: [-1.8, .15, 2.1] }, RAD = [0, 2.75, 3.35, 4.0], CX = 1.45;   // 座位排的 z（相對平台中心）、平台半徑、兩欄桌子的 x
  for (const p of plats) { p.rows = Math.ceil(p.n / 2); p.r = RAD[p.rows]; }

  // ---------- 配置：北邊一排平台（橫式最多 4 座、直式 3 座，再多的放變電站東、西兩側），中間變電站，南邊母船；平台與變電站之間是航道 ----------
  const L = portrait
    ? { SW: 10, SD: 7.2, LW: 4.6, BW: 1.3, GAPV: 2.6, BEAM: 4.6, gx: 1.4, sg: 1.6, rowMax: 3, cap: 10, r0: 1.35, A: [-2.3, .7], Bm: [2.75, 1.0], GX: .45, MX: -4.3, tw: 1.3,
      sec: [['stern', 1.0], ['boss', 3.6], ['hr', 5.2], ['gw', 1.0], ['cafe', 3.4], ['bridge', 2.6], ['bow', 1.6]] }
    : { SW: 14, SD: 7.6, LW: 6.4, BW: 1.7, GAPV: 2.8, BEAM: 5.0, gx: 3.0, sg: 3.4, rowMax: 4, cap: 12, r0: 1.55, A: [-3.9, .6], Bm: [4.7, .9], GX: .7, MX: -6.15, tw: 1.6,
      sec: [['stern', 1.8], ['boss', 4.8], ['hr', 7.0], ['gw', 1.2], ['cafe', 5.2], ['bridge', 3.4], ['bow', 2.8]] };
  const { SW, SD, LW, BEAM, GX, MX } = L, ZN = SZ - SD / 2, ZS = SZ + SD / 2, ZL = ZN - 2.1;   // ZL：航道
  // 放不下的平台（最多兩座）移到變電站東、西兩側；同一區分成兩座時一起移過去（夥伴 AI 一邊一座）
  const zoneOf = p => p.id.split('~')[0], n = plats.length;
  let nSide = Math.min(2, Math.max(0, n - L.rowMax)); if (nSide === 1 && n >= 2 && zoneOf(plats[n - 1]) === zoneOf(plats[n - 2])) nSide = 2;
  const row = plats.slice(0, n - nSide), side = plats.slice(n - nSide);
  const rmax = Math.max(0, ...row.map(p => p.r)), ROWZ = ZL - 2.0 - rmax;
  { let x = -(row.reduce((s, p) => s + 2 * p.r, 0) + L.gx * Math.max(0, row.length - 1)) / 2;
    for (const p of row) { p.x = x + p.r; p.z = ROWZ; p.da = PI / 2; x += 2 * p.r + L.gx; } }   // da：碼頭的方向（南）
  side.forEach((p, i) => { p.x = (i ? -1 : 1) * (SW / 2 + L.sg + p.r); p.z = SZ + .3; p.da = -PI / 2; });   // 兩側的平台碼頭朝北（航道）
  let acc = 0; const SEC = {}; for (const [k, w] of L.sec) { SEC[k] = [acc, acc + w]; acc += w; }
  const SX0 = GX - (SEC.gw[0] + SEC.gw[1]) / 2, SX1 = SX0 + acc; for (const k in SEC) SEC[k] = SEC[k].map(v => v + SX0);   // 舷梯在 gw 那一段
  const SVZ = ZS + L.GAPV + BEAM / 2, VZ0 = SVZ - BEAM / 2 + .45, VZ1 = SVZ + BEAM / 2 - .35, GZf = VZ0 + .2;   // 母船中心線、甲板可走的南北範圍、舷梯落腳處
  const LBZ = VZ1 - (portrait ? .8 : .85), LBH = portrait ? .42 : .46;   // 母船甲板上的區名（南邊的欄杆會擋住靠邊的地方，往北一點）

  // ---------- 材質 ----------
  const tpM = M('tp', C.tp, { rough: .5 }), railM = M('rail', C.tp, { rough: .45, metal: .2 }), wsteel = M('wsteel', C.steel, { rough: .5, metal: .4 }), darkM = M('dark', '#2b333c', { rough: .6 });
  const deckTex = (base, line, rep) => { const t = tex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = line; g.globalAlpha = .28;
    for (let i = 0; i < w; i += 16) { g.fillRect(i, 0, 1.5, h); g.fillRect(0, i, w, 1.5); } g.globalAlpha = .6; g.fillRect(0, 0, w, 2.5); g.fillRect(0, 0, 2.5, h); g.globalAlpha = 1; }, true); t.repeat.set(rep, rep); return t; };
  const deckM = M('deckTop', '#ffffff', { map: deckTex(C.deck, C.deckLine, 2), rough: .85, cast: false }), subDeckM = M('subDeck', '#ffffff', { map: deckTex(C.topDeck, C.deckLine, 1), rough: .85, cast: false });
  const foamM = new THREE.MeshBasicMaterial({ color: C.foam, transparent: true, opacity: NIGHT ? .22 : .5, depthWrite: false });
  const beaconM = new THREE.MeshBasicMaterial({ color: '#ff3b30' }); beaconM.visible = NIGHT;
  const DISC = gk('disc48', () => { const g = new THREE.CircleGeometry(.5, 48); g.rotateX(-PI / 2); return g; });
  const arcRail = (R, gap) => gk('arc' + [R, gap], () => { const g = new THREE.TorusGeometry(R, .028, 5, Math.max(28, Math.round(R * 16)), 2 * PI - 2 * gap); g.rotateX(PI / 2); return g; });
  const foam = (x, z, r0, r1) => { const m = new THREE.Mesh(gk('ring' + [r0, r1], () => { const g = new THREE.RingGeometry(r0, r1, 32); g.rotateX(-PI / 2); return g; }), foamM);
    m.position.set(x, .035, z); m.renderOrder = 2; G.add(m); foams.push(m); };
  // 直線欄杆（上下兩根橫桿＋每 1.2 m 一根柱子）；gaps：這一邊要留的缺口（0～1）
  const railLine = (xa, za, xb, zb, y) => { const len = Math.hypot(xb - xa, zb - za); if (len < .05) return; const a = Math.atan2(zb - za, xb - xa);
    for (const yy of [y + .52, y + 1.02]) B.add(bx(len, .045, .045), railM, (xa + xb) / 2, yy, (za + zb) / 2, 0, -a, 0);
    const n = Math.max(1, Math.round(len / 1.2)); for (let k = 0; k <= n; k++) B.add(cy(.026, .026, 1.02, 6), railM, xa + (xb - xa) * k / n, y + .51, za + (zb - za) * k / n); };
  const railEdge = (xa, za, xb, zb, y, gaps = []) => { let t = 0; const P = u => [xa + (xb - xa) * u, za + (zb - za) * u];
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > t) railLine(...P(t), ...P(g0), y); t = Math.max(t, g1); }
    if (t < 1) railLine(...P(t), xb, zb, y); };
  // 登船梯：兩根黃色護管＋梯子，從海面到甲板；da 是朝外的方向
  const landing = (x, z, da, top) => { B.at(x, 0, z, PI / 2 - da, () => {
    for (const s of [-.42, .42]) B.add(cy(.07, .07, top + 1.6, 8), railM, s, (top + 1.6) / 2 - .6, .06);
    for (let y = -.3; y < top - .1; y += .3) B.add(bx(.84, .035, .035), wsteel, 0, y, .02); });
    foam(x + Math.cos(da) * .1, z + Math.sin(da) * .1, .5, .85); };

  // ---------- 海：一大片會流動的水面（貼圖慢慢移動）＋閃光層 ----------
  const cx0 = (Math.min(...plats.map(p => p.x - p.r), SX0, -SW / 2) + Math.max(...plats.map(p => p.x + p.r), SX1, SW / 2)) / 2;
  const SEA = 320, seaTex = tex(512, 512, (g, w, h) => { g.fillStyle = C.sea; g.fillRect(0, 0, w, h); const r = rng(5);
    for (let i = 0; i < 300; i++) { const l = 10 + r() * 34, x = r() * (w - l - 4), y = 6 + r() * (h - 12), a = .05 + r() * .12;
      g.strokeStyle = r() < .62 ? `rgba(255,255,255,${a})` : `rgba(8,40,70,${a})`; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 2 - r() * 4, x + l, y); g.stroke(); } }, true);
  seaTex.repeat.set(SEA / 12, SEA / 12);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(SEA, SEA), M('sea', '#ffffff', { map: seaTex, rough: .35, metal: .05, cast: false })); sea.rotation.x = -PI / 2; sea.position.set(cx0, 0, SZ); sea.receiveShadow = true; G.add(sea);
  const sparkTex = tex(256, 256, (g, w, h) => { const r = rng(17); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.25 + r() * .5})`; g.fillRect(r() * (w - 20), 6 + r() * (h - 12), 4 + r() * 12, 1.5); } }, true);
  sparkTex.repeat.set(SEA / 7, SEA / 7);
  const spark = new THREE.Mesh(new THREE.PlaneGeometry(SEA, SEA), new THREE.MeshBasicMaterial({ map: sparkTex, transparent: true, opacity: NIGHT ? .22 : .5, depthWrite: false }));
  spark.rotation.x = -PI / 2; spark.position.set(cx0, .02, SZ); spark.renderOrder = 1; G.add(spark);
  // 「地面」按鈕（office.js）：海面 → 淺色 → 白色。淺色、白色時拿掉波紋、閃光與浪花，只留平面（影子照樣看得到）
  const seaM = sea.material, ground = { name: '海面', set: mode => { const plain = mode === 'light' || mode === 'white';
    seaM.map = plain ? null : seaTex; seaM.color.set(mode === 'light' ? '#e3eaee' : '#ffffff'); seaM.roughness = plain ? .92 : .35;
    seaM.emissive.set(plain ? seaM.color : '#000000'); seaM.emissiveIntensity = plain ? (NIGHT ? .08 : .2) : 1; seaM.needsUpdate = true;   // 補一點自發光，白色才不會被暖色陽光染成米灰
    spark.visible = !plain; for (const f of foams) f.visible = !plain; } };

  // ---------- 風機平台：轉接段、圓形甲板、欄杆（碼頭那邊留缺口）、登船梯、救生圈、風機；甲板上每人一張辦公桌（桌下的地墊是坐的人的 TEAM 顏色） ----------
  for (const [i, p] of plats.entries()) {
    const { x, z, r, da } = p, dx = Math.cos(da), dz = Math.sin(da), gap = .55 / r + .1;
    B.add(cy(.8, .86, DY + .7, 24), tpM, x, (DY - .8) / 2, z); B.add(cy(.9, .92, .5, 24), M('splash', '#3d4a3f', { rough: .9 }), x, .05, z);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + .2; B.add(bx(r - .8, .18, .1), wsteel, x + Math.cos(a) * (r + .8) / 2, DY - .42, z + Math.sin(a) * (r + .8) / 2, 0, -a, 0); }
    B.add(cy(r, r, .34, 48), tpM, x, DY - .17, z); B.add(DISC, deckM, x, DY + .003, z, 0, 0, 0, 2 * r - .06, 1, 2 * r - .06);
    for (const yy of [DY + .52, DY + 1.02]) B.add(arcRail(r - .07, gap), railM, x, yy, z, 0, -(da + gap), 0);
    const nPost = Math.round(2 * PI * r / 1.2); for (let k = 0; k <= nPost; k++) { const a = da + gap + k / nPost * (2 * PI - 2 * gap); B.add(cy(.026, .026, 1.02, 6), railM, x + Math.cos(a) * (r - .07), DY + .51, z + Math.sin(a) * (r - .07)); }
    landing(x + dx * (r + .08), z + dz * (r + .08), da, DY);
    { const a = da + gap + .35, q = new THREE.Mesh(gk('buoy', () => new THREE.TorusGeometry(.2, .06, 6, 14)), M('buoy', C.buoy, { rough: .6 })); q.position.set(x + Math.cos(a) * (r - .02), DY + .78, z + Math.sin(a) * (r - .02)); q.rotation.y = -a + PI / 2; q.castShadow = true; G.add(q); }
    turbine(x, DY, z, TH, RR, YAW, 1.0 + (i % 3) * .15); B.add(sp(.09, 8, 6), beaconM, x, DY + TH + .2, z + .02); blk(x - .3, z - .3, x + .3, z + .3);
    // 座位：兩欄，從北往南排；北邊第一排先坐滿
    const zs = ROWS[p.rows], back = z + zs[zs.length - 1] + .35, base = mix(p.color, '#ffffff', .78);
    const R = { id: p.id, kind: 'office', label: p.label, who: p.who, seats: [], door: { x, z: (back + z + r) / 2, fy: 0 }, area: [x - r, z - r, x + r, z + r], ys: [DY] }; rooms.push(R);
    for (let k = 0; k < p.n; k++) { const sx = x + (k % 2 ? CX : -CX), sz = z + zs[Math.floor(k / 2)];
      const matM = M('mat' + seatN, base, { rough: .95, cast: false }); B.add(pad(1.62, 1.95, .22, .012), matM, sx, DY + .002, sz - .42);
      const deco = deskUnit(sx, DY, sz, 0, seatN++); deco.tint.push([matM, .62, base]);
      const s = { x: sx, z: sz, rot: 0, fy: 0, deco, desk: true, room: p.id }; R.seats.push(s); desks.push(s); blk(sx - .72, sz - 1.2, sx + .72, sz - .42); }
    floorText(p.label, x, DY, (back + z + r - .1) / 2, mix(p.color, '#1f2933', .45), .46);
    pool(x, DY, z, r * .85, .5);
    // 欄杆邊看海的位置（兩邊各一，離桌椅遠一點，偏南的優先）
    const cand = [];
    for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2; if (Math.abs(Math.atan2(Math.sin(a - da), Math.cos(a - da))) < 1.1) continue;
      const px = x + Math.cos(a) * (r - .62), pz = z + Math.sin(a) * (r - .62); let cl = 9; for (const s of R.seats) cl = Math.min(cl, rectD(px, pz, [s.x - .75, s.z - 1.25, s.x + .75, s.z + .45]));
      cand.push({ a, px, pz, sc: cl + .25 * Math.sin(a), cl }); }
    for (const sd of [1, -1]) { const c = cand.filter(c => Math.cos(c.a) * sd > .15 && c.cl > .4).sort((u, v) => v.sc - u.sc)[0];
      if (c) rest.push({ x: c.px, z: c.pz, rot: face(Math.cos(c.a), Math.sin(c.a)), fy: 0, sit: false, use: NIGHT ? '在平台欄杆邊看夜景' : '在平台欄杆邊看海' }); }
  }
  // 沒用到的側邊位置（橫式）放一座沒人的風機，海面不會空空的
  if (!portrait) for (const s of [1, -1].slice(nSide)) { const x = s * (SW / 2 + L.sg + 3.6), z = SZ + 1.2;
    B.add(cy(.6, .66, DY + .7, 20), tpM, x, (DY - .8) / 2, z); B.add(cy(1.5, 1.5, .26, 32), tpM, x, DY - .13, z); B.add(DISC, deckM, x, DY + .003, z, 0, 0, 0, 2.9, 1, 2.9);
    for (const yy of [DY + .52, DY + 1.02]) B.add(arcRail(1.43, .3), railM, x, yy, z, 0, -(PI / 2 + .3), 0);
    landing(x, z + 1.58, PI / 2, DY); turbine(x, DY, z, TH + .4, RR + .2, YAW, .85); B.add(sp(.09, 8, 6), beaconM, x, DY + TH + .6, z + .02); }

  // ---------- 變電站：黃色導管架腳、灰色設備層（南面寫「變電站」）、會議甲板 ----------
  const x0s = -SW / 2, x1s = SW / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lx = sx * (SW / 2 - 1.1), lz = SZ + sz * (SD / 2 - 1.0); B.add(cy(.3, .36, SY + .8, 12), M('jacket', C.jacket, { rough: .5 }), lx, (SY - 1.6) / 2, lz); foam(lx, lz, .42, .75); }
  B.add(bx(SW - 1.0, 1.33, SD - .6), M('module', C.module, { rough: .7 }), 0, SY - .885, SZ + .1);
  for (let k = 0; k < 6; k++) B.add(bx(.04, 1.2, .02), M('moduleLine', mix(C.module, '#000000', .18), { rough: .7, cast: false }), x0s + .5 + (k + .5) * (SW - 1) / 6, SY - .9, ZS - .19);
  B.add(bx(SW - 1.02, .12, .02), M('modBand', C.tp, { rough: .5, cast: false }), 0, SY - .33, ZS - .19);
  put(plate('變電站', .5, null, C.ink.sub, 900), SW / 2 - 2.4, SY - 1.0, ZS - .18);
  B.add(bx(SW, .22, SD), M('subSlab', mix(C.module, '#000000', .28), { rough: .7 }), 0, SY - .11, SZ); floorRect(subDeckM, x0s, ZN, x1s, ZS, SY + .003, 4);
  { const e = .06, X0 = x0s + e, X1 = x1s - e, t = v => (v - X0) / (X1 - X0);
    railEdge(X0, ZN + e, X1, ZN + e, SY, [[t(MX - .55), t(MX + .55)]]); railEdge(X0, ZS - e, X1, ZS - e, SY, [[t(GX - .55), t(GX + .55)]]);
    railEdge(X0, ZN + e, X0, ZS - e, SY); railEdge(X1, ZN + e, X1, ZS - e, SY); }
  landing(MX, ZN - .08, -PI / 2, SY);
  // LED 牆（大螢幕）與兩側的會議室小螢幕，上面掛「會議甲板」牌子
  const LH = LW * .5625, ly = SY + .95 + LH / 2, lz = ZN + .5, BH = L.BW * .5625, by = SY + 1.0 + BH / 2;
  B.add(rb(LW + .24, LH + .24, .16, .04, 1), mm.mon, 0, ly, lz - .1);
  for (const s of [-1, 1]) { B.add(bx(.14, ly - SY, .14), mm.mon, s * LW * .32, SY + (ly - SY) / 2, lz - .22); B.add(bx(.5, .05, .8), mm.mon, s * LW * .32, SY + .025, lz - .15); }
  const screen = { x: 0, y: ly, z: lz - .005, rot: 0, w: LW, h: LH };
  blk(-LW / 2 - .2, lz - .6, LW / 2 + .2, lz + .1);
  put(plate('變電站・會議甲板', portrait ? .4 : .5, '#1c2a3a', '#ffffff'), 0, ly + LH / 2 + .42, lz - .08);
  for (const [id, s] of [['meetA', -1], ['meetB', 1]]) { const bxp = s * (LW / 2 + .3 + L.BW / 2);
    B.add(rb(L.BW + .1, BH + .1, .08, .02, 1), mm.mon, bxp, by, lz - .06); B.add(bx(.08, by - SY, .08), mm.mon, bxp, SY + (by - SY) / 2, lz - .14); B.add(bx(.5, .04, .5), mm.mon, bxp, SY + .02, lz - .14);
    boards.push({ id, kind: 'meet', room: id, x: bxp, y: by, z: lz - .01, rot: 0, w: L.BW, h: BH }); blk(bxp - L.BW / 2 - .1, lz - .4, bxp + L.BW / 2 + .1, lz + .12); }
  const stands = [-1, 1].map(s => ({ x: s * (LW / 2 + .5), z: lz + .95, rot: PI - s * .4, fy: 0 }));
  rooms.push({ id: 'lobby', kind: 'lobby', label: '報告台・LED 大螢幕', seats: [], door: { x: 0, z: lz + 1.1, fy: 0 }, area: [-LW / 2 - 1, ZN, LW / 2 + 1, lz + 1.5], ys: [SY] });
  // 兩張會議桌（圓桌、椅子圍一圈）
  const meetTable = (id, label, [cx, cz], n, r0) => {
    const R = { id, kind: 'meet', label, cap: n, seats: [], door: { x: cx, z: cz + r0 + .95, fy: 0 }, area: [cx - r0 - .95, cz - r0 - .95, cx + r0 + .95, cz + r0 + .95], ys: [SY] }; rooms.push(R);
    roundTable(cx, SY, cz, r0); B.add(cy(.12, .14, .04, 16), mm.mon, cx, SY + .76, cz); B.add(cy(.05, .05, .01, 12), M('phoneLed', C.accent.lobby, { basic: true }), cx, SY + .785, cz);
    for (let k = 0; k < n; k++) { const a = (k + .5) / n * PI * 2, rr = r0 + .62, px = cx + Math.sin(a) * rr, pz = cz + Math.cos(a) * rr, rot = Math.atan2(px - cx, pz - cz);
      chair(px, SY, pz, rot, mm.meetChair); R.seats.push({ x: px, z: pz, rot, fy: 0 });
      const qx = cx + Math.sin(a) * (r0 - .3), qz = cz + Math.cos(a) * (r0 - .3); if (k % 2) B.add(bx(.2, .012, .28), mm.paper, qx, SY + .755, qz, 0, a, 0); else B.add(cy(.03, .03, .2, 10), M('bottle', '#bfe3ef', { rough: .1, metal: .1 }), qx, SY + .84, qz); }
    blk(cx - r0, cz - r0, cx + r0, cz + r0); pool(cx, SY, cz, r0 + 1.4, .55); };
  meetTable('meetA', '大會議桌', L.A, L.cap, L.r0); meetTable('meetB', '小會議桌', L.Bm, 6, .9);
  rest.push({ x: x1s - .95, z: ZN + 1.35, rot: -PI / 2, fy: 0, sit: false, use: '在變電站甲板看風機' }, { x: GX + 1.3, z: ZS - .55, rot: PI, fy: 0, sit: false, use: '在變電站看運維母船' });
  for (const s of [-1, 1]) { B.add(cy(.05, .06, 2.2, 8), wsteel, s * (SW / 2 - .25), SY + 1.1, ZS - .25); B.add(sp(.12, 10, 6), mm.lampOn, s * (SW / 2 - .25), SY + 2.25, ZS - .25); }

  // ---------- 運維母船（SOV）：船身、甲板、北邊舷牆、南邊欄杆；從船尾到船頭：老師、人資・培訓、舷梯、咖啡角、駕駛台＋直升機甲板 ----------
  const hb = BEAM / 2, bow0 = SEC.bow[0];
  const hullShape = (ins = 0) => { const s = new THREE.Shape(), h = hb - ins, x0 = SX0 + ins, xt = SX1 - ins * 1.6;
    s.moveTo(x0 + .5, -h); s.lineTo(bow0, -h); s.quadraticCurveTo(xt - .4, -h * .9, xt, 0); s.quadraticCurveTo(xt - .4, h * .9, bow0, h); s.lineTo(x0 + .5, h);
    s.quadraticCurveTo(x0, h, x0, h - .5); s.lineTo(x0, -h + .5); s.quadraticCurveTo(x0, -h, x0 + .5, -h); return s; };
  const ext = (ins, depth) => { const g = new THREE.ExtrudeGeometry(hullShape(ins), { depth, bevelEnabled: false, curveSegments: 10 }); g.rotateX(PI / 2); return g; };
  B.add(ext(0, SV - .35), M('hull', C.hull, { rough: .55 }), 0, SV, SVZ); B.add(ext(-.02, .95), M('hullLow', C.hullLow, { rough: .7 }), 0, .35, SVZ);
  B.add(ext(-.015, .12), M('sheer', '#ffffff', { rough: .5 }), 0, SV - .14, SVZ);
  { const t = tex(256, 256, (g, w, h) => { g.fillStyle = C.sovDeck; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,50,60,.16)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(0, 128, w, 1); g.fillRect(128, 0, 1, h);
      const r = rng(23); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '40,50,60'},${.03 + r() * .05})`; g.fillRect(r() * w, r() * h, 3, 3); } }, true); t.repeat.set(1 / 3, 1 / 3);
    const g = new THREE.ShapeGeometry(hullShape(.06), 10); g.rotateX(-PI / 2); B.add(g, M('sovDeck', '#ffffff', { map: t, rough: .8, cast: false }), 0, SV + .004, SVZ); }
  B.add(pad(SX1 - SX0 + .7, BEAM + .7, 2.2, .01), foamM, (SX0 + SX1) / 2 + .1, .02, SVZ);
  const [br0, br1] = SEC.bridge;
  { const gx0 = GX - .55, gx1 = GX + .55, wz = SVZ - hb + .06, bw = M('bulwark', '#f2f4f6', { rough: .6 });
    for (const [a, b] of [[SX0 + .5, gx0], [gx1, br0]]) if (b > a) { B.add(bx(b - a, .72, .1), bw, (a + b) / 2, SV + .36, wz); B.add(bx(b - a, .06, .16), M('cap', C.hull, { rough: .5 }), (a + b) / 2, SV + .74, wz); }
    railEdge(SX0 + .5, SVZ + hb - .07, br0, SVZ + hb - .07, SV); railEdge(SX0 + .07, SVZ - hb + .5, SX0 + .07, SVZ + hb - .5, SV);
    for (const s of [-1, 1]) { const a = Math.atan2(s * hb, SX1 - bow0 - .2), l = Math.hypot(hb, SX1 - bow0 - .2); B.add(bx(l, .55, .1), bw, (bow0 + SX1 - .2) / 2, SV + .27, SVZ + s * hb / 2, 0, a, 0); } }
  put(plate('SOV 運維母船', portrait ? .66 : .8, null, '#ffffff', 900), (SEC.cafe[0] + br1) / 2, (SV + .35) / 2 + .02, SVZ + hb + .02);
  // 駕駛台、直升機甲板、桅杆與雷達
  const radar = new THREE.Mesh(bx(.9, .05, .12), mm.mon); radar.castShadow = true;
  { const bw = br1 - br0, bd = BEAM - .5, bh = 2.3, xc = (br0 + br1) / 2, winM = M('bridgeWin', C.window, { rough: .2, metal: .3, emis: NIGHT ? '#ffd58a' : '#000000', ei: NIGHT ? .7 : 0 });
    B.add(rb(bw, bh, bd, .08, 1), M('bridge', C.bridge, { rough: .6 }), xc, SV + bh / 2, SVZ); B.add(bx(bw + .02, .5, bd + .02), winM, xc, SV + 1.62, SVZ);
    B.add(bx(bw + .3, .1, bd + .3), M('roof', '#dfe5ea', { rough: .5 }), xc, SV + bh + .05, SVZ);
    const hy = SV + bh + .55, hr = Math.min(hb - .1, 2.3, bw - .5), hx = br1 - .1, mx = br0 + .35;
    for (const [px, pz] of [[br0 + .3, SVZ - 1], [br0 + .3, SVZ + 1], [br1 - .2, SVZ - 1], [br1 - .2, SVZ + 1]]) B.add(bx(.12, .5, .12), wsteel, px, SV + bh + .3, pz);
    B.add(cy(hr, hr, .12, 8), M('heliBase', '#5b6672', { rough: .6 }), hx, hy, SVZ);
    const ht = tex(256, 256, (g, w) => { g.fillStyle = C.heli; g.fillRect(0, 0, w, w); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2, w * .36, 0, 7); g.stroke();
      g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, w / 2, w * .47, 0, 7); g.stroke(); g.fillStyle = '#ffffff'; g.font = `900 ${w * .42}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', w / 2, w / 2 + 6); });
    B.add(DISC, M('heli', '#ffffff', { map: ht, rough: .7, cast: false }), hx, hy + .065, SVZ, 0, 0, 0, hr * 1.86, 1, hr * 1.86);
    B.add(cy(.06, .07, 1.5, 8), wsteel, mx, SV + bh + .8, SVZ - .9); radar.position.set(mx, SV + bh + 1.58, SVZ - .9); G.add(radar);
    B.add(sp(.08, 8, 6), M('navW', '#ffffff', { basic: true }), mx, SV + bh + 1.7, SVZ - .9);
    B.add(sp(.09, 8, 6), M('navR', '#ff3b30', { basic: true }), xc, SV + 1.95, SVZ - bd / 2 - .06); B.add(sp(.09, 8, 6), M('navG', '#34c759', { basic: true }), xc, SV + 1.95, SVZ + bd / 2 + .06);
    blk(br0 - .1, SVZ - hb, br1 + .1, SVZ + hb);
    for (const s of [-1, 1]) B.add(cy(.12, .14, .3, 10), darkM, (bow0 + SX1) / 2 - .4, SV + .15, SVZ + s * .6);   // 船頭的纜樁
  }
  // 船尾的小吊車；看海的位置
  B.add(cy(.12, .15, 1.6, 10), M('crane', C.tp, { rough: .5 }), SX0 + .7, SV + .8, VZ0 + .2); B.add(bx(.12, .12, 1.4), M('crane', C.tp, { rough: .5 }), SX0 + .7, SV + 1.5, VZ0 + .75, .35, 0, 0); blk(SX0 + .45, VZ0 - .1, SX0 + .95, VZ0 + .45);
  for (const s of [-1, 1]) rest.push({ x: SX0 + .78, z: SVZ + s * .85, rot: PI / 2, fy: 0, sit: false, use: NIGHT ? '在船尾看夜景' : '在船尾看海' });
  // 老師的桌子（主管桌朝南，文件夾＝老師待辦）、書架、風機模型、會客椅
  let todo;
  { const [a0, a1] = SEC.boss, dx = portrait ? a0 + 1.7 : a0 + 2.1, dz = SVZ - (portrait ? .25 : .3);
    rug(dx, SV, dz + .25, Math.min(3.4, a1 - a0 - .5), BEAM - 1.6, '#d9c7a6', .35);
    B.at(dx, SV, dz, PI, () => {
      B.add(rb(2.0, .06, .9, .025, 1), mm.table, 0, .74, 0); B.add(rb(.5, .7, .82, .02, 1), mm.tleg, -.72, .36, 0); B.add(rb(.5, .7, .82, .02, 1), mm.tleg, .72, .36, 0); B.add(bx(.95, .45, .03), mm.tleg, 0, .48, -.4);
      B.add(rb(.5, .3, .02, .008, 1), mm.mon, 0, .98, -.18); B.add(bx(.46, .26, .004), mm.scr, 0, .98, -.168); B.add(bx(.04, .2, .04), mm.mon, 0, .85, -.21);
      B.add(rb(.42, .018, .14, .006, 1), mm.kbd, 0, .78, .08); mugAt(-.7, .77, .15); smallPlant(.75, .77, -.25, 2); });
    chair(dx, SV, dz - .78, PI, M('bossChair', '#2f3540', { rough: .7 }), { high: true });
    for (const s of [-.55, .55]) chair(dx + s, SV, dz + .95, 0, mm.meetChair, { noArms: true });
    blob(dx, SV, dz, 2.6, 1.8, 1); blk(dx - 1.05, dz - .5, dx + 1.05, dz + .5);
    todo = { x: dx - .45, y: SV + .77, z: dz + .12 };
    const sw = portrait ? 1.0 : 1.3; shelf(a0 + .2 + sw / 2, SV, VZ0 + .17, sw, 1.45, 23); blk(a0 + .15, VZ0 - .1, a0 + .25 + sw, VZ0 + .35);
    const tx = a1 - (portrait ? .42 : .6), tz = VZ0 + .45; B.add(rb(.4, .7, .4, .04, 1), mm.cab, tx, SV + .35, tz); turbine(tx, SV + .7, tz, .9, .32, 0, 1.2); blk(tx - .28, tz - .28, tx + .28, tz + .28);
    if (!portrait) { plant(a1 - .45, SV, VZ1 - .4, .9, 'monstera', 41); blk(a1 - .75, VZ1 - .7, a1 - .15, VZ1 - .1); }
    floorText('老師', portrait ? dx + 1.15 : dx, SV, LBZ, C.ink.boss, LBH);
    rooms.push({ id: 'boss', kind: 'boss', label: '老師的桌子', seats: [], door: { x: dx, z: VZ1 - .5, fy: 0 }, area: [a0, SVZ - hb, a1, SVZ + hb], ys: [SV] }); }
  // 人資・培訓：牆上的螢幕（手冊與已讀）、培訓桌（讀手冊的人坐這裡）、人資的座位、手冊書架
  { const [a0, a1] = SEC.hr, px = portrait ? 1.3 : 1.35, bxc = a0 + .45 + px, rz = [VZ0 + (portrait ? 1.3 : 1.35), VZ0 + (portrait ? 2.45 : 2.8)];
    const R = { id: 'hr', kind: 'train', label: '人資・培訓', who: { hr: true }, seats: [], door: { x: (a0 + a1) / 2, z: VZ1 - .5, fy: 0 }, area: [a0, SVZ - hb, a1, SVZ + hb], ys: [SV] }; rooms.push(R);
    const tw = L.tw, th = tw * .5625, ty = SV + 1.25 + th / 2;
    B.add(rb(tw + .1, th + .1, .06, .02, 1), mm.mon, bxc, ty, VZ0 + .02); for (const s of [-1, 1]) B.add(bx(.06, ty - SV, .06), mm.mon, bxc + s * (tw / 2 - .1), SV + (ty - SV) / 2, VZ0 - .02);
    boards.push({ id: 'train', kind: 'train', room: 'hr', x: bxc, y: ty, z: VZ0 + .055, rot: 0, w: tw, h: th }); blk(bxc - tw / 2 - .1, VZ0 - .15, bxc + tw / 2 + .1, VZ0 + .2);
    const tc = M('trainChair', mix(C.accent.train, '#ffffff', .15), { rough: .9 }), lap = M('lap', NIGHT ? '#8fb9e0' : '#cfe3f2', { basic: true });
    rug(bxc, SV, (rz[0] + rz[1]) / 2 - .3, 2 * px + .6, 3.0, mix(C.accent.train, '#ffffff', .82), .3);
    for (const z of rz) for (const s of [-.5, .5]) { const x = bxc + s * px;
      B.add(rb(1.05, .04, .5, .015, 1), mm.desk, x, SV + .72, z - .55); for (const sd of [-1, 1]) B.add(bx(.04, .7, .44), mm.leg, x + sd * .47, SV + .35, z - .55);
      B.at(x, SV + .74, z - .55, 0, () => { B.add(bx(.3, .012, .21), mm.mon, 0, .006, .02); B.add(bx(.3, .19, .01), mm.mon, 0, .1, -.08, -.3); B.add(bx(.27, .16, .004), lap, 0, .1, -.074, -.3); });
      chair(x, SV, z, 0, tc, { noArms: true }); train.push({ x, z, rot: 0, fy: 0 }); blk(x - .55, z - .85, x + .55, z - .28); }
    const hx = a1 - (portrait ? .95 : 1.05), hz = SVZ + (portrait ? .5 : .55), deco = deskUnit(hx, SV, hz, 0, seatN++), s = { x: hx, z: hz, rot: 0, fy: 0, deco, desk: true, room: 'hr' };
    R.seats.push(s); desks.push(s); blk(hx - .72, hz - 1.2, hx + .72, hz - .42);
    put(plate('人資', .2, mix(C.accent.train, '#1f2933', .2), '#ffffff'), hx, SV + 1.32, hz - 1.18);
    const sw = portrait ? 1.0 : 1.2; shelf(hx, SV, VZ0 + .17, sw, 1.3, 53, 0, true); blk(hx - sw / 2 - .05, VZ0 - .1, hx + sw / 2 + .05, VZ0 + .35);
    put(plate('手冊', .2, mix(C.accent.train, '#1f2933', .1), '#ffffff'), hx, SV + 1.5, VZ0 + .34);
    floorText('人資・培訓', (a0 + a1) / 2, SV, LBZ, C.ink.hr, LBH); }
  // 舷梯（walk-to-work）：從母船甲板斜上到變電站南緣，兩邊有扶手
  { const len = GZf - ZS, ga = Math.atan2(SY - SV, len), hyp = Math.hypot(len, SY - SV), my = (SY + SV) / 2, mz = (ZS + GZf) / 2;
    B.add(bx(.95, .1, hyp + .2), M('gwDeck', C.deck, { rough: .8 }), GX, my - .05, mz, ga, 0, 0);
    for (const s of [-1, 1]) { for (const yy of [.5, 1.0]) B.add(bx(.045, .045, hyp), railM, GX + s * .48, my + yy, mz, ga, 0, 0); B.add(bx(.06, .16, hyp), tpM, GX + s * .48, my + .02, mz, ga, 0, 0);
      for (let k = 0; k <= 3; k++) { const zz = ZS + len * k / 3; B.add(cy(.026, .026, 1.0, 6), railM, GX + s * .48, SY + (SV - SY) * k / 3 + .5, zz); }
      B.add(bx(.08, .9, .5), tpM, GX + s * .55, SV + .45, GZf + .15); } }
  // 咖啡角：吧台、面向南的沙發、茶几、懶骨頭
  { const [a0, a1] = SEC.cafe, bl = portrait ? 1.3 : 1.7, bxc = a0 + .2 + bl / 2, bz = VZ0 + .28;
    rooms.push({ id: 'cafe', kind: 'cafe', label: '咖啡角', seats: [], door: { x: (a0 + a1) / 2, z: VZ1 - .5, fy: 0 }, area: [a0, SVZ - hb, a1, SVZ + hb], ys: [SV] });
    B.add(rb(bl, .9, .5, .03, 1), mm.cab, bxc, SV + .45, bz); B.add(bx(bl + .04, .04, .55), M('ctTop', '#f6f4ef', { rough: .35 }), bxc, SV + .92, bz);
    B.add(rb(.34, .42, .3, .04, 1), M('coffee', '#2b2f36', { rough: .4, metal: .3 }), bxc - bl / 2 + .3, SV + 1.15, bz - .05); B.add(bx(.08, .04, .08), mm.chrome, bxc - bl / 2 + .3, SV + 1.07, bz + .1);
    for (let i = 0; i < 3; i++) mugAt(bxc + i * .14, SV + .94, bz + .05); blk(bxc - bl / 2 - .05, VZ0 - .1, bxc + bl / 2 + .05, bz + .3);
    for (const k of [.28, .72]) rest.push({ x: bxc - bl / 2 + bl * k, z: bz + .82, rot: 0, fy: 0, sit: false, use: '在咖啡角喝咖啡' });
    const sw = portrait ? 1.6 : 1.9, sx = a1 - sw / 2 - (portrait ? .2 : .4), sz = VZ0 + .5;
    sofa(sx, SV, sz, PI, sw, '#e8a33d'); coffeeTable(sx, SV, sz + .98, .3); blk(sx - sw / 2 - .05, VZ0 - .1, sx + sw / 2 + .05, sz + .45); blk(sx - .35, sz + .63, sx + .35, sz + 1.33);
    for (const s of sofaSeats(sx, sz, PI, sw)) rest.push({ ...s, fy: 0, sit: true, y: -.05, use: '在咖啡角沙發休息' });
    for (const [bxp, bzp, col] of portrait ? [[a0 + .7, SVZ + .95, '#2f6fe4']] : [[a0 + .9, SVZ + 1.05, '#2f6fe4'], [a1 - .7, SVZ + 1.15, '#d9694f']]) {
      B.add(sp(.42, 14, 10), M('bean' + col, col, { rough: 1 }), bxp, SV + .2, bzp, 0, 0, 0, 1.1, .55, 1.1); blob(bxp, SV, bzp, 1.1, 1.1, .7);
      rest.push({ x: bxp, z: bzp, rot: 0, fy: 0, sit: true, y: -.22, use: '在咖啡角的懶骨頭上休息' }); }
    floorText('咖啡角', (a0 + a1) / 2, SV, LBZ, C.ink.cafe, LBH); }
  for (const [px, pz] of [[SEC.boss[1], SVZ], [GX, SVZ], [SEC.cafe[1] - 1, SVZ]]) pool(px, SV, pz, 2.4, .55);

  // ---------- 遠方的風機、海鷗 ----------
  // 風場裡其他的風機：橫式放在兩側的空海面上，直式放在北邊與南邊（畫面外的也有，拉遠時看得到）
  const xa = Math.min(SX0, ...plats.map(p => p.x - p.r)), xb = Math.max(SX1, ...plats.map(p => p.x + p.r)), zN = Math.min(ZN, ...plats.map(p => p.z - p.r));
  const far = portrait ? [[-9, zN - 9], [9, zN - 12], [-14, SVZ + 9], [12, SVZ + 11], [xa - 8, SZ], [xb + 8, ZN]]
    : [[xa - 7, zN + 4], [xa - 10, SVZ - 1], [xb + 7, zN + 3], [xb + 10, SVZ - 2], [xa - 22, SZ - 3], [xb + 22, SZ], [-12, zN - 12], [14, zN - 13]];
  for (const [fx, fz] of far) { B.add(cy(.55, .6, 1.8, 12), tpM, fx, .3, fz); turbine(fx, 1.2, fz, 8.0, 3.6, PI / 2 - .5, .7); B.add(sp(.12, 8, 6), beaconM, fx, 1.2 + 8.0 + .3, fz); foam(fx, fz, .62, .95); }
  const gulls = [0, 1, 2].map(i => { const g = new THREE.Group(), wm = M('gull', '#ffffff', { rough: .8, cast: false }), body = new THREE.Mesh(sp(.12, 8, 6), wm); body.scale.set(.8, .7, 2.2); g.add(body);
    const wings = [-1, 1].map(s => { const pv = new THREE.Group(), w = new THREE.Mesh(bx(.7, .02, .2), wm); w.position.x = s * .35; pv.add(w); g.add(pv); return pv; });
    g.userData = { wings, r: 5 + i * 1.7, h: 8 + i * .9, ph: i * 2.1 }; G.add(g); return g; });

  // ---------- 交辦的無人機（吊著黃色文件夾）、交通船 ----------
  const drone = new THREE.Group(), dm = new THREE.Group(), props = []; drone.add(dm); drone.visible = false; G.add(drone);
  { const dk = M('drone', C.drone, { rough: .45, metal: .3 }), pm = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: .55, depthWrite: false });
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = mat !== pm; dm.add(m); return m; };
    add(rb(.46, .12, .46, .05, 1), dk, 0, .6, 0); for (const a of [PI / 4, -PI / 4]) add(bx(.05, .04, .82), dk, 0, .63, 0, a);
    for (const [x, z] of [[.29, .29], [-.29, .29], [.29, -.29], [-.29, -.29]]) { add(cy(.04, .04, .08, 8), dk, x, .67, z); props.push(add(cy(.2, .2, .01, 14), pm, x, .72, z)); }
    add(bx(.012, .38, .012), dk, 0, .35, 0); add(bx(.34, .44, .05), M('folder', C.folder, { rough: .6 }), 0, -.02, 0); add(bx(.28, .32, .01), mm.paper, 0, .02, .03);
    dm.scale.setScalar(1.5); }   // 放大一點，全景時也看得到
  const boatParts = [];
  { const sh = g => { g.userData.shared = true; return g; }, white = M('ctv', C.ctv, { rough: .5 }), top = M('ctvTop', C.ctvTop, { rough: .5 }), win = M('ctvWin', C.window, { rough: .2, emis: NIGHT ? '#ffd58a' : '#000000', ei: NIGHT ? .6 : 0 });
    const part = (geo, mat, x, y, z, rx = 0, cast = true) => boatParts.push({ geo: sh(geo), mat, x, y, z, rx, cast });
    for (const s of [-1, 1]) { part(new THREE.BoxGeometry(.42, .5, 3.2), white, s * .58, .02, -.2); part(new THREE.BoxGeometry(.42, .34, .8), white, s * .58, .12, 1.62, .45); }
    part(new THREE.BoxGeometry(1.6, .12, 3.3), M('ctvDeck', '#cfd6dc', { rough: .7 }), 0, .36, -.05); part(new THREE.BoxGeometry(1.5, .28, .24), darkM, 0, .32, 1.95);
    part(new THREE.BoxGeometry(1.3, .7, 1.1), top, 0, .77, .95); part(new THREE.BoxGeometry(1.32, .22, 1.12), win, 0, .95, .95); part(new THREE.BoxGeometry(1.42, .08, 1.22), white, 0, 1.16, .95);
    part(new THREE.BoxGeometry(.06, .5, .06), wsteel, 0, 1.45, .7);
    const wake = tex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.85)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });   // 靠船尾（貼圖下緣）最白
    const wg = new THREE.PlaneGeometry(1.5, 3.4); wg.rotateX(-PI / 2); part(wg, new THREE.MeshBasicMaterial({ map: wake, transparent: true, opacity: NIGHT ? .3 : .6, depthWrite: false }), 0, .09, -3.3, 0, false); }
  const makeBoat = () => { const g = new THREE.Group(); for (const p of boatParts) { const m = new THREE.Mesh(p.geo, p.mat); m.position.set(p.x, p.y, p.z); m.rotation.x = p.rx; m.castShadow = p.cast; g.add(m); } return g; };

  // ---------- 夜晚：變電站與母船上的燈 ----------
  if (NIGHT) { for (const [px, py, pz] of [[0, SY + 5.5, SZ + .5], [(SX0 + br0) / 2, SV + 5, SVZ]]) { const l = new THREE.PointLight('#ffd9a0', 45, 0, 1.3); l.position.set(px, py, pz); G.add(l); } }

  // ---------- 可走的範圍、甲板高度、在哪一座島、碼頭與航道 ----------
  const subRect = [x0s + .35, ZN + .35, x1s - .35, ZS - .35], sovRect = [SX0 + .45, VZ0, br0 - .05, VZ1], gwRect = [GX - .42, ZS - .4, GX + .42, GZf + .45];
  const inR = (x, z, [a, b, c, d]) => x >= a && x <= c && z >= b && z <= d;
  const walk = (x, z) => inR(x, z, subRect) || inR(x, z, sovRect) || inR(x, z, gwRect) || plats.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 <= (p.r - .4) ** 2);
  const ramp = z => SY + (SV - SY) * Math.min(1, Math.max(0, (z - ZS) / (GZf - ZS)));
  const heightAt = (x, z) => {
    if (Math.abs(x - GX) < .6 && z > ZS - .5 && z < GZf + .5) return ramp(z);
    if (x > x0s - .6 && x < x1s + .6 && z > ZN - .6 && z < ZS + .6) return SY;
    if (x > SX0 - .6 && x < SX1 + .6 && z > SVZ - hb - .6 && z < SVZ + hb + .6) return SV;
    for (const p of plats) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + .6) ** 2) return DY;
    return 0; };
  const isl = [{ id: 'main', d: (x, z) => Math.min(rectD(x, z, subRect), rectD(x, z, sovRect), rectD(x, z, gwRect)) }, ...plats.map(p => ({ id: p.id, d: (x, z) => Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r) }))];
  const islandAt = (x, z) => { let b = 'main', bd = 1e9; for (const I of isl) { const d = I.d(x, z); if (d < bd) { bd = d; b = I.id; } } return b; };
  // 船停在甲板邊外 1.9 m（船尾不會撞到登船梯；靠岸時船頭頂著登船梯）
  const OFF = 1.9, docks = { main: { x: MX, z: ZN + .5 } }, lanes = { main: [[MX, ZN - OFF], [MX, ZL]] };
  for (const p of plats) { const dx = Math.cos(p.da), dz = Math.sin(p.da), s = [p.x + dx * (p.r + OFF), p.z + dz * (p.r + OFF)];
    docks[p.id] = { x: p.x + dx * (p.r - .45), z: p.z + dz * (p.r - .45) }; lanes[p.id] = [s, [s[0], ZL]]; }
  const boatPath = (a, b) => { const pts = [];   // 碼頭外 → 航道 → 對方碼頭外（航道是 z = ZL 的直線，從哪一點接進來都可以直接開過去）
    for (const q of [...(lanes[a] || lanes.main), ...[...(lanes[b] || lanes.main)].reverse()]) { const l = pts[pts.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > .05) pts.push(q); }
    if (pts.length < 2) pts.push([pts[0][0] + .2, pts[0][1]]); return pts; };

  // ---------- 給 office.js 的資料 ----------
  B.build(G);
  const top = DY + TH + RR, outline = [];
  for (const p of plats) outline.push([p.x - p.r, DY, p.z - p.r], [p.x + p.r, DY, p.z - p.r], [p.x - p.r, 0, p.z + p.r + .3], [p.x + p.r, 0, p.z + p.r + .3], [p.x, top, p.z]);
  outline.push([x0s, 0, ZS], [x1s, 0, ZS], [x0s, SY, ZN], [x1s, SY, ZN], [-LW / 2, ly + LH / 2 + .6, lz], [LW / 2, ly + LH / 2 + .6, lz], [SX0, 0, SVZ + hb], [SX1, 0, SVZ], [SX0, SV + 1, SVZ - hb], [br0 + .5, SV + 4.1, SVZ - .9]);
  const xs = [x0s, x1s, SX0, SX1, ...plats.flatMap(p => [p.x - p.r, p.x + p.r])], zz = [ZN, SVZ + hb, ...plats.map(p => p.z - p.r)];
  const rowP = row.length ? row : plats, patrol = [{ x: x1s - 1.0, z: ZS - .8, fy: 0 }, { x: GX, z: SVZ + 1.3, fy: 0 }, { x: SX0 + 1.3, z: SVZ, fy: 0 }];
  if (rowP.length) patrol.push({ x: rowP[0].x, z: rooms.find(r => r.id === rowP[0].id).door.z, fy: 0 }, { x: rowP[rowP.length - 1].x, z: rooms.find(r => r.id === rowP[rowP.length - 1].id).door.z, fy: 0 });
  let t0 = 0;
  return {
    group: G, desks, rooms, rest, stands, patrol, train, boards, blocks, walk, heightAt, ground,
    screen, todo, entry: { x: SX0 + 1.1, z: SVZ + .4, fy: 0 },
    bounds: [Math.min(...xs) - 1.5, Math.min(...zz) - 1.5, Math.max(...xs) + 1.5, Math.max(...zz) + 1.5], outline, hs: [0, top], title: '離岸風場',
    summary: n => `${n.offices} 座風機平台（${n.seats} 席） ＋ 變電站會議甲板（${n.caps} 人） ＋ 運維母船：老師、人資・培訓、咖啡角`,
    islandAt, docks, boatPath, makeBoat, seaY: 0, boatDeck: .42, boatSpeed: 3.6,
    courier: { obj: drone, lift: 3, spin: t => { props.forEach((p, i) => { p.rotation.y = t * 40 + i; }); dm.rotation.z = Math.sin(t * 2.3) * .05; } },
    tick: t => { const dt = Math.min(.1, Math.max(0, t - t0)); t0 = t;
      for (const r of rotors) r.obj.rotation.z -= r.sp * dt;
      seaTex.offset.set(t * .011, t * .006); sparkTex.offset.set(-t * .017, t * .009); radar.rotation.y = t * 1.3;
      foams.forEach((f, i) => f.scale.setScalar(1 + .07 * Math.sin(t * 1.4 + i * 1.7)));
      if (NIGHT) beaconM.visible = (t % 2) < 1;
      for (const g of gulls) { const u = g.userData, a = t * .22 + u.ph; g.position.set(Math.cos(a) * u.r, u.h + Math.sin(t * .7 + u.ph) * .4, ZN - 1.5 + Math.sin(a) * u.r * .6);
        g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * .6); const f = .35 + Math.sin(t * 7 + u.ph) * .45; u.wings[0].rotation.z = f; u.wings[1].rotation.z = -f; } }
  };
}
wind.portrait = true;   // 直式、橫式畫面的配置不一樣（轉手機時重建）
wind.byTeam = true;     // 依 TEAM 分平台：人員組成改變時要重建
