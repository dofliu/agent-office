// 桌上模型（2026-12-13，老師從六個改版提案選了 3 離岸風場、5 桌上模型，兩個都做、可以切換）。
// 整間研究室是老師桌上的一盤六角格桌遊，從斜上方一眼看完，不會被牆或樓板擋住：
//   每個代理人坐自己的一格（格子跟著坐的人變成他的 TEAM 顏色，沒人坐的格子有「空位」牌），兩人以上的 TEAM 一區、一個人的 TEAM 合用「專案・個人」區、
//   其他 AI 坐「夥伴 AI」區；中間兩張圓會議桌（12 人、6 人）；南邊「人資・培訓」（人資的座位與培訓座位）和咖啡角；
//   北邊盤子外靠著一台平板＝大螢幕，前面是報告台；老師的指令卡（一張＝一件老師待辦）放在平板旁邊的桌面上（office.js 的 todo cards）。
// 人物底下是棋子的底座（piece），交辦是一張黃色指令卡從派的人飛到收的人（courier）。
// 收：{ P 配色, portrait 直式畫面, people:[{ team, label, ext, hr, color }], teamOrder, night 夜晚 }；回傳的欄位見 scenes.js 開頭，另外有
//   piece、courier { obj, spin(t) }、summary(數字) → 資訊列的說明。
import * as THREE from 'three';
import { PI, rng, mix, Builder, DEF, kit } from './kit.js';

const S = 1.2, W3 = S * Math.sqrt(3), HZ = S * 1.5;   // 六角格（尖角朝南北）：外接圓半徑、同一排的間距、排與排的間距
const hp = (r, c) => [W3 * (c + (r & 1) / 2), HZ * r];
const ring1 = (r, c) => (r & 1) ? [[r, c - 1], [r, c + 1], [r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]] : [[r, c - 1], [r, c + 1], [r - 1, c - 1], [r - 1, c], [r + 1, c - 1], [r + 1, c]];
const TDEF = {
  top: '#9a6b47', rim: '#3b2a20', grass: ['#a9c99b', '#b4d1a3', '#9fc393', '#bad5aa'], hill: '#86ad78', water: '#6fb8d8', home: '#ebe4d6',
  meet: '#cfc3f3', meet2: '#ddd4f7', hr: '#bfe6df', hr2: '#d3eee9', cafe: '#f3d6b5', cafe2: '#f7e4cc', stage: '#bcd3f7', stage2: '#d3e2fa',
  tablet: '#1d2026', card: '#f5c518', mug: '#f4f1ec', coffee: '#4a2c1d', pencil: '#f2b632', wood2: '#e9c89a', eraser: '#e58f9c', note: '#f3efe4', dice: '#fbfaf7', pip: '#1d2026',
  ink: { meet: '#5a4bb8', hr: '#1f6f63', cafe: '#8a5a1f', stage: '#2f5fb0' }
};

export function table({ P: P0 = {}, portrait = false, people = [], teamOrder = [], night = false }) {
  const C = { ...DEF, ...TDEF, ...P0, accent: { ...DEF.accent, ...(P0.accent || {}) }, ink: { ...TDEF.ink, ...(P0.ink || {}) } }, NIGHT = night || !!C.night;
  const G = new THREE.Group(), B = new Builder();
  const { M, bx, rb, cy, sp, ic, cone, pad, tex, plate, put, blob, pool, mm, chair, deskUnit, sofa, sofaSeats, coffeeTable, shelf, smallPlant, mugAt, roundTable, turbine, rotors } = kit(G, B, C, NIGHT);

  // ---------- 誰坐哪一區（兩人以上的 TEAM 自己一區，最多兩區） ----------
  const rank = k => { const i = teamOrder.indexOf(k); return i < 0 ? 99 : i; };
  const extP = people.filter(p => p.ext && !p.hr), staff = people.filter(p => !p.ext && !p.hr);
  const byTeam = new Map(); for (const p of staff) { if (!byTeam.has(p.team)) byTeam.set(p.team, []); byTeam.get(p.team).push(p); }
  const teamList = [...byTeam.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const own = teamList.filter(([, l]) => l.length >= 2).slice(0, 2), ownKeys = new Set(own.map(([k]) => k)), shared = staff.filter(p => !ownKeys.has(p.team));

  // ---------- 盤面：先放固定的（報告台、四朵「花」＝會議桌、人資、咖啡角），再放各區的格子，最後補草地、小山、湖 ----------
  // 直式畫面（手機）盤子窄而長；格子的座標是 (排 r, 欄 c)，r 往南增加
  const LAY = portrait ? {
    stage: [[-6, -1], [-6, 0], [-6, 1]], meetA: [-3, 0], meetB: [1, 0], hr: [4, -3], cafe: [4, 3],
    own: [{ r: -1, c: -4, w: 2 }, { r: -1, c: 3, w: 2 }], shared: { r: -5, c: 2, w: 3 }, ext: { r: -5, c: -4, w: 3 },
    hills: [[-6, -4], [-6, 4]], water: [[5, -1], [5, 0], [5, 1]], trees: [[2, -4], [-2, 4], [2, -2], [6, 0], [-1, -2]]
  } : {
    stage: [[-4, -1], [-4, 0], [-4, 1]], meetA: [0, 0], meetB: [3, -1], hr: [3, -5], cafe: [3, 4],
    own: [{ r: -1, c: -6, w: 2 }, { r: -1, c: 5, w: 2 }], shared: { r: -3, c: -5, w: 3 }, ext: { r: -3, c: 2, w: 4 },
    hills: [[-4, -6], [-4, 6]], water: [[2, 6], [3, 6], [4, 6]], trees: [[4, -3], [4, 2], [4, 1], [2, -6], [4, -6], [-2, -1], [-2, 1]]
  };
  const cells = new Map(), key = (r, c) => r + ',' + c, at = (r, c) => cells.get(key(r, c));
  const take = (r, c, kind, extra = {}) => { const k = key(r, c); if (cells.has(k)) return null; const [x, z] = hp(r, c), o = { r, c, x, z, kind, ...extra }; cells.set(k, o); return o; };
  for (const [r, c] of LAY.stage) take(r, c, 'stage');
  const flower = (id, [r, c], kind) => { const ctr = take(r, c, kind, { center: id }); for (const [a, b] of ring1(r, c)) take(a, b, kind + '2'); return ctr; };
  const fA = flower('meetA', LAY.meetA, 'meet'), fB = flower('meetB', LAY.meetB, 'meet'), fH = flower('hr', LAY.hr, 'hr'), fC = flower('cafe', LAY.cafe, 'cafe');
  // 一區的格子：從 (r, c) 開始一排 w 格往南排，被佔走的格子跳過
  const block = ({ r, c, w }, n, zone) => { const out = []; for (let rr = r; out.length < n && rr < r + 30; rr++) for (let cc = c; cc < c + w && out.length < n; cc++) { const o = take(rr, cc, 'home', { zone }); if (o) out.push(o); } return out; };
  const zones = [];
  const zone = (id, label, who, list, spot, color) => { const n = Math.max(2, list.length + 1);   // 多一格空位給新人
    zones.push({ id, label, who, color, cells: block(spot, n, id) }); };
  own.forEach(([k, l], i) => zone('o:' + k, l[0].label || k, { teams: [k] }, l, LAY.own[i], l[0].color || C.accent.office));
  if (shared.length || !own.length) zone('o:share', '專案・個人', { rest: true }, shared, LAY.shared, C.accent.share);
  if (extP.length) zone('o:partner', '夥伴 AI', { ext: true }, extP, LAY.ext, C.accent.partner);
  for (const [r, c] of LAY.hills) take(r, c, 'hill');
  for (const [r, c] of LAY.water) take(r, c, 'water');
  let r0 = 1e9, r1 = -1e9, c0 = 1e9, c1 = -1e9;
  for (const o of cells.values()) { r0 = Math.min(r0, o.r); r1 = Math.max(r1, o.r); c0 = Math.min(c0, o.c); c1 = Math.max(c1, o.c); }
  r1 += 1;   // 南邊多一排草地（新來的人從這裡走上盤子）
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) take(r, c, 'grass');
  for (const [r, c] of LAY.trees) { const o = at(r, c); if (o && o.kind === 'grass') o.tree = true; }
  // 盤子的範圍（公尺）：奇數排往東多半格
  const bx0 = W3 * c0 - W3 / 2 - .5, bx1 = W3 * (c1 + .5) + W3 / 2 + .5, bz0 = HZ * r0 - S - .5, bz1 = HZ * r1 + S + .5;

  // ---------- 可走：在盤子上、不是小山或湖的格子；擋路的家具另外記 ----------
  const cellAt = (x, z) => { let best = null, bd = 1e9; const rr = Math.round(z / HZ);
    for (let r = rr - 1; r <= rr + 1; r++) { const cc = Math.round(x / W3 - (r & 1) / 2); for (let c = cc - 1; c <= cc + 1; c++) { const o = at(r, c); if (!o) continue; const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; best = o; } } }
    return best && bd < S * S ? best : null; };
  const walk = (x, z) => { const o = cellAt(x, z); return !!o && o.kind !== 'hill' && o.kind !== 'water' && !o.tree; };
  const blocks = [], blk = (x0, z0, x1, z1) => blocks.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);

  // ---------- 桌面、盤子、格子 ----------
  const grainTex = tex(512, 512, (g, w, h) => { g.fillStyle = C.top; g.fillRect(0, 0, w, h); const r = rng(9);
    for (let i = 0; i < 70; i++) { const y = r() * h, a = .05 + r() * .1; g.strokeStyle = r() < .5 ? `rgba(70,40,20,${a})` : `rgba(255,220,170,${a * .7})`; g.lineWidth = 1 + r() * 3;
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 70 + i) * 5); g.stroke(); } }, true);
  grainTex.repeat.set(6, 5);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), M('deskTop', '#ffffff', { map: grainTex, rough: .55, cast: false })); top.rotation.x = -PI / 2; top.position.y = -.5; top.receiveShadow = true; G.add(top);
  B.add(rb(bx1 - bx0 + .6, .22, bz1 - bz0 + .6, .12, 2), M('rim', C.rim, { rough: .6 }), (bx0 + bx1) / 2, -.41, (bz0 + bz1) / 2);
  B.add(rb(bx1 - bx0, .06, bz1 - bz0, .05, 1), M('rimIn', mix(C.rim, '#000000', .2), { rough: .9, cast: false }), (bx0 + bx1) / 2, -.31, (bz0 + bz1) / 2);
  const hexG = h => cy(S * .95, S * .95, h, 6), tileM = {};
  const tm = col => tileM[col] || (tileM[col] = M('tile' + col, col, { rough: .85 }));
  const hsh = o => (((o.r + 99) * 73 + (o.c + 99) * 37) >>> 0) % 4;
  let seatN = 0;
  for (const o of cells.values()) {
    if (o.kind === 'home') continue;   // 各區的格子跟著座位畫（每格一個材質，坐的人決定顏色）
    if (o.kind === 'hill') { B.add(hexG(.62), tm(C.hill), o.x, .01, o.z); B.add(cone(S * .7, .5, 6), tm(mix(C.hill, '#ffffff', .15)), o.x, .55, o.z); turbine(o.x, .45, o.z, 2.0, .62, PI / 2, 1.1); continue; }
    if (o.kind === 'water') { B.add(hexG(.18), M('water', C.water, { rough: .15, metal: .1 }), o.x, -.21, o.z); B.add(hexG(.02), M('waterHi', '#ffffff', { basic: true, op: .18 }), o.x, -.1, o.z, 0, 0, 0, .7, 1, .7); continue; }
    const col = o.kind === 'grass' ? C.grass[hsh(o)] : C[o.kind] || C.grass[0];
    B.add(hexG(.3), tm(col), o.x, -.15, o.z);
    if (o.tree) { const r = rng(o.r * 31 + o.c * 7 + 3), s = .5 + r() * .15;
      if (r() < .5) { B.add(cy(.07, .09, .7 * s, 8), mm.trunk, o.x, .35 * s, o.z); for (const [k, y] of [[1, .9], [.75, 1.35], [.5, 1.75]]) B.add(cone(.75 * k * s * 1.4, .8 * s, 8), [mm.plA, mm.plC, mm.plB][Math.round(k * 4) % 3], o.x, y * s * 1.1, o.z); }
      else { B.add(cy(.07, .1, 1.0 * s, 8), mm.trunk, o.x, .5 * s, o.z); for (let i = 0; i < 5; i++) B.add(ic(.42 * s, 1), [mm.plA, mm.plB, mm.plC][i % 3], o.x + (r() - .5) * .5, (1.25 + r() * .45) * s, o.z + (r() - .5) * .5, r() * 3, r() * 3, 0); }
      blob(o.x, 0, o.z, 1.6, 1.6, .7); }
  }
  // 平平貼在盤子上的字（區名）
  const floorText = (text, x, z, col, h = .44) => { const m = put(plate(text, h, null, col, 900), x, .02, z); m.rotation.x = -PI / 2; return m; };

  // ---------- 各區的座位：一格一張辦公桌（人坐在格子中心偏南、桌子在北邊） ----------
  const desks = [], rooms = [], rest = [], train = [], boards = [];
  const room = (id, kind, label, list, extra = {}) => { const xs = list.map(o => o.x), zs = list.map(o => o.z), a = [Math.min(...xs) - W3 / 2, Math.min(...zs) - S, Math.max(...xs) + W3 / 2, Math.max(...zs) + S];
    const R = { id, kind, label, seats: [], door: { x: (a[0] + a[2]) / 2, z: a[3] - .6, fy: 0 }, area: a, ys: [0], ...extra }; rooms.push(R); return R; };
  for (const Z of zones) {
    const R = room(Z.id, 'office', Z.label, Z.cells, { who: Z.who }), base = mix(Z.color, '#ffffff', .8);
    for (const o of Z.cells) {
      const tmat = M('homeTile' + seatN, base, { rough: .85 }); B.add(hexG(.3), tmat, o.x, -.15, o.z);
      const z = o.z + .4, deco = deskUnit(o.x, 0, z, 0, seatN++); deco.tint.push([tmat, .55, base]);
      const s = { x: o.x, z, rot: 0, fy: 0, deco, desk: true, room: Z.id }; R.seats.push(s); desks.push(s); blk(o.x - .72, z - 1.2, o.x + .72, z - .42);
    }
    const south = Math.max(...Z.cells.map(o => o.z)), xs = Z.cells.map(o => o.x);
    floorText(Z.label, (Math.min(...xs) + Math.max(...xs)) / 2, south + 1.0, mix(Z.color, '#1f2933', .35));
  }

  // ---------- 會議桌（圓桌、椅子圍一圈，北邊一台小螢幕顯示這場會議） ----------
  const meetTable = (id, label, f, n, r0) => {
    const R = room(id, 'meet', label, [f, ...ring1(f.r, f.c).map(([a, b]) => at(a, b))].filter(Boolean), { cap: n });
    roundTable(f.x, 0, f.z, r0); B.add(cy(.12, .14, .04, 16), mm.mon, f.x, .76, f.z); B.add(cy(.05, .05, .01, 12), M('phoneLed', C.accent.lobby, { basic: true }), f.x, .785, f.z);
    for (let i = 0; i < n; i++) { const a = (i + .5) / n * PI * 2, rr = r0 + .62, x = f.x + Math.sin(a) * rr, z = f.z + Math.cos(a) * rr, rot = Math.atan2(x - f.x, z - f.z);
      chair(x, 0, z, rot, mm.meetChair); R.seats.push({ x, z, rot, fy: 0 });
      const px = f.x + Math.sin(a) * (r0 - .3), pz = f.z + Math.cos(a) * (r0 - .3); if (i % 2) B.add(bx(.2, .012, .28), mm.paper, px, .755, pz, 0, a, 0); else B.add(cy(.03, .03, .2, 10), M('bottle', '#bfe3ef', { rough: .1, metal: .1 }), px, .84, pz); }
    blk(f.x - r0, f.z - r0, f.x + r0, f.z + r0);
    const w = n > 8 ? 1.9 : 1.45, h = w * .5625, bz = f.z - r0 - 1.45, by = 1.55 + h / 2;
    for (const s of [-1, 1]) { B.add(bx(.05, by + h / 2, .05), mm.metal, f.x + s * (w / 2 - .1), (by + h / 2) / 2, bz - .04); B.add(bx(.08, .03, .42), mm.metal, f.x + s * (w / 2 - .1), .015, bz - .04); }
    B.add(rb(w + .1, h + .1, .06, .02, 1), mm.mon, f.x, by, bz - .04); boards.push({ id, kind: 'meet', room: id, x: f.x, y: by, z: bz - .005, rot: 0, w, h });
    blk(f.x - w / 2, bz - .3, f.x + w / 2, bz + .2);
    floorText(`${label}（${n} 人）`, f.x, f.z + r0 + 1.75, C.ink.meet, .4);
    return R;
  };
  meetTable('meetA', '會議桌', fA, portrait ? 10 : 12, portrait ? 1.35 : 1.55); meetTable('meetB', '小會議桌', fB, 6, .9);

  // ---------- 人資・培訓：中間是人資的辦公桌，旁邊幾張培訓桌（讀手冊的人坐這裡），北邊螢幕與手冊書架 ----------
  { const f = fH, R = room('hr', 'train', '人資・培訓', [f, ...ring1(f.r, f.c).map(([a, b]) => at(a, b))].filter(Boolean), { who: { hr: true } });
    const z = f.z + .4, deco = deskUnit(f.x, 0, z, 0, seatN++), s = { x: f.x, z, rot: 0, fy: 0, deco, desk: true, room: 'hr' }; R.seats.push(s); desks.push(s); blk(f.x - .72, z - 1.2, f.x + .72, z - .42);
    put(plate('人資', .2, mix(C.accent.train, '#1f2933', .2), '#ffffff'), f.x, 1.32, z - 1.18);
    const ring = ring1(f.r, f.c).map(([a, b]) => at(a, b)).filter(Boolean), trainCells = ring.filter(o => Math.abs(o.z - f.z) < .1 || o.z > f.z);   // 東、西、南邊的格子
    const tc = M('trainChair', mix(C.accent.train, '#ffffff', .15), { rough: .9 }), lap = M('lap', NIGHT ? '#8fb9e0' : '#cfe3f2', { basic: true });
    for (const o of trainCells) { const x = o.x, sz = o.z + .25;
      B.add(rb(1.05, .04, .5, .015, 1), mm.desk, x, .72, sz - .55); for (const sd of [-1, 1]) B.add(bx(.04, .7, .44), mm.leg, x + sd * .47, .35, sz - .55);
      B.at(x, .74, sz - .55, 0, () => { B.add(bx(.3, .012, .21), mm.mon, 0, .006, .02); B.add(bx(.3, .19, .01), mm.mon, 0, .1, -.08, -.3); B.add(bx(.27, .16, .004), lap, 0, .1, -.074, -.3); });
      chair(x, 0, sz, 0, tc, { noArms: true }); train.push({ x, z: sz, rot: 0, fy: 0 }); blk(x - .55, sz - .85, x + .55, sz - .28); }
    const w = 1.6, h = w * .5625, bzz = f.z - 2.35, by = 1.7 + h / 2, bxx = f.x - .95;
    for (const sd of [-1, 1]) { B.add(bx(.05, by + h / 2, .05), mm.metal, bxx + sd * (w / 2 - .1), (by + h / 2) / 2, bzz - .04); B.add(bx(.08, .03, .42), mm.metal, bxx + sd * (w / 2 - .1), .015, bzz - .04); }
    B.add(rb(w + .1, h + .1, .06, .02, 1), mm.mon, bxx, by, bzz - .04); boards.push({ id: 'train', kind: 'train', room: 'hr', x: bxx, y: by, z: bzz - .005, rot: 0, w, h }); blk(bxx - w / 2, bzz - .3, bxx + w / 2, bzz + .2);
    shelf(f.x + 1.15, 0, f.z - 1.95, 1.1, 1.25, 53, 0, true); blk(f.x + .55, f.z - 2.15, f.x + 1.75, f.z - 1.75);
    put(plate('手冊', .2, mix(C.accent.train, '#1f2933', .1), '#ffffff'), f.x + 1.15, 1.42, f.z - 1.78);
    floorText('人資・培訓', f.x, f.z + 2.75, C.ink.hr, .4);
  }

  // ---------- 咖啡角：吧台、沙發、懶骨頭（休息的人有時來這裡） ----------
  { const f = fC; room('cafe', 'cafe', '咖啡角', [f, ...ring1(f.r, f.c).map(([a, b]) => at(a, b))].filter(Boolean));
    const cz = f.z - .55; B.add(rb(1.7, .9, .55, .03, 1), mm.cab, f.x, .45, cz); B.add(bx(1.74, .04, .6), M('ctTop', '#f6f4ef', { rough: .35 }), f.x, .92, cz);
    B.add(rb(.36, .44, .32, .04, 1), M('coffee', '#2b2f36', { rough: .4, metal: .3 }), f.x - .45, 1.16, cz - .05); B.add(bx(.09, .04, .09), mm.chrome, f.x - .45, 1.08, cz + .1);
    for (let i = 0; i < 3; i++) mugAt(f.x + .05 + i * .14, .94, cz + .05); smallPlant(f.x + .6, .94, cz - .05, 5); blk(f.x - .9, cz - .35, f.x + .9, cz + .32);
    for (const sd of [-1, 1]) rest.push({ x: f.x + sd * .42, z: cz + .75, rot: 0, fy: 0, sit: false, use: '在咖啡角喝咖啡' });
    const sz = f.z + 1.65; sofa(f.x, 0, sz, 0, 1.9, '#e8a33d'); coffeeTable(f.x, 0, sz - .95, .3); blk(f.x - 1, sz - .45, f.x + 1, sz + .45); blk(f.x - .35, sz - 1.3, f.x + .35, sz - .6);
    for (const s of sofaSeats(f.x, sz, 0, 1.9)) rest.push({ ...s, fy: 0, sit: true, y: -.05, use: '在咖啡角沙發休息' });
    for (const sd of [-1, 1]) { const x = f.x + sd * 1.75, z = f.z + .35, rot = sd > 0 ? PI / 2 : -PI / 2;   // 懶骨頭（面向吧台）
      B.add(sp(.42, 14, 10), M('bean' + sd, sd > 0 ? '#2f6fe4' : '#d9694f', { rough: 1 }), x, .2, z, 0, 0, 0, 1.1, .55, 1.1); blob(x, 0, z, 1.1, 1.1, .7);
      rest.push({ x, z, rot, fy: 0, sit: true, y: -.22, use: '在咖啡角的懶骨頭上休息' }); }
    floorText('咖啡角', f.x, f.z + 2.75, C.ink.cafe, .4);
  }

  // ---------- 報告台與平板（＝大螢幕）：平板靠在盤子北邊的桌面上，往後仰 ----------
  const stageCells = LAY.stage.map(([r, c]) => at(r, c)).filter(Boolean), sc = stageCells[1] || stageCells[0];
  room('lobby', 'lobby', '報告台・大螢幕', stageCells);
  B.add(rb(.7, 1.0, .45, .04, 1), M('lectern', C.table, { rough: .55 }), sc.x, .5, sc.z - .2); B.add(bx(.6, .04, .4), M('ctTop', '#f6f4ef', { rough: .35 }), sc.x, 1.02, sc.z - .2, -.25); blk(sc.x - .4, sc.z - .45, sc.x + .4, sc.z + .05);
  const stands = [stageCells[0], stageCells[stageCells.length - 1]].map((o, i) => ({ x: o.x, z: o.z - .3, rot: PI + (i ? -.35 : .35), fy: 0 }));
  floorText('報告台', sc.x, sc.z + 1.05, C.ink.stage, .38);
  const TW = portrait ? 5.6 : 7.6, TH = TW * .592, tilt = -.3, tz = bz0 - .9, tab = new THREE.Group(); tab.position.set(sc.x, -.5, tz); tab.rotation.x = tilt; G.add(tab);
  const tabM = M('tablet', C.tablet, { rough: .35, metal: .2 });
  const tb = new THREE.Mesh(rb(TW, TH, .26, .3, 3), tabM); tb.position.set(0, TH / 2, 0); tb.castShadow = true; tab.add(tb);
  const cam = new THREE.Mesh(cy(.05, .05, .02, 12), M('tabCam', '#3a4048', { rough: .3 })); cam.rotation.x = PI / 2; cam.position.set(0, TH - .16, .135); tab.add(cam);
  const kick = new THREE.Mesh(bx(TW * .45, .1, 1.3), tabM); kick.rotation.x = .55; kick.position.set(0, TH * .3, -.55); tab.add(kick);   // 背後的支架
  tab.updateMatrixWorld(true);
  const sw = TW - .5, sh = sw * .5625, scrC = new THREE.Vector3(0, TH / 2 + .02, .135).applyMatrix4(tab.matrixWorld), topP = new THREE.Vector3(0, TH, 0).applyMatrix4(tab.matrixWorld);
  const screen = { x: scrC.x, y: scrC.y, z: scrC.z, rot: 0, tilt, w: sw, h: sh };

  // ---------- 盤子外的桌面小東西：骰子、鉛筆、筆記本、很大的咖啡杯（比例尺）、夜晚的檯燈 ----------
  const die = (x, z, n, ry) => B.at(x, -.5, z, ry, () => { B.add(rb(.9, .9, .9, .12, 2), M('dice', C.dice, { rough: .4 }), 0, .45, 0);
    const pips = { 3: [[-.24, -.24], [0, 0], [.24, .24]], 5: [[-.24, -.24], [.24, -.24], [0, 0], [-.24, .24], [.24, .24]] }[n];
    for (const [a, b] of pips) B.add(cy(.08, .08, .01, 12), M('pip', C.pip, { rough: .5, cast: false }), a, .905, b); });
  // 老師的指令卡（office.js 畫，兩排共 6.4 × 3.2 公尺）：放在平板旁邊（盤子北邊的桌面上），盤子東南角外兩顆骰子
  const cardX = sc.x + TW / 2 + 4.0, cardZ = bz0 - 2.3;
  die(bx1 + 1.6, bz1 - 1.2, 5, .4); die(bx1 + 1.3, bz1 - 3.2, 3, -.3);
  B.at(bx0 - 1.8, -.15, (bz0 + bz1) / 2 - 1, .55, () => { B.add(cy(.35, .35, 10, 6), M('pencil', C.pencil, { rough: .5 }), 0, 0, 0, 0, 0, PI / 2); B.add(cone(.35, 1.2, 6), M('wood2', C.wood2, { rough: .8 }), -5.6, 0, 0, 0, 0, PI / 2);
    B.add(cone(.12, .42, 6), mm.kbd, -6.0, 0, 0, 0, 0, PI / 2); B.add(cy(.36, .36, .9, 12), M('eraser', C.eraser, { rough: .9 }), 5.45, 0, 0, 0, 0, PI / 2); B.add(cy(.37, .37, .3, 12), mm.chrome, 4.9, 0, 0, 0, 0, PI / 2); });
  B.at(bx0 - 6.5, -.5, (bz0 + bz1) / 2 + 3, .12, () => { B.add(rb(8, .35, 10.5, .08, 1), M('note', C.note, { rough: .9 }), 0, .175, 0); for (let i = 0; i < 14; i++) B.add(bx(7.2, .004, .02), M('noteLine', '#9fb6cf', { basic: true, cast: false }), .2, .353, -4.4 + i * .68);
    for (let i = 0; i < 10; i++) B.add(cy(.12, .12, .5, 10), mm.chrome, -3.9, .4, -4.5 + i, PI / 2); });
  const mx = bx1 + (portrait ? 3.4 : 4.8), mz = portrait ? (bz0 + bz1) / 2 + 3 : bz0 + 6.5, steam = [];
  B.add(cy(2.6, 2.4, 5.4, 40), M('bigMug', C.mug, { rough: .35 }), mx, -.5 + 2.7, mz); B.add(cy(2.36, 2.36, .05, 40), M('bigCoffee', C.coffee, { rough: .2 }), mx, -.5 + 4.98, mz);
  { const hd = new THREE.Mesh(new THREE.TorusGeometry(1.25, .32, 10, 24, PI), M('bigMug', C.mug, { rough: .35 })); hd.rotation.z = -PI / 2; hd.position.set(mx + 2.5, -.5 + 2.8, mz); hd.castShadow = true; G.add(hd); }
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(sp(.55, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .4, depthWrite: false })); s.position.set(mx + (i - 1.5) * .7, 5.5, mz); G.add(s); steam.push(s); }
  if (NIGHT) {   // 夜晚：桌燈照著盤子
    const lx = bx0 - 1.2, lz = bz0 - 1.0;
    B.add(cy(.9, 1.0, .2, 24), mm.metal, lx, -.4, lz); B.add(bx(.18, 6.2, .18), mm.metal, lx + 1.2, 2.5, lz + .6, .25, 0, -.35); B.add(bx(.16, 4.6, .16), mm.metal, lx + 3.4, 6.0, lz + 1.6, -.85, 0, -.9);
    B.add(cy(.6, 1.4, 1.2, 20), mm.lampOn, lx + 5.0, 6.6, lz + 3.0, .6, 0, .5);
    const pl = new THREE.PointLight('#ffd9a0', 60, 0, 1.2); pl.position.set((bx0 + bx1) / 2 - 2, 9, (bz0 + bz1) / 2 - 1); G.add(pl);
    pool((bx0 + bx1) / 2, -.49, (bz0 + bz1) / 2, Math.min(bx1 - bx0, bz1 - bz0) * .6, .35);
    for (const o of [fA, fB, fC, fH]) pool(o.x, 0, o.z, 2.2, .45);
  }

  // ---------- 小山旁、湖邊的長椅（休息的去處） ----------
  for (const o of cells.values()) if (o.kind === 'water') {
    const nb = ring1(o.r, o.c).map(([a, b]) => at(a, b)).find(q => q && q.kind === 'grass' && !q.tree && !q.used && Math.abs(q.z - o.z) < .1);
    if (!nb) continue; nb.used = true; const rot = Math.atan2(nb.x - o.x, nb.z - o.z);   // 面向湖
    B.at(nb.x, 0, nb.z, rot, () => { B.add(rb(1.3, .06, .4, .02, 1), mm.table, 0, .42, -.05); B.add(rb(1.3, .3, .05, .02, 1), mm.table, 0, .66, .17, -.15); for (const sd of [-1, 1]) B.add(bx(.05, .42, .36), mm.steel, sd * .56, .21, 0); });
    blk(nb.x - .7, nb.z - .3, nb.x + .7, nb.z + .3);
    for (const sd of [-.3, .3]) rest.push({ x: nb.x + Math.cos(rot) * sd, z: nb.z - Math.sin(rot) * sd, rot, fy: 0, sit: true, y: -.04, use: NIGHT ? '在湖邊看星星' : '在湖邊吹風' });
  }

  // ---------- 給 office.js 的資料 ----------
  const grassCells = [...cells.values()].filter(o => o.kind === 'grass' && !o.tree && !o.used && walk(o.x, o.z));
  const near = (x, z) => grassCells.reduce((b, o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (b.x - x) ** 2 + (b.z - z) ** 2 ? o : b, grassCells[0]);
  const patrol = [[bx0, bz0], [(bx0 + bx1) / 2, bz0 + 2], [bx1, bz0], [bx1, bz1], [(bx0 + bx1) / 2, bz1], [bx0, bz1]].map(([x, z]) => near(x, z)).map(o => ({ x: o.x, z: o.z, fy: 0 }));
  const ent = near((bx0 + bx1) / 2, bz1);
  // 交辦的指令卡（office.js 讓它從派的人飛到收的人）
  const card = new THREE.Group(), cm = new THREE.Group(); card.add(cm); card.visible = false; G.add(card);
  { const a = new THREE.Mesh(bx(.8, .04, 1.1), M('cardBack', C.card, { rough: .6 })), b2 = new THREE.Mesh(bx(.56, .01, .74), M('cardFace', '#fffaf0', { rough: .8, cast: false })); b2.position.y = .025; a.castShadow = true; cm.add(a, b2); cm.rotation.x = -.5; }
  B.build(G);
  const outline = [[bx0, 0, bz0], [bx1, 0, bz0], [bx0, 0, bz1], [bx1, 0, bz1], [sc.x - TW / 2, topP.y, topP.z], [sc.x + TW / 2, topP.y, topP.z]];
  // 「地面」按鈕（office.js）：木桌面 → 淺色 → 白色。桌面拿掉木紋，盤子上的草地格一起變淺（淺色）或變白（白色，像建築白模）；
  // TEAM 的區、會議桌、人資、咖啡角的格子顏色不變
  const topM = top.material, grassM = [...new Set(C.grass)].map(c => [tm(c), c]);
  const ground = { name: '桌面', set: mode => { const plain = mode === 'light' || mode === 'white';
    topM.map = plain ? null : grainTex; topM.color.set(mode === 'light' ? '#ece6dc' : '#ffffff'); topM.roughness = plain ? .9 : .55; topM.needsUpdate = true;
    for (const [m, c] of grassM) m.color.set(mode === 'white' ? '#f7f7f4' : mode === 'light' ? mix(c, '#ffffff', .6) : c);
    for (const m of [topM, ...grassM.map(g => g[0])]) { m.emissive.set(plain ? m.color : '#000000'); m.emissiveIntensity = plain ? (NIGHT ? .06 : .16) : 1; } } };   // 補一點自發光，白色才不會被暖色燈光染成米色
  let t0 = 0;
  return {
    group: G, desks, rooms, rest, stands, patrol, train, boards, blocks, walk, ground, piece: true,
    screen, todo: { x: cardX, y: -.5, z: cardZ, cards: true }, entry: { x: ent.x, z: ent.z, fy: 0 },
    bounds: [Math.min(bx0, sc.x - TW / 2) - 1, Math.min(tz, cardZ - 1.7) - 3, Math.max(bx1, cardX + 3.5) + 1, bz1 + 1], outline, hs: [-.5, topP.y], title: '桌上模型',
    summary: n => `${n.offices} 區座位（${n.seats} 席） ＋ ${n.meets} 張會議桌（${n.caps} 人） ＋ 人資・培訓 ＋ 咖啡角 ＋ 平板大螢幕`,
    courier: { obj: card, spin: t => { cm.rotation.z = Math.sin(t * 7) * .5; }, lift: 2.2 },
    tick: t => { const dt = t - t0; t0 = t; for (const r of rotors) r.obj.rotation.z -= r.sp * Math.min(.1, Math.max(0, dt));
      steam.forEach((b, i) => { const u = (t * .25 + i / 4) % 1; b.position.y = -.5 + 5.6 + u * 3.2; b.material.opacity = .45 * (1 - u); b.scale.setScalar(.6 + u * 1.2); }); }
  };
}
table.portrait = true;   // 直式、橫式畫面的盤子不一樣（轉手機時重建）
table.byTeam = true;     // 依 TEAM 分區：人員組成改變時要重建
