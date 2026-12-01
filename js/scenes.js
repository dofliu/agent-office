// 辦公室場景（2026-12 重新設計）：只有一間辦公室、兩間會議室（大 10 人、小 6 人）和一面大螢幕。
// 兩個風格：greenhouse 綠意溫室、island 積木小島。全部用程式畫（不再讀 indoor-scenes 的模型）。
// 每個場景函式回傳 group 與位置資訊，人物、螢幕畫面、互動由 office.js 處理：
//   desks  座位 [{x, z, rot}]（three 座標；rot = 人面向 -z 時為 0），office.js 在每個座位前面放一台螢幕
//   rooms  [{ id, kind:'office'|'meet', label, cap, seats, door:{x,z}, area:[x0,z0,x1,z1] }]
//   screen 大螢幕畫面的位置 {x, y, z, rot, w, h}；stands 站在螢幕前報告的位置
//   rest   休息去處 [{x, z, rot, sit, use}]；patrol 巡一圈的路線點；blocks 走不過去的長方形；walk(x, z) 可走範圍
//   walls  鏡頭轉到哪邊就壓低的牆 [{obj, nx, nz}]；bounds 全景要放進畫面的範圍（outline 有的話用外框點）；groupSize 一組桌的座位數（同 TEAM 盡量坐同一組）；tick(t) 每張畫面呼叫
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function kit(G) {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .82, ...o });
  const glass = (c = '#cfe6f2', o = .22) => new THREE.MeshStandardMaterial({ color: c, roughness: .1, metalness: .1, transparent: true, opacity: o, depthWrite: false });
  const mk = (geo, mat, x = 0, y = 0, z = 0, p = G) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !mat.transparent; p.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, p) => mk(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, p);   // y = 底部高度
  const rbox = (w, h, d, r, mat, x, y, z, p) => mk(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y + h / 2, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 24, p) => mk(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z, p);
  const sub = (x, z, rot = 0, p = G) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; p.add(g); return g; };
  const label = (text, x, z, w, color) => {
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 128; const c = cv.getContext('2d');
    c.fillStyle = color; c.font = '800 70px "Noto Sans TC","PingFang TC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 384, 66);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const s = mk(new THREE.PlaneGeometry(w, w / 6), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }), x, .03, z); s.rotation.x = -Math.PI / 2; return s;
  };
  const plant = (x, z, s = 1, pot = '#d9d2c5', leaf = '#4f8a4a') => {
    cyl(.22 * s, .17 * s, .38 * s, M(pot), x, 0, z, 16);
    for (const [dx, dy, dz, r] of [[0, .75, 0, .32], [.16, .6, .1, .24], [-.15, .62, -.08, .25], [0, .95, -.05, .22]]) mk(new THREE.IcosahedronGeometry(r * s, 0), M(leaf), x + dx * s, dy * s, z + dz * s);
  };
  const chair = (c, x, z, rot = 0, kind = 'office') => {
    const g = sub(x, z, rot);
    if (kind === 'mush') { cyl(.24, .26, .12, M(c), 0, .34, 0, 20, g); cyl(.12, .14, .34, M('#fff5e6'), 0, 0, 0, 14, g); return g; }
    box(.46, .07, .46, M(c), 0, .4, 0, g); box(.46, .44, .07, M(c), 0, .47, .2, g);
    if (kind === 'office') { cyl(.04, .04, .36, M('#4a4f57'), 0, .04, 0, 8, g); cyl(.24, .24, .04, M('#4a4f57'), 0, 0, 0, 5, g); }
    else for (const [a, b] of [[-.19, -.19], [.19, -.19], [-.19, .19], [.19, .19]]) box(.04, .4, .04, M(c), a, 0, b, g);
    return g;
  };
  // 桌組：沿 x 排 cols 張桌，面對面兩排；回傳座位與擋路範圍
  const deskGroup = (cx, cz, cols, o) => {
    const seats = [], w = 1.4;
    for (let i = 0; i < cols; i++) for (const side of [-1, 1]) {
      const x = cx + (i - (cols - 1) / 2) * w;
      box(w - .06, .06, .8, M(o.top), x, .7, cz + side * .4);
      for (const sx of [-1, 1]) box(.05, .7, .05, M(o.leg), x + sx * (w / 2 - .1), 0, cz + side * .7);
      chair(o.chair, x, cz + side * 1.02, side > 0 ? 0 : Math.PI, o.chairKind);
      seats.push({ x, z: cz + side * .98, rot: side > 0 ? 0 : Math.PI });
    }
    return { seats, block: [cx - cols * w / 2 - .05, cz - .85, cx + cols * w / 2 + .05, cz + .85] };
  };
  // 會議桌：圓桌＋椅子；回傳座位
  const roundTable = (cx, cz, n, o) => {
    const r = o.r || .9, seats = []; cyl(r, r, .06, M(o.top), cx, .7, cz, 40); cyl(.08, .14, .7, M(o.leg || '#3b3f45'), cx, 0, cz, 12);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / n, x = cx + Math.sin(a) * (r + .45), z = cz + Math.cos(a) * (r + .45);
      chair(o.chair, x, z, a, o.chairKind || 'plain'); seats.push({ x, z, rot: a }); }
    return seats;
  };
  // 大螢幕的外框（畫面本身由 office.js 放）
  const screenFrame = (x, y, z, w, h, frameC, rot = 0) => { const g = sub(x, z, rot); box(w + .18, h + .18, .12, M(frameC, { roughness: .4 }), 0, y - h / 2 - .09, -.07, g); return g; };
  return { M, glass, mk, box, rbox, cyl, sub, label, plant, chair, deskGroup, roundTable, screenFrame };
}
// 圓環牆擋路：沿著圓周放小方塊，門口那一段（以 +z 為 0、gap 為半寬）留空
const ringBlocks = (cx, cz, r, gap) => { const out = []; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gap) continue;
  const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; out.push([x - .2, z - .2, x + .2, z + .2]); } return out; };
const zh = (n, unit = '人') => `${n} ${unit}`;

// =====================================================================
// 綠意溫室：白色鋼構溫室、赤陶地磚、花圃；兩座圓形涼亭會議室；中央廣場立大螢幕、前面半圓木階梯；南側桌組散在花圃之間
// =====================================================================
function greenhouse({ count, P }) {
  const G = new THREE.Group(), k = kit(G), { M, glass, mk, box, cyl, label, plant, deskGroup, roundTable } = k, ticks = [], walls = [], blocks = [];
  // 桌組：每組 3 欄 6 席，一排最多 3 組；人多就往南多一排
  const groups = Math.max(3, Math.ceil((count + 2) / 6)), rows = Math.ceil(groups / 3);
  const W = 22, D = 17 + (rows - 1) * 3.4, z0 = -8.5, z1 = z0 + D;
  for (let i = 0; i < 11; i++) for (let j = 0; j < Math.round(D / 2.12); j++) box(1.98, .3, 2.08, M((i + j) % 2 ? P.tileA : P.tileB), -W / 2 + 1 + i * 2, -.3, z0 + 1.06 + j * 2.12);
  // 溫室鋼構與北側玻璃（北牆會在鏡頭轉到北邊時壓低）
  const steel = M(P.steel, { roughness: .4 });
  for (let i = 0; i <= 5; i++) { box(.14, 3.2, .14, steel, -W / 2 + .2 + i * (W - .4) / 5, 0, z0 + .2); if (i % 5) box(.14, 1.2, .14, steel, -W / 2 + .2 + i * (W - .4) / 5, 0, z1 - .2); }
  for (let i = 0; i <= 4; i++) for (const x of [-W / 2 + .2, W / 2 - .2]) box(.14, 3.2, .14, steel, x, 0, z0 + .2 + i * (D - .4) / 4);
  const north = new THREE.Group(); G.add(north);
  box(W, .12, .14, steel, 0, 3.1, z0 + .2, north);
  for (let i = 0; i < 5; i++) box((W - .4) / 5 - .2, 2.9, .03, glass(P.glass, .28), -W / 2 + .2 + (i + .5) * (W - .4) / 5, .15, z0 + .2, north);
  walls.push({ obj: north, nx: 0, nz: -1 });
  for (const x of [-W / 2 + .2, W / 2 - .2]) { const side = new THREE.Group(); G.add(side); box(.14, .12, D, steel, x, 3.1, 0 + (z0 + z1) / 2, side); box(.03, 2.9, D - .4, glass(P.glass, .18), x, .15, (z0 + z1) / 2, side); walls.push({ obj: side, nx: Math.sign(x), nz: 0 }); }
  // 中央廣場：大螢幕（木框立架）＋半圓木階梯
  const SY = 2.05, SZ = -2.3, sw = 4.6, sh = 2.6;
  k.screenFrame(0, SY + sh / 2, SZ, sw, sh, P.wood); for (const sx of [-2.5, 2.5]) box(.18, 3.5, .18, M(P.wood), sx, 0, SZ - .12);
  blocks.push([-2.7, SZ - .4, 2.7, SZ + .2]);
  const rest = [];
  for (let s = 0; s < 2; s++) { const r = 2.6 + s * .8;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .24, 48, 1, false, -1.05, 2.1), M(P.wood)); ring.position.set(0, .12 + s * .24, SZ + .3); ring.castShadow = ring.receiveShadow = true; G.add(ring);
    for (const a of s ? [-.75, -.25, .25, .75] : [-.6, 0, .6]) rest.push({ x: Math.sin(a) * (r - .3), z: SZ + .3 + Math.cos(a) * (r - .3), rot: a, sit: true, y: .24 + s * .24 - .45, use: '坐在階梯上看螢幕' }); }
  // 花圃
  const bed = (x, z, w, d) => { box(w, .4, d, M(P.bedWood), x, 0, z); box(w - .1, .05, d - .1, M(P.soil), x, .38, z);
    for (let i = 0; i < Math.round(w * d * 1.5); i++) mk(new THREE.IcosahedronGeometry(.18 + ((i * 37) % 10) / 80, 0), M(P.flowers[i % P.flowers.length]), x + (((i * 53) % 100) / 100 - .5) * (w - .4), .55, z + (((i * 71) % 100) / 100 - .5) * (d - .4));
    blocks.push([x - w / 2 - .1, z - d / 2 - .1, x + w / 2 + .1, z + d / 2 + .1]); };
  bed(-6.4, 1.0, 5.6, .8); bed(6.4, 1.0, 5.6, .8); bed(-9.8, -4.4, .8, 4.6); bed(9.8, -4.4, .8, 4.6);
  for (const [x, z, a] of [[-6.4, 1.75, 0], [6.4, 1.75, 0], [-6.4, .25, Math.PI], [6.4, .25, Math.PI]]) rest.push({ x, z, rot: a, sit: false, use: '看花' });
  // 長椅（廣場兩側）
  for (const sx of [-1, 1]) { const bx = sx * 4.2, bz = -.6; box(1.6, .08, .45, M(P.wood), bx, .42, bz); for (const dx of [-.65, .65]) box(.08, .42, .4, M(P.steel), bx + dx, 0, bz);
    rest.push({ x: bx - .4, z: bz + .02, rot: 0, sit: true, y: -.03, use: '坐在長椅上' }, { x: bx + .4, z: bz + .02, rot: 0, sit: true, y: -.03, use: '坐在長椅上' }); blocks.push([bx - .85, bz - .3, bx + .85, bz + .3]); }
  // 辦公：桌組
  const desks = []; let left = groups;
  for (let r = 0; r < rows; r++) { const n = Math.min(3, left); left -= n;
    for (let i = 0; i < n; i++) { const g = deskGroup((i - (n - 1) / 2) * 6.6, 4.8 + r * 3.4, 3, { top: P.desk, chair: P.chairs[(r * 3 + i) % P.chairs.length], leg: P.steel, chairKind: 'office' }); desks.push(...g.seats); blocks.push(g.block); } }
  label('辦公室', 0, z1 - .7, 4, P.label);
  // 圓形涼亭會議室（門朝南）
  const gazebo = (id, cx, cz, r, n, name) => { cyl(r, r + .1, .16, M(P.deck), cx, 0, cz, 40);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .3 && Math.cos(a) > 0) continue; cyl(.06, .06, 2.4, M(P.steel), cx + Math.sin(a) * r, .16, cz + Math.cos(a) * r, 8); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .07, 8, 48), M(P.steel)); ring.rotation.x = Math.PI / 2; ring.position.set(cx, 2.56, cz); G.add(ring);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; mk(new THREE.IcosahedronGeometry(.2, 0), M(i % 3 ? P.leaf : P.flowers[3]), cx + Math.sin(a) * r, 2.62, cz + Math.cos(a) * r); }
    label(`${name}（${zh(n)}）`, cx, cz + r + .55, 2.8, P.label);
    const seats = roundTable(cx, cz, n, { top: P.wood, chair: P.steel, r: n > 6 ? 1.1 : .78 }); seats.forEach(q => q.y = .16);
    const tr = n > 6 ? 1.1 : .78; blocks.push([cx - tr, cz - tr, cx + tr, cz + tr]);
    return { id, kind: 'meet', label: name, cap: n, seats, door: { x: cx, z: cz + r + .6 }, area: [cx - r, cz - r, cx + r, cz + r], center: { x: cx, z: cz } }; };
  const rooms = [gazebo('meetA', -6.6, -4.4, 3.1, 10, '大會議室'), gazebo('meetB', 6.6, -4.6, 2.5, 6, '小會議室')];
  rooms.unshift({ id: 'office', kind: 'office', label: '辦公室', seats: desks, door: { x: 0, z: 2.9 }, area: [-W / 2, 2.4, W / 2, z1] });
  plant(-10, z1 - 1.1, 1.3, P.pot); plant(10, z1 - 1.1, 1.3, P.pot); plant(-3.3, z1 - .9, 1, P.pot); plant(3.3, z1 - .9, 1, P.pot);
  blocks.push([-10.5, z1 - 1.6, -9.5, z1 - .6], [9.5, z1 - 1.6, 10.5, z1 - .6]);
  const patrol = [[-3.5, 2.6], [3.5, 2.6], [8.6, -1], [3.2, -7.4], [-3.2, -7.4], [-8.6, -1]].map(([x, z]) => ({ x, z }));
  return { group: G, tick: t => { for (const f of ticks) f(t); }, desks, rooms, rest, patrol, walls, blocks, groupSize: 6,
    screen: { x: 0, y: SY + sh / 2, z: SZ + .005, rot: 0, w: sw, h: sh }, stands: [{ x: -1.2, z: SZ + .9, rot: Math.PI }, { x: 1.2, z: SZ + .9, rot: Math.PI }],
    bounds: [-W / 2, z0, W / 2, z1], walk: (x, z) => x > -W / 2 + .35 && x < W / 2 - .35 && z > z0 + .4 && z < z1 - .35 };
}

// =====================================================================
// 積木小島：浮空小島、粉彩小屋辦公室、兩間圓頂小屋會議室、中央一台復古大電視
// =====================================================================
function island({ count, P }) {
  const G = new THREE.Group(), k = kit(G), { M, mk, rbox, cyl, label, chair } = k, ticks = [], walls = [], blocks = [];
  const tables = Math.max(4, Math.ceil((count + 2) / 4)), trows = Math.ceil(tables / 2);
  const RX = 11.5, RZ = 9 + Math.max(0, trows - 2) * 1.7;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(RX, RX - .3, .7, 64), M(P.grass)); top.scale.z = RZ / RX; top.position.y = -.35; top.receiveShadow = true; G.add(top);
  const dirt = new THREE.Mesh(new THREE.ConeGeometry(RX - .3, 7, 9), M(P.dirt)); dirt.scale.z = RZ / RX; dirt.rotation.x = Math.PI; dirt.position.y = -4.2; G.add(dirt);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3, c = new THREE.Group(); G.add(c); const y0 = -2.2 + (i % 3) * .5; c.position.set(Math.cos(a) * (RX + 2.5), y0, Math.sin(a) * (RZ + 2));
    for (const [x, y, s] of [[0, 0, .9], [.8, .1, .7], [-.8, .05, .65]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 12), M(P.cloud)); m.position.set(x, y, 0); c.add(m); }
    ticks.push(t => { c.position.y = y0 + Math.sin(t * .6 + i) * .15; }); }
  for (let i = 0; i < 9; i++) cyl(.38, .38, .06, M(P.path), -1.2 + i * .9, 0, 1.2 + Math.sin(i) * .4, 20);
  // 辦公小屋：西牆、北牆高（鏡頭轉過來會壓低），南牆、東牆矮；東牆中間是門
  const ow = 8.4, od = trows * 3.4 + 1.8, ox = -5.6, oz = .6 + (trows - 2) * 1.7, pink = M(P.wall), cream = M(P.cream);
  rbox(ow, .2, od, .08, M(P.floor), ox, 0, oz);
  const wallG = (x, z, w, d, h, nx, nz) => { const g = new THREE.Group(); G.add(g); rbox(w, h, d, .12, pink, x, 0, z, g); walls.push({ obj: g, nx, nz }); blocks.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); };
  wallG(ox, oz - od / 2, ow, .3, 1.6, 0, -1); wallG(ox - ow / 2, oz, .3, od, 1.6, -1, 0);
  wallG(ox, oz + od / 2, ow, .3, .45, 0, 1); wallG(ox + ow / 2, oz - od / 4 - .5, .3, od / 2 - 1, .45, 1, 0); wallG(ox + ow / 2, oz + od / 4 + .5, .3, od / 2 - 1, .45, 1, 0);
  rbox(1.0, .9, .3, .1, M('#ffffff'), ox - 1.8, .5, oz - od / 2 + .05); rbox(1.0, .9, .3, .1, M('#ffffff'), ox + 1.8, .5, oz - od / 2 + .05);
  const desks = [];
  for (let t = 0; t < tables; t++) { const col = t % 2, row = Math.floor(t / 2), cx = ox + (col ? 1.8 : -1.8), cz = oz - od / 2 + 1.6 + row * 3.4;
    rbox(2.4, .12, 1.2, .06, M(P.tables[t % P.tables.length]), cx, .66, cz); cyl(.12, .16, .66, cream, cx, 0, cz, 14);
    blocks.push([cx - 1.25, cz - .65, cx + 1.25, cz + .65]);
    for (const side of [-1, 1]) for (const sx of [-.6, .6]) { chair(P.stools[(t + (side > 0)) % 2], cx + sx, cz + side * .95, side > 0 ? 0 : Math.PI, 'mush'); desks.push({ x: cx + sx, z: cz + side * .92, rot: side > 0 ? 0 : Math.PI, y: -.04 }); } }
  label('辦公室', ox, oz + od / 2 + .9, 3.4, P.label);
  // 中央：復古大電視
  const tvx = 1.6, tvz = -3.4, sw = 3.7, sh = 2.1, tv = new THREE.Group(); G.add(tv); tv.position.set(tvx, 0, tvz);
  rbox(4.6, 3.1, 1.0, .35, M(P.tv), 0, .7, 0, tv); for (const sx of [-1.6, 1.6]) cyl(.08, .12, .7, M('#7a5a3a'), sx, 0, .1, 10, tv);
  rbox(sw + .2, sh + .2, .1, .04, M(P.tvInk), -.1, 2.25 - sh / 2 - .1, .48, tv);
  for (const sx of [-1, 1]) { const ant = cyl(.03, .03, 1.2, M(P.tvInk), sx * .5, 3.8, 0, 6, tv); ant.rotation.z = sx * -.4; mk(new THREE.SphereGeometry(.09, 10, 8), M(P.accent), sx * .75, 4.9, 0, tv); }
  blocks.push([tvx - 2.4, tvz - .6, tvx + 2.4, tvz + .6]);
  // 兩間圓頂小屋（矮牆、門朝南，屋頂只有兩道拱）
  const hut = (id, cx, cz, r, n, name, color) => { cyl(r, r, .2, M(P.floor), cx, 0, cz, 40);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .7, 40, 1, true, .5, Math.PI * 2 - 1.0), M(color, { side: THREE.DoubleSide })); wall.position.set(cx, .55, cz); wall.castShadow = true; G.add(wall);
    for (const ry of [0, Math.PI / 2]) { const arc = new THREE.Mesh(new THREE.TorusGeometry(r, .09, 8, 40, Math.PI), M(color)); arc.position.set(cx, .9, cz); arc.rotation.y = ry; G.add(arc); }
    label(`${name}（${zh(n)}）`, cx, cz + r + .5, 3, P.label);
    const seats = k.roundTable(cx, cz, n, { top: P.cream, chair: P.stools[0], chairKind: 'mush', r: n > 6 ? 1.1 : .75 }); seats.forEach(q => q.y = .16);
    const tr = n > 6 ? 1.1 : .75; blocks.push([cx - tr, cz - tr, cx + tr, cz + tr], ...ringBlocks(cx, cz, r, .5));
    return { id, kind: 'meet', label: name, cap: n, seats, door: { x: cx, z: cz + r + .6 }, area: [cx - r, cz - r, cx + r, cz + r], center: { x: cx, z: cz } }; };
  const rooms = [hut('meetA', 6.4, 1.2, 3.0, 10, '大會議室', P.hutA), hut('meetB', 5.6, -5.6, 2.2, 6, '小會議室', P.hutB)];
  rooms.unshift({ id: 'office', kind: 'office', label: '辦公室', seats: desks, door: { x: ox + ow / 2 + .7, z: oz }, area: [ox - ow / 2, oz - od / 2, ox + ow / 2, oz + od / 2] });
  // 樹、花、休息去處
  const rest = [];
  const tree = (x, z, s) => { cyl(.14 * s, .2 * s, 1.2 * s, M(P.trunk), x, 0, z, 10); mk(new THREE.SphereGeometry(.9 * s, 14, 12), M(P.leaf), x, 1.6 * s, z); mk(new THREE.SphereGeometry(.6 * s, 12, 10), M(P.leaf2), x + .4 * s, 2.1 * s, z + .2 * s);
    blocks.push([x - .4, z - .4, x + .4, z + .4]); rest.push({ x: x + .2, z: z + .75, rot: Math.PI, sit: true, y: -.36, use: '坐在樹下' }); };
  tree(-9.4, -4.2, 1.1); tree(-2.4, -6.4, .9); tree(10.0, -2.6, .9); tree(-9.2, RZ - 3.6, .8); tree(1.8, RZ - 2.6, .8);
  for (let i = 0; i < 26; i++) { const a = i * 2.39, r = 7 + (i * 0.37) % 3.5; mk(new THREE.SphereGeometry(.09, 8, 6), M(P.flowers[i % P.flowers.length]), Math.cos(a) * r * 1.05, .08, Math.sin(a) * r * (RZ / RX)); }
  rest.push({ x: 0, z: 1.6, rot: 0, sit: false, use: '在小路上散步' }, { x: 3.2, z: 2.0, rot: -.5, sit: false, use: '看風景' }, { x: -1.0, z: -1.4, rot: Math.PI, sit: true, y: -.36, use: '坐在草地上看電視' }, { x: 1.6, z: -1.2, rot: Math.PI, sit: true, y: -.36, use: '坐在草地上看電視' });
  rest.forEach(q => { if (q.use.includes('看電視')) q.rot = 0; });
  const patrol = [[0, 3.2], [3.4, 4.8], [9.4, 1.0], [9.6, -5.2], [3.0, -7.4], [-1.6, -4.4], [0, -.6]].map(([x, z]) => ({ x, z }));
  return { group: G, tick: t => { for (const f of ticks) f(t); }, desks, rooms, rest, patrol, walls, blocks, groupSize: 4,
    screen: { x: tvx - .1, y: 2.25, z: tvz + .535, rot: 0, w: sw, h: sh }, stands: [{ x: tvx - 1.1, z: tvz + 1.3, rot: Math.PI }, { x: tvx + 1.1, z: tvz + 1.3, rot: Math.PI }],
    bounds: [-RX, -RZ, RX, RZ], outline: Array.from({ length: 24 }, (_, i) => [Math.cos(i / 24 * Math.PI * 2) * RX, Math.sin(i / 24 * Math.PI * 2) * RZ]), walk: (x, z) => (x / (RX - .7)) ** 2 + (z / (RZ - .7)) ** 2 < 1 };
}

export const SCENES = { greenhouse, island };
