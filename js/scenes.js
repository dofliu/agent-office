// 辦公室場景。2026-12-13 起是開放式的兩個場景，可以切換：桌上模型（js/table.js）與離岸風場（js/wind.js），共用的家具在 js/kit.js。
// 三層樓辦公室（js/tower.js）、2026-12-05 的 1 號「劇場式」與 7 號「格子公寓」還留著（按鈕不會切到，網址加 ?theme=tower、?theme=cells、?theme=theater 才看得到）。
// 必要元件：辦公室（每人一個座位）、兩間會議室、一面大螢幕。全部用程式畫。
// （2026-12-01 的綠意溫室、積木小島已拿掉，需要時從 Git 找回。）
// 每個場景函式收 { count 代理人數, P 風格的 palette, portrait 直式畫面 }（三層樓、桌上模型、離岸風場另外收 people、teamOrder、night，三層樓還有 brand），
// 回傳 group 與位置資訊；人物、螢幕畫面、互動由 office.js 處理：
//   desks  座位 [{x, z, rot, fy, g, deco}]（three 座標，x 東、z 南；rot = 人面向 -z 時為 0；fy 那層樓的地板高度；
//          g 第幾組桌（同 TEAM 盡量坐同一組）；deco 跟著座位主人變的裝飾：tint [[材質, 和白色混合比例, 沒人時的顏色]]、
//          empty 沒人時才顯示的「空位」牌、lamp 主人工作中才亮的燈、glow 燈下的光暈）
//   rooms  [{ id, kind:'office'|'meet', label, cap, seats, door:{x,z,fy}, area:[x0,z0,x1,z1], ys:[這間房間在哪幾層的地板高度] }]
//          （三層樓另有 who 誰坐這間、kind 'train'／'lobby'／'boss'；座位標 desk: true 的是辦公桌）
//   screen 大螢幕畫面的位置 {x, y, z, rot, w, h}；stands 站在螢幕前報告的位置
//   rest   休息去處 [{x, z, rot, sit, y, fy, use}]；patrol 巡一圈的路線點；walls 鏡頭轉到哪邊就壓低的牆 [{obj, nx, nz}]
//   可走範圍：單層用 walk(x, z) 與 blocks（走不過去的長方形）；多層用 levels [{y, walk, blocks}]
//   heightAt(x, z) 地面高度（劇場的階梯、舞台）；elevator 電梯 {car, x, z, door:{x,z}, stops, slots}（格子公寓）
//   bounds／outline 全景範圍、hs 全景要放進畫面的高度範圍（沒有就用風格的 view.hs）、tall 高樓（鏡頭的轉軸不移到地面）；tick(t) 每張畫面呼叫
//   （2026-12-13 起，都可以不給）title 場景名稱、summary(n) 資訊列的說明（n = { offices, seats, meets, caps }）、
//   piece 人物底下加棋子底座、courier { obj, spin(t), lift } 交辦時飛過去的東西（沒有就是人拿文件夾走過去）、
//   todo 的 cards: true（老師待辦畫成桌上的指令卡，不是文件夾）、screen 的 tilt（大螢幕往後仰）；
//   有好幾座島（離岸風場）時：islandAt(x, z) 在哪一座、docks 每座的碼頭、boatPath(a, b) 航道、makeBoat() 交通船（船頭朝 +z）、seaY、boatDeck、boatSpeed
import * as THREE from 'three';
import { tower } from './tower.js';
import { table } from './table.js';
import { wind } from './wind.js';

const D2R = Math.PI / 180;
function kit(G) {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .82, ...o });
  const glass = (c = '#cfe6f2', o = .22) => new THREE.MeshStandardMaterial({ color: c, roughness: .1, metalness: .1, transparent: true, opacity: o, depthWrite: false });
  const mk = (geo, mat, x = 0, y = 0, z = 0, p = G) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !mat.transparent; p.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, p) => mk(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, p);   // y = 底部高度
  const cyl = (rt, rb, h, mat, x, y, z, seg = 24, p) => mk(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z, p);
  const sub = (x, z, rot = 0, p = G) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; p.add(g); return g; };
  const canvasTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  // 地板上的字（從上往下看）
  const label = (text, x, z, w, color, y = .03) => {
    const tx = canvasTex(768, 128, c => { c.fillStyle = color; c.font = `800 70px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 384, 66); });
    const s = mk(new THREE.PlaneGeometry(w, w / 6), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }), x, y, z); s.rotation.x = -Math.PI / 2; return s;
  };
  // 立著的牌子（面向 +z；h = 牌子高度）；同樣的字和顏色共用一張貼圖
  const signTex = new Map();
  const sign = (text, x, y, z, h, bg, fg, rot = 0, p = G) => {
    const key = [text, bg, fg].join('|');
    if (!signTex.has(key)) { const c0 = document.createElement('canvas').getContext('2d'); c0.font = `800 60px ${FONT}`; const w = Math.ceil(c0.measureText(text).width) + 56;
      signTex.set(key, { w, tex: canvasTex(w, 96, c => { if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, w, 96, 22); c.fill(); }
        c.fillStyle = fg; c.font = `800 60px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, 51); }) }); }
    const { w, tex } = signTex.get(key);
    const m = mk(new THREE.PlaneGeometry(h * w / 96, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), x, y, z, p); m.rotation.y = rot; m.castShadow = false; return m;
  };
  // 有格線的地板（y = 表面高度）
  const tiles = (x0, z0, x1, z1, y, c, line, size = 1.2) => {
    const t = canvasTex(128, 128, x => { x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.strokeStyle = line; x.lineWidth = 4; x.strokeRect(0, 0, 128, 128); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((x1 - x0) / size, (z1 - z0) / size);
    const m = mk(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: .9 }), (x0 + x1) / 2, y, (z0 + z1) / 2); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m;
  };
  const plant = (x, z, s = 1, pot = '#d9d2c5', leaf = '#4f8a4a', y = 0) => {
    cyl(.22 * s, .17 * s, .38 * s, M(pot), x, y, z, 16);
    for (const [dx, dy, dz, r] of [[0, .75, 0, .32], [.16, .6, .1, .24], [-.15, .62, -.08, .25], [0, .95, -.05, .22]]) mk(new THREE.IcosahedronGeometry(r * s, 0), M(leaf), x + dx * s, y + dy * s, z + dz * s);
  };
  // 椅子（人面向 -z，椅背在 +z）；c 可以是顏色或材質（要跟著 TEAM 換色時傳材質）
  const chair = (c, x, z, rot = 0, p = G) => {
    const g = sub(x, z, rot, p), m = c && c.isMaterial ? c : M(c);
    box(.46, .07, .46, m, 0, .4, 0, g); box(.46, .44, .07, m, 0, .47, .2, g);
    cyl(.04, .04, .36, M('#4a4f57'), 0, .04, 0, 8, g); cyl(.24, .24, .04, M('#4a4f57'), 0, 0, 0, 5, g);
    return g;
  };
  // 會議桌（橢圓）＋椅子，人面向桌子中心；回傳座位
  const ovalTable = (cx, cz, w, d, n, o) => {
    const top = cyl(.5, .5, .06, M(o.top), cx, (o.y || 0) + .7, cz, 40); top.scale.set(w, 1, d); cyl(.08, .14, .7, M(o.leg || '#3b3f45'), cx, o.y || 0, cz, 12);
    const seats = [], rx = w / 2 + .5, rz = d / 2 + .5;
    for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2, x = cx + Math.sin(a) * rx, z = cz + Math.cos(a) * rz, rot = Math.atan2(x - cx, z - cz);
      chair(o.chair, x, z, rot).position.y = o.y || 0; seats.push({ x, z, rot, fy: o.y || 0 }); }
    return seats;
  };
  // 長會議桌：兩側各 n/2 個座位
  const longTable = (cx, cz, len, n, o) => {
    const y = o.y || 0; box(len, .05, 1.0, M(o.top), cx, y + .7, cz); for (const sx of [-1, 1]) box(.08, .7, .8, M(o.leg || '#3b3f45'), cx + sx * (len / 2 - .3), y, cz);
    const seats = [], k = n / 2;
    for (let i = 0; i < k; i++) { const x = cx - len / 2 + (i + .5) * len / k;
      for (const side of [-1, 1]) { const z = cz + side * .92, rot = side < 0 ? Math.PI : 0; chair(o.chair, x, z, rot).position.y = y; seats.push({ x, z, rot, fy: y }); } }
    return seats;
  };
  // 沙發（人面向 -z）；回傳座位與擋路範圍的半寬
  const sofa = (x, z, rot, n, c, y = 0) => {
    const g = sub(x, z, rot); g.position.y = y; const w = n * .7 + .3, m = M(c);
    box(w, .4, .7, m, 0, 0, 0, g); box(w, .5, .18, m, 0, .4, .27, g); for (const sx of [-1, 1]) box(.16, .25, .7, m, sx * (w / 2 - .08), .4, 0, g);
    const out = []; for (let i = 0; i < n; i++) { const ox = -((n - 1) * .7) / 2 + i * .7; out.push({ x: x + ox * Math.cos(rot), z: z - ox * Math.sin(rot), rot }); }
    return { seats: out, half: [Math.abs(Math.cos(rot)) * w / 2 + Math.abs(Math.sin(rot)) * .35, Math.abs(Math.sin(rot)) * w / 2 + Math.abs(Math.cos(rot)) * .35] };
  };
  // 大螢幕的外框（畫面本身由 office.js 放；y = 畫面中心高度）
  const screenFrame = (x, y, z, w, h, frameC, rot = 0) => { const g = sub(x, z, rot); box(w + .24, h + .24, .12, M(frameC, { roughness: .4 }), 0, y - h / 2 - .12, -.07, g); return g; };
  return { M, glass, mk, box, cyl, sub, label, sign, tiles, plant, chair, ovalTable, longTable, sofa, screenFrame };
}
const zh = (n, unit = '人') => `${n} ${unit}`;
// 轉了 rot 的長方形（寬 w、深 d）外接的軸向長方形，加 m 的邊
const aabb = (x, z, rot, w, d, m = 0) => { const hw = Math.abs(Math.cos(rot)) * w / 2 + Math.abs(Math.sin(rot)) * d / 2 + m, hd = Math.abs(Math.sin(rot)) * w / 2 + Math.abs(Math.cos(rot)) * d / 2 + m; return [x - hw, z - hd, x + hw, z + hd]; };

// =====================================================================
// 1 劇場式：所有座位排成三排弧形、面向北牆的大螢幕（後排墊高）；兩間玻璃會議室在螢幕兩側。
// 座位每排沿弧線約 1.35 m 一席，坐不下就多一排（地板往南長）。同 TEAM 盡量坐同一排，椅子是 TEAM 的顏色。
// =====================================================================
function theater({ count, P }) {
  const G = new THREE.Group(), k = kit(G), { M, glass, box, cyl, label, plant, chair } = k, walls = [], blocks = [], desks = [], rest = [];
  const C = -6.8, W = 9.2, z0 = -6.8, SPAN = 40;   // 弧形座位的圓心在大螢幕下方
  const rows = []; for (let i = 0, cap = 0; rows.length < 3 || cap < count + 1; i++) { const r = 5.3 + i * 1.8, n = Math.floor(2 * SPAN * D2R * (r + .3) / 1.35) + 1; rows.push({ r, h: i * .2, n }); cap += n; }
  const z1 = Math.max(5.6, C + rows[rows.length - 1].r + 2.4);
  box(2 * W + .3, .2, z1 - z0 + .3, M(P.slab), 0, -.2, (z0 + z1) / 2); k.tiles(-W, z0, W, z1, .002, P.floor, P.line);
  const wallG = (w, h, d, x, z, nx, nz) => { const g = new THREE.Group(); G.add(g); box(w, h, d, M(P.wall), x, 0, z, g); walls.push({ obj: g, nx, nz }); return g; };
  wallG(2 * W + .28, 4.6, .14, 0, z0 - .07, 0, -1); wallG(.14, 1.3, z1 - z0, -W - .07, (z0 + z1) / 2, -1, 0); wallG(.14, 1.3, z1 - z0, W + .07, (z0 + z1) / 2, 1, 0); wallG(2 * W + .28, .3, .14, 0, z1 + .07, 0, 1);
  // 舞台＋大螢幕（北牆上）
  box(8.4, .16, 1.7, M(P.floor2), 0, 0, -5.9); box(8.4, .03, .05, M(P.trim), 0, .14, -5.06);
  const sw = 6.0, sh = 3.375, SY = .95 + sh / 2; k.screenFrame(0, SY, -6.6, sw, sh, P.frame);
  // 三排（或更多）弧形座位，後排墊高
  rows.forEach((row, i) => {
    if (row.h) { const s = new THREE.Shape(), a0 = (-90 - SPAN - 6) * D2R, a1 = (-90 + SPAN + 6) * D2R; s.absarc(0, 0, row.r + .85, a0, a1, false); s.absarc(0, 0, row.r - .95, a1, a0, true);
      const m = k.mk(new THREE.ExtrudeGeometry(s, { depth: row.h, bevelEnabled: false, curveSegments: 40 }), M(P.floor2), 0, 0, C); m.rotation.x = -Math.PI / 2; }
    for (let j = 0; j < row.n; j++) {
      const a = (-90 + SPAN * (2 * j / (row.n - 1) - 1)) * D2R, R = row.r + .3, x = R * Math.cos(a), z = C - R * Math.sin(a), rot = Math.atan2(x, z - C);
      const g = k.sub(x, z, rot); g.position.y = row.h;
      box(1.15, .05, .62, M(P.desk), 0, .7, -.62, g); for (const sx of [-.52, .52]) box(.05, .7, .52, M(P.leg), sx, 0, -.62, g);
      const cm = M(P.chair); chair(cm, 0, .02, 0, g);
      desks.push({ x, z, rot, g: i, deco: { tint: [[cm, .08, P.chair]] } });
      blocks.push(aabb(x - Math.sin(rot) * .62, z - Math.cos(rot) * .62, rot, 1.15, .62, .04));
    }
  });
  // 兩間玻璃會議室（螢幕兩側，門朝南）
  const glassRoom = (id, x0, x1, za, zb, n, name, table) => {
    const mid = (x0 + x1) / 2, gm = glass(P.glass, .26), H = 2.3, tr = M(P.trim);
    box(x1 - x0 - .1, .02, zb - za - .1, M(P.rug), mid, 0, (za + zb) / 2);
    box(x1 - x0, H, .06, gm, mid, 0, za + .03); box(.06, H, zb - za, gm, x0, 0, (za + zb) / 2); box(.06, H, zb - za, gm, x1, 0, (za + zb) / 2);
    box(mid - .6 - x0, 1.0, .06, gm, (x0 + mid - .6) / 2, 0, zb); box(x1 - mid - .6, 1.0, .06, gm, (x1 + mid + .6) / 2, 0, zb);
    for (const [x, z, h] of [[x0, za, H], [x1, za, H], [x0, zb, H], [x1, zb, H], [mid - .6, zb, 1.0], [mid + .6, zb, 1.0]]) box(.09, h, .09, tr, x, 0, z);
    box(x1 - x0, .07, .09, tr, mid, H, za + .03); box(.09, .07, zb - za, tr, x0, H, (za + zb) / 2); box(.09, .07, zb - za, tr, x1, H, (za + zb) / 2);
    blocks.push([x0 - .1, za - .1, x1 + .1, za + .12], [x0 - .1, za, x0 + .12, zb], [x1 - .12, za, x1 + .1, zb], [x0, zb - .1, mid - .55, zb + .1], [mid + .55, zb - .1, x1, zb + .1]);
    const [cx, cz, w, d] = table, seats = k.ovalTable(cx, cz, w, d, n, { top: P.desk, chair: P.chair });
    blocks.push([cx - w / 2 - .08, cz - d / 2 - .08, cx + w / 2 + .08, cz + d / 2 + .08]);
    label(`${name}（${zh(n)}）`, mid, zb + .55, 2.8, P.label);
    return { id, kind: 'meet', label: name, cap: n, seats, door: { x: mid, z: zb + .6 }, area: [x0, za, x1, zb] };
  };
  const rooms = [glassRoom('meetA', -W, -4.7, z0, -3.0, 10, '大會議室', [-6.95, -4.9, 2.6, 1.0]), glassRoom('meetB', 4.7, W, z0, -3.0, 6, '小會議室', [6.95, -4.9, 1.4, 1.4])];
  rooms.unshift({ id: 'office', kind: 'office', label: '辦公室', seats: desks, door: { x: 0, z: z1 - .8 }, area: [-W, z0, W, z1] });
  // 休息：西南角沙發、東牆咖啡吧、南側窗邊
  const so = k.sofa(-6.3, z1 - .75, 0, 3, P.sofa); so.seats.forEach(q => rest.push({ ...q, sit: true, y: -.07, use: '坐沙發聊天' })); blocks.push([-6.3 - so.half[0], z1 - .75 - so.half[1], -6.3 + so.half[0], z1 - .75 + so.half[1]]);
  box(.6, .95, 2.2, M(P.desk), W - .35, 0, z1 - 2.1); box(.36, .42, .34, M(P.frame), W - .4, .95, z1 - 2.6); cyl(.05, .04, .1, M('#ffffff'), W - .4, .95, z1 - 1.7, 10);
  blocks.push([W - .7, z1 - 3.25, W, z1 - .95]);
  rest.push({ x: W - 1.1, z: z1 - 2.6, rot: -Math.PI / 2, sit: false, use: '在咖啡吧倒咖啡' }, { x: W - 1.1, z: z1 - 1.6, rot: -Math.PI / 2, sit: false, use: '在咖啡吧倒咖啡' },
    { x: -2.6, z: z1 - .55, rot: Math.PI, sit: false, use: '在窗邊看風景' }, { x: 2.6, z: z1 - .55, rot: Math.PI, sit: false, use: '在窗邊看風景' });
  for (const [x, z] of [[-W + .6, -2.4], [W - .6, -2.4], [-W + .55, z1 - .55]]) { plant(x, z, 1, P.pot, P.plant); blocks.push([x - .35, z - .35, x + .35, z + .35]); }
  label('辦公室', 0, z1 - .55, 3, P.label);
  const heightAt = (x, z) => {
    if (Math.abs(x) < 4.2 && z > -6.75 && z < -5.05) return .16;
    const a = Math.atan2(C - z, x) / D2R; if (a > -90 + SPAN + 6 || a < -90 - SPAN - 6) return 0;
    const rho = Math.hypot(x, z - C); for (let i = rows.length - 1; i > 0; i--) if (rho >= rows[i].r - .95 && rho <= rows[i].r + .85) return rows[i].h;
    return 0;
  };
  const patrol = [[-8.3, z1 - 1.6], [-8.3, -1.9], [-4.0, -3.7], [0, -4.4], [4.0, -3.7], [8.3, -1.9], [7.6, z1 - 1.2], [0, z1 - 1.2]].map(([x, z]) => ({ x, z }));
  return { group: G, tick: () => {}, desks, rooms, rest, patrol, walls, blocks, groupSize: 8, heightAt,
    screen: { x: 0, y: SY, z: -6.595, rot: 0, w: sw, h: sh }, stands: [{ x: -1.3, z: -5.45, rot: Math.PI }, { x: 1.3, z: -5.45, rot: Math.PI }],
    bounds: [-W - .2, z0 - .2, W + .2, z1 + .2], walk: (x, z) => x > -W + .35 && x < W - .35 && z > z0 + .45 && z < z1 - .35 };
}

// =====================================================================
// 7 格子公寓：像公寓剖面，每個代理人一格（格子燈亮＝工作中，背板是 TEAM 的顏色，空格寫「空位」）；
// 每層前面有走廊陽台，東側一部玻璃電梯通到每一層、頂樓的會議樓層與屋頂；屋頂立大螢幕。
// 橫式畫面蓋得寬（兩層，每層 6～10 格）；直式畫面每層 4 格、樓蓋高一點。
// =====================================================================
function cells({ count, P, portrait }) {
  const G = new THREE.Group(), k = kit(G), { M, glass, box, sign, plant, chair } = k, walls = [], desks = [], rest = [], levels = [];
  const COLS = portrait ? 4 : Math.min(10, Math.max(6, Math.ceil(count / 2))), ROWS = Math.max(portrait ? 3 : 2, Math.ceil(count / COLS));
  const CW = 2.6, CH = 2.35, CD = 2.8, BW = 1.2, MH = 2.7, X0 = -CW * COLS / 2, X1 = -X0, ZK = -CD / 2, ZB = CD / 2, ZF = ZB + BW, BZ = (ZB + ZF) / 2;
  const TOP = ROWS * CH, RY = TOP + MH;
  const level = y => { const L = { y, blocks: [], walk: (x, z) => x > X0 + .22 && x < X1 - .12 && z > ZK + .3 && z < ZF - .3 }; levels.push(L); return L; };
  // 草地、門前步道、一樓地板
  box(X1 - X0 + 10, .4, ZF - ZK + 8, M(P.ground), 1, -.4, (ZK + ZF) / 2 + 1.6); k.tiles(X0, ZK, X1 + .15, ZF, .004, P.floor, P.line);
  box(X1 - X0 + 2, .03, 1.4, M(P.path), 0, 0, ZF + 1.1);
  // 牆（背牆、兩側；鏡頭轉過去時壓低）
  const wallG = (w, h, d, x, z, nx, nz) => { const g = new THREE.Group(); G.add(g); box(w, h, d, M(P.wall), x, 0, z, g); walls.push({ obj: g, nx, nz }); return g; };
  wallG(X1 - X0 + .28, RY, .14, 0, ZK - .07, 0, -1); wallG(.14, RY, ZB - ZK, X0 - .07, 0, -1, 0); wallG(.14, RY, ZB - ZK, X1 + .07, 0, 1, 0);
  // 樓板（二樓以上、會議樓層、屋頂）＋陽台欄杆
  const slab = y => { box(X1 - X0 + .3, .16, ZF - ZK + .12, M(P.slab), .02, y - .16, (ZK + ZF) / 2 + .03); k.tiles(X0, ZK, X1 + .15, ZF, y + .004, P.floor, P.line);
    box(X1 - X0 + .3, .05, .06, M(P.trim), .02, y - .16, ZF + .09);
    const gm = glass(P.glass, .28); box(X1 - X0, .9, .03, gm, 0, y, ZF - .03); box(X1 - X0, .05, .07, M(P.trim), 0, y + .9, ZF - .03);
    box(.03, .9, BW, gm, X0 + .02, y, BZ); for (let c = 0; c <= COLS; c++) box(.05, .9, .05, M(P.trim), X0 + c * CW, y, ZF - .03); };
  const ys = []; for (let r = 0; r < ROWS; r++) ys.push(r * CH);
  for (const y of [...ys.slice(1), TOP, RY]) slab(y);
  // 每人一格：背板（TEAM 色）、桌子、椅子、天花板燈；沒人時背板寫「空位」。座位從頂樓排下來，同一層是一組
  const L = ys.map(y => level(y));
  for (let i = 0; i < COLS * ROWS; i++) {
    const row = ROWS - 1 - Math.floor(i / COLS), col = i % COLS, cx = X0 + (col + .5) * CW, y = row * CH;
    if (col) box(.1, CH - .16, ZB - ZK, M(P.wall), X0 + col * CW, y, 0);
    const pm = M(P.panel); box(CW - .34, CH - .62, .04, pm, cx, y + .26, ZK + .05);
    const empty = sign('空位', cx, y + 1.2, ZK + .08, .34, P.emptyBg, P.emptyInk);
    const lm = M(P.lamp, { emissive: '#000000' }); box(1.0, .05, .26, lm, cx, y + CH - .21, -.25);
    const glow = k.mk(new THREE.CircleGeometry(.95, 28), new THREE.MeshBasicMaterial({ color: P.lampOn, transparent: true, opacity: .28, depthWrite: false }), cx, y + .012, -.35); glow.rotation.x = -Math.PI / 2; glow.visible = false;
    box(1.2, .05, .62, M(P.desk), cx, y + .7, -.57); for (const sx of [-.55, .55]) box(.05, .7, .52, M(P.leg), cx + sx, y, -.57);
    const cm = M(P.chair); chair(cm, cx, .08, 0).position.y = y;
    desks.push({ x: cx, z: .05, rot: 0, fy: y, g: ROWS - 1 - row, deco: { tint: [[pm, .62, P.panel], [cm, .08, P.chair]], empty, lamp: lm, glow } });
    L[row].blocks.push([cx - .66, -.92, cx + .66, -.22]);
  }
  for (const lv of L) for (let c = 1; c < COLS; c++) lv.blocks.push([X0 + c * CW - .12, ZK, X0 + c * CW + .12, ZB + .03]);
  // 會議樓層：大會議室（西）、交誼角（中間，有空間才有）、小會議室（東），玻璃隔間，前面一樣是陽台
  const mt = level(TOP), bigC = portrait ? 2 : 3, xa = X0 + bigC * CW, xb = X1 - 2 * CW, gm = glass(P.glass, .26);
  for (const x of xa < xb ? [xa, xb] : [xa]) { box(.06, MH - .16, ZB - ZK, gm, x, TOP, 0); box(.09, MH - .16, .09, M(P.trim), x, TOP, ZB); mt.blocks.push([x - .1, ZK, x + .1, ZB + .03]); }
  const meetRoom = (id, x0, x1, n, name, len) => {
    const cx = (x0 + x1) / 2; box(x1 - x0 - .3, .02, ZB - ZK - .3, M(P.rug), cx, TOP, 0);
    const seats = k.longTable(cx, 0, len, n, { top: P.desk, chair: P.chair, y: TOP }); mt.blocks.push([cx - len / 2 - .06, -.56, cx + len / 2 + .06, .56]);
    sign(`${name}（${zh(n)}）`, cx, TOP + 1.95, ZK + .09, .36, P.sign, P.signInk);
    return { id, kind: 'meet', label: name, cap: n, seats, door: { x: cx, z: BZ, fy: TOP }, area: [x0, ZK, x1, ZB], ys: [TOP] };
  };
  const rooms = [meetRoom('meetA', X0, xa, 10, '大會議室', Math.min(5.6, bigC * CW - 1.5)), meetRoom('meetB', xb, X1, 6, '小會議室', 2.6)];
  if (xa < xb) { const lc = (xa + xb) / 2, n = Math.max(2, Math.round((xb - xa) / CW) + 1), so = k.sofa(lc, -.85, Math.PI, n, P.sofa, TOP);
    so.seats.forEach(q => rest.push({ ...q, fy: TOP, sit: true, y: -.07, use: '在交誼角坐沙發' })); mt.blocks.push([lc - so.half[0], -.85 - so.half[1], lc + so.half[0], -.85 + so.half[1]]);
    box(1.0, .4, .5, M(P.desk), lc, TOP, .25); mt.blocks.push([lc - .55, 0, lc + .55, .52]);
    plant(xb - .45, ZK + .45, .8, P.pot, P.plant, TOP); mt.blocks.push([xb - .8, ZK, xb - .1, ZK + .8]);
    sign('交誼角', lc, TOP + 1.95, ZK + .09, .36, P.sign, P.signInk); }
  rooms.unshift({ id: 'office', kind: 'office', label: '辦公室', seats: desks, door: { x: X0 + .6, z: BZ, fy: 0 }, area: [X0, ZK, X1, ZF], ys });
  // 屋頂：大螢幕、兩張長椅、盆栽
  const rf = level(RY), sw = 6.4, sh = 3.6, SY = RY + 1.05 + sh / 2;
  for (const sx of [-1, 1]) { box(.2, 1.2, .2, M(P.frame), sx * (sw / 2 - .5), RY, -.85); rf.blocks.push([sx * (sw / 2 - .5) - .2, -1.1, sx * (sw / 2 - .5) + .2, -.6]); }
  k.screenFrame(0, SY, -.7, sw, sh, P.frame);
  for (const bx of [-2.4, 2.4]) { box(1.6, .08, .45, M(P.desk), bx, RY + .42, 1.55); for (const dx of [-.65, .65]) box(.08, .42, .4, M(P.leg), bx + dx, RY, 1.55);
    rest.push({ x: bx - .4, z: 1.57, rot: 0, fy: RY, sit: true, y: -.03, use: '在屋頂看大螢幕' }, { x: bx + .4, z: 1.57, rot: 0, fy: RY, sit: true, y: -.03, use: '在屋頂看大螢幕' }); rf.blocks.push([bx - .85, 1.3, bx + .85, 1.8]); }
  for (const x of [X0 + .5, X1 - 1.6]) { plant(x, ZK + .5, .9, P.pot, P.plant, RY); rf.blocks.push([x - .4, ZK, x + .4, ZK + .9]); }
  // 陽台上看風景
  ys.forEach((y, r) => rest.push({ x: X0 + CW * (1 + (r * 2) % Math.max(1, COLS - 2)) + .4, z: ZF - .45, rot: Math.PI, fy: y, sit: false, use: r ? '在陽台看風景' : '在門口看風景' }));
  // 電梯：東側玻璃電梯井，車廂上下由 office.js 控制
  const EW = 1.5, ED = 1.3, EX = X1 + .22 + EW / 2, EZ = BZ, HT = RY + 2.7, st = M(P.steel, { roughness: .4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.09, HT, .09, st, EX + sx * (EW / 2 + .06), 0, EZ + sz * (ED / 2 + .06));
  const sg = glass(P.glass, .18); box(.03, HT, ED + .12, sg, EX + EW / 2 + .06, 0, EZ); box(EW + .12, HT, .03, sg, EX, 0, EZ - ED / 2 - .06); box(EW + .12, HT, .03, sg, EX, 0, EZ + ED / 2 + .06);
  box(EW + .3, .14, ED + .3, M(P.trim), EX, HT, EZ);
  const car = new THREE.Group(); car.position.set(EX, 0, EZ); G.add(car);
  box(EW - .06, .08, ED - .06, M(P.carFloor), 0, -.08, 0, car); box(EW - .06, .06, ED - .06, M(P.trim), 0, 2.15, 0, car);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.05, 2.15, .05, st, sx * (EW / 2 - .06), 0, sz * (ED / 2 - .06), car);
  box(.02, 2.0, ED - .12, glass(P.glass, .3), EW / 2 - .06, .08, 0, car); box(EW - .6, .04, .1, M(P.lamp, { emissive: P.lampOn, emissiveIntensity: .8 }), 0, 2.1, 0, car);
  const stops = [...ys, TOP, RY];
  stops.forEach((y, i) => sign(i < ROWS ? `${i + 1}F` : i === ROWS ? '會議' : '屋頂', EX, y + 2.05, EZ + ED / 2 + .1, .3, P.sign, P.signInk));
  const patrol = []; for (const y of [...ys, TOP]) patrol.push({ x: X0 + .9, z: BZ, fy: y }, { x: X1 - 1.3, z: BZ, fy: y });
  return { group: G, tick: () => {}, desks, rooms, rest, patrol, walls, blocks: [], levels, groupSize: COLS, tall: true,
    screen: { x: 0, y: SY, z: -.695, rot: 0, w: sw, h: sh }, stands: [{ x: -1.3, z: .25, rot: Math.PI, fy: RY }, { x: 1.3, z: .25, rot: Math.PI, fy: RY }],
    elevator: { car, x: EX, z: EZ, door: { x: X1 - .45, z: BZ }, stops, slots: [[-.35, -.3], [.35, -.3], [-.35, .3], [.35, .3], [0, 0], [0, -.4]] },
    bounds: [X0 - .6, ZK - .4, EX + EW / 2 + .4, ZF + .7], hs: [-.2, SY + sh / 2 + .4], walk: () => false };
}
cells.portrait = true;   // 直式、橫式畫面的配置不同（轉手機時重建）

export const SCENES = { theater, cells, tower, table, wind };
