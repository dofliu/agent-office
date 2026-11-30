// Office view: one small office per TEAM + a shared meeting room, built from DofLab scene-library pieces.
// Agents are people at their own team's desks and act out their latest record.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Teams that get their own office, in floor order. Any other TEAM sits in the shared hot-desk room.
import { SCENES, floorPatch, styledWall, doorFrame } from './scenes.js';
const CFG = window.AGENT_OFFICE_CONFIG || {};
const OFFICE_TEAMS = (CFG.officeTeams || ['DofLab', 'DofGM', 'NCUT_PJ']).map(t => String(t).replace(/^team\s+/i, '').trim().toLowerCase());

const box = document.getElementById('office'), info = document.getElementById('oInfo'), legend = document.getElementById('oLegend');
// Scenes come straight from the indoor-scenes repo (config.sceneBase), so updates there show up here.
const SCENE_BASE = (CFG.sceneBase || './').replace(/\/?$/, '/');
const LIB_OFFICE = SCENE_BASE + 'scenes/001_open_office/', LIB_MEET = SCENE_BASE + 'scenes/002_meeting_room/', LIB_PANTRY = SCENE_BASE + 'scenes/004_pantry/';
const LIB_LOUNGE = SCENE_BASE + 'scenes/005_lounge/';   // 休憩交誼區（2026-11-05 加入）
const USE_ZH = { coffee: '泡咖啡', microwave: '微波便當', juicer: '打果汁', fridge: '開冰箱', vending: '買飲料', sink: '洗杯子', water: '倒水', tv: '轉電視' };
const LOUNGE_ZH = { sofa: '坐沙發看電視', beanbag: '窩在懶骨頭', pool: '打撞球', foosball: '玩手足球' };
// Devices people (and the viewer) can operate. fx = glow colour; steam = little puffs while running; done = bubble when finished.
const DEV = {
  coffee:    { name: '咖啡機', act: '沖一杯咖啡', run: '沖煮中', fx: 0xfff1c9, steam: true, done: '咖啡好了 ☕' },
  juicer:    { name: '果汁機', act: '打一杯果汁', run: '攪打中', fx: 0xffa84a, done: '果汁好了 🍊' },
  microwave: { name: '微波爐', act: '加熱便當',   run: '加熱中', fx: 0xffb347, done: '叮！' },
  fridge:    { name: '冰箱',   act: '打開冰箱',   run: '門開著', fx: 0x9fd8ff, done: '關門' },
  vending:   { name: '販賣機', act: '買一瓶飲料', run: '出貨中', fx: 0xb9f0c4, done: '咚！' },
  sink:      { name: '水槽',   act: '開水龍頭',   run: '流水中', fx: 0x9fd8ff, done: '洗好了' },
  water:     { name: '飲水機', act: '倒一杯熱水', run: '出水中', fx: 0xbfe6ff, steam: true, done: '水好了' },
  studio:    { name: '錄音設備', act: '開始錄音', run: '錄音中', fx: 0xff5a4f, done: '錄好了' },
  tv:        { name: '電視',     act: '打開電視', run: '播放中', fx: 0x9fb8ff, done: '關電視' }
};
const RUN_SEC = 8;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const B2T = p => new THREE.Vector3(p[0], p[2] || 0, -p[1]);   // scene coords (x east, y north) -> three
const MIN = 60e3, HOUR = 3600e3, CELL = .25;
const STATES = {
  work:    { label: '工作中', tok: '--s-work' },
  meet:    { label: '開會',   tok: '--s-meet' },
  present: { label: '報告',   tok: '--s-present' },
  record:  { label: '錄製',   tok: '--s-record' },
  call:    { label: '通話',   tok: '--s-call' },
  patrol:  { label: '巡檢',   tok: '--s-patrol' },
  rest:    { label: '休息',   tok: '--s-break' },
  idle:    { label: '閒置',   tok: '--s-idle' }
};
const ORDER = ['work', 'meet', 'call', 'present', 'record', 'patrol', 'rest', 'idle'];
let showNames = true, slowHint = false;
// ---------- 風格（主題）：js/themes.js 定義外觀，這裡只負責套用；協作功能不受影響 ----------
const mergeTheme = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? mergeTheme(a[k], b[k]) : b[k]; return o; };
const THEMES = { ...(window.AGENT_OFFICE_THEMES || {}) };
for (const k in (CFG.themes || {})) THEMES[k] = THEMES[k] ? mergeTheme(THEMES[k], CFG.themes[k]) : CFG.themes[k];   // config.js 可以加風格或只改幾個欄位
const THEME_BASE = (window.AGENT_OFFICE_THEMES || {}).default || {};
let themeName = 'default';
try { const q = /[?&]theme=([\w-]+)/.exec(location.search); themeName = (q && q[1]) || localStorage.getItem('cloudlog.theme') || CFG.theme || 'default'; } catch { themeName = CFG.theme || 'default'; }
if (!THEMES[themeName]) themeName = 'default';
let T = mergeTheme(THEME_BASE, THEMES[themeName] || {}), U = T.ui;   // T = 目前的風格，U = 螢幕畫面的配色
try { showNames = localStorage.getItem('cloudlog.names') !== '0'; } catch {}
const teamKey = t => (t || '').replace(/^team\s+/i, '').trim().toLowerCase() || '—';

// How recent the agent's newest work is (a record, a report on a command or a meeting message; see app.js `act`):
// within ACTIVE it sits at its own desk and the screen shows that work; ACTIVE..IDLE resting; older than IDLE idle.
const ACTIVE = Math.max(.25, Number(CFG.activeHours) || 2) * HOUR, IDLE = Math.max(ACTIVE, (Number(CFG.idleHours) || 6) * HOUR);
const NOW_WIN = 45 * MIN;   // only very recent work sends people to the studio, meeting room…
const actOf = g => g.act || g.latest;
const ACK_ZH = { received: '已收到', in_progress: '進行中', awaiting_approval: '待核准', done: '完成', declined: '不做', blocked: '卡住' };
const hhmm = ts => new Date(ts).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
function classify(g) {
  if (g.meetMsg) return 'meet';
  const a = actOf(g), age = Date.now() - a.ts, txt = a.topic + ' ' + (a.content || '');
  if (age > IDLE) return 'idle';
  if (age > ACTIVE) return 'rest';
  if (age > NOW_WIN) return 'work';
  if (/視訊|線上會議|電話|通話|訪談|zoom|teams|google meet|call/i.test(txt)) return 'call';
  if (/會議|討論|開會|規劃|評估|審查|review|meeting/i.test(txt)) return 'meet';
  if (/錄影|錄音|錄課|錄製|旁白|配音|拍攝|直播|shorts|podcast/i.test(txt)) return 'record';
  if (/巡檢|檢查|測試|驗證|監看|test|check/i.test(txt)) return 'patrol';
  if (/簡報|報告|週報|論文|投稿|教材|講義|slides|manuscript/i.test(txt)) return 'present';
  return 'work';
}

// ---------- three setup ----------
// 輕量模式（電腦較慢時）：解析度 1 倍、不反鋸齒、每秒最多 24 張、螢幕少更新；設定存在 localStorage，網址加 ?lite=1 也可以
let LITE = false;
try { LITE = localStorage.getItem('cloudlog.lite') === '1' || /[?&]lite=1/.test(location.search); } catch {}
const renderer = new THREE.WebGLRenderer({ antialias: !LITE });
const pixelRatio = () => LITE ? 1 : Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio());
let onScreen = true;   // 捲到看不到 3D 時就不畫
new IntersectionObserver(es => { onScreen = es.some(e => e.isIntersecting); }).observe(box);
let lastFrame = 0;
const slow = { t0: 0, n: 0, shown: false };   // 開頭幾秒量一下每秒張數，太慢就提示輕量模式
box.prepend(renderer.domElement);
const scene = new THREE.Scene();
// 2.5D（2026-11-29 老師要求）：正交鏡頭、從南邊斜斜往下看，整層樓一個畫面放得下。
// 拖曳＝平移、滾輪／雙指＝縮放、右鍵或雙指轉動＝旋轉（俯角限制在 17°～69°），「旋轉」按鈕每次轉 45°（斜角就是等角視圖）。
const CAM_D = 60, VIEW_H = 20;                     // 鏡頭離目標的距離；zoom = 1 時畫面高 20 公尺
const EL_LAND = .7, EL_PORT = .95;                 // 預設俯角（橫式約 40°、直式約 54°）
let aspect = 1;
const camera = new THREE.OrthographicCamera(-VIEW_H / 2, VIEW_H / 2, VIEW_H / 2, -VIEW_H / 2, .1, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.screenSpacePanning = false; controls.zoomToCursor = true;
controls.minPolarAngle = Math.PI / 2 - 1.2; controls.maxPolarAngle = Math.PI / 2 - .3; controls.minZoom = .3; controls.maxZoom = 40;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
let userMoved = false, fly = null, viewAz = null; controls.addEventListener('start', () => { userMoved = true; fly = null; });
const viewDir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
function camAngles() { const o = camera.position.clone().sub(controls.target); return { az: Math.atan2(o.x, o.z), el: Math.asin(Math.min(1, o.y / o.length())) }; }
const hemi = new THREE.HemisphereLight(0xffffff, 0x556677, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-10, 20, 12); scene.add(sun);
const bgColor = () => T.bg || css('--office-bg') || '#d6e0e7';
const setBg = () => { scene.background = new THREE.Color(bgColor()); };
function applyLights() { const l = T.light; hemi.color.set(l.sky); hemi.groundColor.set(l.floor); hemi.intensity = l.ambient; sun.color.set(l.sun); sun.intensity = l.sunPower; }
// 場景庫模型的材質是共用的：記住原色，再乘上風格的 modelTint
function tintModels() {
  if (!lib) return; const tint = T.modelTint ? new THREE.Color(T.modelTint) : null, seen = new Set();
  for (const root of [lib, lib.meetScene, lib.pantryScene, lib.loungeScene]) if (root) root.traverse(o => {
    for (const m of [].concat(o.material || [])) { if (!m.color || seen.has(m)) continue; seen.add(m);
      if (!m.userData.baseColor) m.userData.baseColor = m.color.clone();
      m.color.copy(m.userData.baseColor); if (tint) m.color.multiply(tint); } });
}
function applyTheme() { U = T.ui; applyLights(); setBg(); scene.fog = T.fog ? new THREE.Fog(T.fog.color, T.fog.near, T.fog.far) : null; wallMat.color.set(T.wall); tintModels(); box.style.background = T.bg || ''; }
function setTheme(name) {
  if (!THEMES[name]) name = 'default';
  themeName = name; T = mergeTheme(THEME_BASE, THEMES[name]); try { localStorage.setItem('cloudlog.theme', name); } catch {}
  applyTheme(); layoutSig = ''; relabelAll(); renderLegend();   // 樓層重建一次，螢幕、名牌、地板都換成新風格
}
setBg();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { setBg(); relabelAll(); });
new MutationObserver(() => { setBg(); relabelAll(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

const loader = new GLTFLoader();
async function loadGlb(url) {   // binary .glb from the scene repo
  const r = await fetch(url); if (!r.ok) throw new Error(url.replace(SCENE_BASE, '') + ' HTTP ' + r.status);
  return loader.parseAsync(await r.arrayBuffer(), '');
}

// ---------- floor state ----------
let lib = null, meetMeta = null, pantryMeta = null, loungeMeta = null;   // loaded assets
let lastMeetings = [], lastProjects = [], projSig = '';
let meetAssign = new Map();   // meeting_id -> room (B+ or a small meeting room)
let floor = null;                                   // current built floor
let layoutSig = '', fittedSig = '', lastPortrait = null;
const nav = { walk: new Set(), free: (x, z) => nav.walk.has(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) };

function resize() {
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); aspect = w / h;
  camera.left = -VIEW_H * aspect / 2; camera.right = VIEW_H * aspect / 2; camera.top = VIEW_H / 2; camera.bottom = -VIEW_H / 2; camera.updateProjectionMatrix();
  if (floor && (!userMoved || (aspect < 1) !== lastPortrait)) fit();
}
new ResizeObserver(resize).observe(box);
const pxWorld = () => VIEW_H / camera.zoom / Math.max(1, box.clientHeight);   // 一個螢幕像素是幾公尺（名牌、泡泡固定大小用）

// 一塊地板範圍（scene 座標）在某個方向看過去，要放在畫面正中央時的目標點與 zoom
function frameBox(x0, y0, x1, y1, az, el, pad = 1, top = 1.6, inset = [0, 0]) {   // inset = 上下被浮動列蓋住的像素
  const dir = viewDir(az, el), right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), up = new THREE.Vector3().crossVectors(dir, right);
  const c = new THREE.Vector3((x0 + x1) / 2, 0, -(y0 + y1) / 2); let a = [1e9, -1e9, 1e9, -1e9];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const hgt of [0, top]) {
    const v = new THREE.Vector3(x, hgt, -y).sub(c), px = v.dot(right), py = v.dot(up);
    a = [Math.min(a[0], px), Math.max(a[1], px), Math.min(a[2], py), Math.max(a[3], py)];
  }
  const t = c.addScaledVector(right, (a[0] + a[1]) / 2).addScaledVector(up, (a[2] + a[3]) / 2);
  t.addScaledVector(dir, -(t.y - .3) / dir.y);   // 沿視線移回地面附近（正交鏡頭的畫面不變）
  const h = Math.max(1, box.clientHeight), free = Math.max(.35, 1 - (inset[0] + inset[1]) / h);
  const zoom = Math.min(VIEW_H * aspect / ((a[1] - a[0]) * pad), VIEW_H * free / ((a[3] - a[2]) * pad));
  t.addScaledVector(up, (inset[1] - inset[0]) / 2 / h * VIEW_H / zoom);   // 空出上面的資訊列與下面的圖例
  return { t, zoom, az, el };
}
const overlays = () => { const b = box.getBoundingClientRect(), i = info.getBoundingClientRect(), l = legend.getBoundingClientRect();
  return [i.height ? Math.max(0, i.bottom - b.top) + 4 : 0, l.height ? Math.max(0, b.bottom - l.top) + 4 : 0]; };
const defaultView = () => ({ az: 0, el: aspect < 1 ? EL_PORT : EL_LAND });   // 從南邊斜看：一整層樓最大、北牆上的螢幕都看得到
function fit(animate = false) {   // whole floor in view; animate = fly there (重設視角, 回到全景)
  const portrait = aspect < 1; lastPortrait = portrait;
  const v = viewAz != null ? { az: viewAz, el: portrait ? EL_PORT : EL_LAND } : defaultView();
  const f = frameBox(-.3, -.3, floor.W + .3, floor.D + .3, v.az, v.el, (portrait ? 1.02 : 1.03) * (T.viewPad || 1), 1.6, overlays());
  controls.minZoom = f.zoom * .6;
  if (animate) flyTo(f.t, f.az, f.el, f.zoom);
  else { fly = null; setCam(f.t, f.az, f.el, f.zoom); }
  userMoved = false;
}
function setCam(t, az, el, zoom) {
  controls.target.copy(t); camera.position.copy(t).addScaledVector(viewDir(az, el), CAM_D);
  if (zoom != null) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
  controls.update();
}
function rotateView(step) {   // 每次轉 45°（轉到斜角就是等角視圖），繞著目前畫面中心
  const { az, el } = camAngles(); viewAz = Math.round((az + step * Math.PI / 4) / (Math.PI / 4)) * (Math.PI / 4);
  flyTo(controls.target.clone(), viewAz, el, camera.zoom);
}

// ---------- nav helpers (scene coords in, cells in three x/z) ----------
function navRect(x0, y0, x1, y1, on = true) {
  const i0 = Math.floor(x0 / CELL), i1 = Math.ceil(x1 / CELL), j0 = Math.floor(-y1 / CELL), j1 = Math.ceil(-y0 / CELL);
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    const cx = (i + .5) * CELL, cz = (j + .5) * CELL;
    if (cx < x0 || cx > x1 || -cz < y0 || -cz > y1) continue;
    const k = i + ',' + j; on ? nav.walk.add(k) : nav.walk.delete(k);
  }
}
function navFromMesh(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse(o => { if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, v = new THREE.Vector3();
    const tri = (a, b, c) => { const A = [a, b, c].map(i => v.fromBufferAttribute(pos, i).clone().applyMatrix4(o.matrixWorld));
      nav.walk.add(Math.floor((A[0].x + A[1].x + A[2].x) / 3 / CELL) + ',' + Math.floor((A[0].z + A[1].z + A[2].z) / 3 / CELL)); };
    if (idx) for (let i = 0; i < idx.count; i += 3) tri(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
    else for (let i = 0; i < pos.count; i += 3) tri(i, i + 1, i + 2);
  });
}
function snap(x, z) { if (nav.free(x, z)) return [x, z]; let b = [x, z], bd = 1e9;
  for (const k of nav.walk) { const [i, j] = k.split(',').map(Number), cx = (i + .5) * CELL, cz = (j + .5) * CELL, d = (cx - x) ** 2 + (cz - z) ** 2; if (d < bd) { bd = d; b = [cx, cz]; } } return b; }
function astar(sx, sz, gx, gz) {
  const c = CELL, ci = v => Math.floor(v / c), [s0, s1] = snap(sx, sz), [g0, g1] = snap(gx, gz);
  const si = ci(s0), sj = ci(s1), gi = ci(g0), gj = ci(g1), k = (i, j) => i + ',' + j, open = new Map(), came = new Map(), G = new Map(), h = (i, j) => Math.hypot(i - gi, j - gj);
  G.set(k(si, sj), 0); open.set(k(si, sj), h(si, sj));
  const N = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let guard = 0;
  while (open.size && guard++ < 40000) { let bk = null, bf = 1e9; for (const [kk, f] of open) if (f < bf) { bf = f; bk = kk; }
    open.delete(bk); const [i, j] = bk.split(',').map(Number); if (i === gi && j === gj) break;
    for (const [di, dj] of N) { const ni = i + di, nj = j + dj, nk = k(ni, nj); if (!nav.walk.has(nk)) continue;
      if (di && dj && (!nav.walk.has(k(i + di, j)) || !nav.walk.has(k(i, j + dj)))) continue;
      const g = G.get(bk) + Math.hypot(di, dj); if (g < (G.get(nk) ?? 1e9)) { G.set(nk, g); came.set(nk, bk); open.set(nk, g + h(ni, nj)); } } }
  const gk = k(gi, gj); if (!came.has(gk) && gk !== k(si, sj)) return [[sx, sz], [gx, gz]];
  const cells = []; let cu = gk; while (cu) { cells.push(cu); cu = came.get(cu); } cells.reverse();
  const pts = cells.map(q => { const [i, j] = q.split(',').map(Number); return [(i + .5) * c, (j + .5) * c]; }); pts[0] = [s0, s1]; pts[pts.length - 1] = [g0, g1];
  const los = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (c * .4)); for (let t = 1; t < n; t++) { if (!nav.free(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n)) return false; } return true; };
  const out = [pts[0]]; let a = 0; while (a < pts.length - 1) { let b = pts.length - 1; while (b > a + 1 && !los(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
  out.push([gx, gz]);
  return out;
}

// ---------- building blocks ----------
const WALL_H = 1.0, WALL_T = .12;
const wallMat = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: .9 });
applyTheme();
const signColor = c => { const k = new THREE.Color(c); return T.sign.amount ? '#' + k.lerp(new THREE.Color(T.sign.tint), T.sign.amount).getHexString() : '#' + k.getHexString(); };
// 房間地板外框的發光線（風格的 outline > 0 時才畫）
const roomColor = r => r.kind === 'office' ? r.color : r.kind === 'meeting' || r.kind === 'smallmeet' ? T.rooms.meet : T.rooms[r.kind];
function roomOutline(r, color) {
  const wd = T.outline; if (!wd || !color) return;
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }), i = .16;
  const bar = (w, d, x, y) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, .035, -y); g.add(o); };
  bar(r.w - i * 2, wd, r.x0 + r.w / 2, r.y0 + i); bar(r.w - i * 2, wd, r.x0 + r.w / 2, r.y0 + r.d - i);
  bar(wd, r.d - i * 2, r.x0 + i, r.y0 + r.d / 2); bar(wd, r.d - i * 2, r.x0 + r.w - i, r.y0 + r.d / 2);
  scene.add(g); floor.extra.push(g);
}
function prefab(names, cx, cz) {   // clone library objects into a group relative to (cx, cz) in three coords
  const g = new THREE.Group();
  for (const n of names) { const o = lib.getObjectByName(n); if (!o) continue; const c = o.clone(true); c.position.x -= cx; c.position.z -= cz; g.add(c); }
  return g;
}
// 牆：每段牆放在自己的 group 裡並記下朝外的方向，鏡頭轉到哪一邊，朝向鏡頭的牆就自動壓低（cutaway），看得到房間裡面
let wallCtx = null, cutSig = null;   // wallCtx = 正在蓋的房間中心（scene 座標）
const CUT_LOW = .22;
function regWall(obj, nx, nz) { if (floor && floor.walls) floor.walls.push({ obj, nx, nz, base: obj.scale.y }); }
function wall(group, x0, y0, x1, y1) {   // axis-aligned wall segment in scene coords
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < .05) return;
  const sub = new THREE.Group(); group.add(sub);
  if (T.wallStyle) styledWall(sub, T.wallStyle, x0, y0, x1, y1, WALL_H, WALL_T);   // 場景風格：有花紋的牆
  else { const m = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? WALL_T : len, WALL_H, x0 === x1 ? len : WALL_T), wallMat);
    m.position.set((x0 + x1) / 2, WALL_H / 2, -(y0 + y1) / 2); sub.add(m); }
  if (wallCtx) { const horiz = Math.abs(x1 - x0) > Math.abs(y1 - y0);
    regWall(sub, horiz ? 0 : Math.sign((x0 + x1) / 2 - wallCtx[0]), horiz ? -Math.sign((y0 + y1) / 2 - wallCtx[1]) : 0); }
}
function cutaway() {
  if (!floor || !floor.walls) return;
  const { az } = camAngles(), k = Math.round(az * 30); if (k === cutSig) return; cutSig = k;
  const vx = Math.sin(az), vz = Math.cos(az);
  for (const w of floor.walls) w.obj.scale.y = w.base * (w.nx * vx + w.nz * vz > .3 ? CUT_LOW / WALL_H : 1);
}
function floorPlane(group, x0, y0, x1, y1, color, opacity = 1, lift = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshStandardMaterial({ color, roughness: .95, transparent: opacity < 1, opacity }));
  m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .005 + lift, -(y0 + y1) / 2); group.add(m); return m;
}
// 房間地板：場景風格先鋪花紋（榻榻米、防滑墊…），再疊一層房間顏色
function roomFloor(g, x0, y0, x1, y1, color, opacity = T.roomTint) {
  if (T.floor) floorPatch(g, T.floor.room, x0, y0, x1, y1, -.003);
  return floorPlane(g, x0, y0, x1, y1, color, opacity, .002);
}
function textPlane(text, color, w, h) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const x = cv.getContext('2d');
  let fs = 150; do { x.font = `800 ${fs}px "Noto Sans TC","PingFang TC",sans-serif`; } while (x.measureText(text).width > 980 && (fs -= 10) > 40);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = signColor(color); x.fillText(text, 512, 132);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: T.sign.opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; return m;
}

// 一間辦公室的桌組：每組最多 3 欄（6 個座位），盡量平均
const clusterCols = cols => { const k = Math.ceil(cols / 3), out = []; for (let i = 0; i < k; i++) out.push(Math.floor(cols / k) + (i < cols % k ? 1 : 0)); return out; };
const officeW = cols => Math.max(4.6, 1.2 + clusterCols(cols).reduce((s, n) => s + n * 1.5 + .8, 0) + .3 * (clusterCols(cols).length - 1) + .9);
const colsFor = n => Math.max(1, Math.ceil((n + 1) / 2));   // 人數＋1 個空位，兩人一欄
// A team office: desk clusters sized to the team, whiteboard on the side wall, water + plant, door facing the corridor.
function buildOffice(room) {
  const { x0, y0, w, d, doorSide, cols, color, label } = room, g = new THREE.Group();
  roomFloor(g, x0, y0, x0 + w, y0 + d, color);
  const sign = textPlane(label, color, Math.min(w - 1, 6), 1.2);
  sign.position.set(x0 + w / 2, .02, -(doorSide === 'N' ? y0 + d - .62 : y0 + .62)); g.add(sign);
  const dx = x0 + w / 2, dy = doorSide === 'N' ? y0 + d : y0;
  wall(g, x0, y0, x0, y0 + d); wall(g, x0 + w, y0, x0 + w, y0 + d);
  if (doorSide === 'N') { wall(g, x0, y0, x0 + w, y0); wall(g, x0, y0 + d, dx - .6, y0 + d); wall(g, dx + .6, y0 + d, x0 + w, y0 + d); }
  else { wall(g, x0, y0 + d, x0 + w, y0 + d); wall(g, x0, y0, dx - .6, y0); wall(g, dx + .6, y0, x0 + w, y0); }
  navRect(x0 + .3, y0 + .3, x0 + w - .3, y0 + d - .3);
  navRect(dx - .45, dy - .6, dx + .45, dy + .6);                 // through the door
  room.doors = [[dx, dy]];
  const anchors = { seats: [], board: [], water: [], door: { position: [dx, doorSide === 'N' ? dy - .7 : dy + .7, 0], yaw_deg: 0 } };
  const podCY = y0 + d / 2 - (doorSide === 'N' ? .35 : -.35);
  // 桌組：依人數排（2026-11-29 縮小樓層），一組最多左右 3 張桌、面對面共 6 個座位；桌、椅、鍵盤從 001 場景複製
  let px = x0 + 1.2;
  for (const n of clusterCols(cols)) {
    const pcx = px + (n * 1.5 + .8) / 2; px += n * 1.5 + .8 + .3;
    const pg = prefab(['Rug', 'Divider_1'], 5.5, -3.9); pg.position.set(pcx, 0, -podCY); g.add(pg);
    pg.getObjectByName('Rug').scale.x = (n * 1.5 + .8) / 3.8; pg.getObjectByName('Divider_1').scale.x = (n * 1.5 - .1) / 2.9;
    navRect(pcx - n * .75 - .15, podCY - .75, pcx + n * .75 + .15, podCY + .75, false);
    for (const [src, oy, yaw] of [[1, -1.15, 0], [3, 1.15, 180]]) for (let c = 0; c < n; c++) {
      const ox = (c - (n - 1) / 2) * 1.5, part = nm => { const o = lib.getObjectByName(nm + '_0' + src).clone(true); o.position.x += -4.75 + ox; o.position.z -= -3.9; pg.add(o); return o; };
      const desk = part('Desk'), chair = part('Chair'), kb = part('Keyboard');
      const seat = { id: `${room.id}:seat${anchors.seats.length}`, type: 'SEAT', position: [pcx + ox, podCY + oy, 0], yaw_deg: yaw };
      anchors.seats.push(seat); addScreen(g, seat); addLift(g, seat, desk, kb, chair);
    }
  }
  // whiteboard on the west wall, standing spots in front of it
  const wb = prefab(['Whiteboard'], .2, -9); wb.position.set(x0 + .2, 0, -(y0 + d / 2)); g.add(wb);
  for (const oy of [-.45, .45]) anchors.board.push({ id: `${room.id}:board${anchors.board.length}`, type: 'STAND', position: [x0 + 1.1, y0 + d / 2 + oy, 0], yaw_deg: 90 });
  // water dispenser + plant in the east corners
  const wy = doorSide === 'N' ? y0 + .6 : y0 + d - .6;
  const wd = prefab(['WaterDispenser'], 15.5, -2.8); wd.position.set(x0 + w - .45, 0, -wy); g.add(wd);
  anchors.water.push({ id: `${room.id}:water`, type: 'POI', use: 'water', position: [x0 + w - 1.2, wy, 0], yaw_deg: -90 });
  const pl = prefab(['Plant'], .7, -.7); pl.position.set(x0 + w - .6, 0, -(doorSide === 'N' ? y0 + d - .6 : y0 + .6)); g.add(pl);
  room.anchors = anchors; room.group = g; scene.add(g);
  addDevice(room, anchors.water[0], g, null);
}

// Library rooms (002 meeting room, 004 pantry) with walls cut down so you can see in from above.
function buildLibRoom(room, src, navSrc, meta, signText) {
  const g = src.clone(true);
  g.traverse(o => {
    if (!o.isMesh) return;
    if (/^(Ceiling|LightPanel|Frames|Projector($|_|\.)|ProjectorScreen)/.test(o.name)) o.visible = false;
    if (T.wallStyle && /^(Wall_|Floor|DOOR_)/.test(o.name)) o.visible = false;   // 場景風格：牆與地板改用自己畫的
    if (/^Wall_/.test(o.name)) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; o.scale.y = WALL_H / Math.max(.1, bb.max.y - bb.min.y);
      const side = o.name[5]; regWall(o, side === 'E' ? 1 : side === 'W' ? -1 : 0, side === 'S' ? 1 : side === 'N' ? -1 : 0); }
  });
  g.position.set(room.x0, 0, -room.y0); scene.add(g); room.group = g;
  const nm = navSrc.clone(true); nm.position.set(room.x0, 0, -room.y0); navFromMesh(nm);
  const sign = textPlane(signText, css('--muted') || U.mute, 4, 1); sign.position.set(room.x0 + room.w / 2, .02, -(room.y0 + .9)); scene.add(sign); room.extra = [sign];
  const A = meta.anchors.map(a => ({ ...a, id: room.id + ':' + a.id, position: [a.position[0] + room.x0, a.position[1] + room.y0, 0] }));
  const south = meta.doors.filter(d => d.wall === 'S');
  room.doors = south.map(d => [d.position[0] + room.x0, room.y0]);
  if (T.wallStyle) { const sg = new THREE.Group(), { x0, y0, w, d } = room; let x = x0;
    roomFloor(sg, x0, y0, x0 + w, y0 + d, roomColor(room) || U.mute);
    wall(sg, x0, y0, x0, y0 + d); wall(sg, x0 + w, y0, x0 + w, y0 + d); wall(sg, x0, y0 + d, x0 + w, y0 + d);
    for (const [dx] of [...room.doors].sort((a, b) => a[0] - b[0])) { wall(sg, x, y0, dx - .6, y0); x = dx + .6; } wall(sg, x, y0, x0 + w, y0);
    scene.add(sg); room.extra.push(sg); }
  for (const dr of south) { const x = dr.position[0] + room.x0, y = room.y0; navRect(x - .45, y - .7, x + .45, y + .7); }
  const d0 = south[0] || meta.doors[0];
  return { A, door: { id: room.id + ':door', type: 'STAND', position: [d0.position[0] + room.x0, room.y0 - .8, 0], yaw_deg: 0 } };
}
function buildMeeting(room) {
  const { A, door } = buildLibRoom(room, lib.meetScene, lib.meetNav, meetMeta, 'B+ 大會議室（15 人）');
  room.anchors = { seats: A.filter(a => /SEAT_meeting/.test(a.id)), stands: A.filter(a => /STAND_/.test(a.id)), water: A.filter(a => /POI_water/.test(a.id)), door };
  // 002 has 12 seats; the big room seats 15, so add a back row of 3 chairs behind the south side of the table (老師 2026-11-05)
  const ch = room.group.getObjectByName('Chair_01');
  if (ch) for (const [i, x] of [4.0, 5.0, 6.0].entries()) {
    const c = ch.clone(true); c.position.set(x, 0, -.95); room.group.add(c);
    room.anchors.seats.push({ id: room.id + ':SEAT_back_' + (i + 1), type: 'SEAT', use: 'meeting', position: [room.x0 + x, room.y0 + .95, 0], yaw_deg: 0 });
  }
  room.cap = room.anchors.seats.length;
  for (const a of room.anchors.water) addDevice(room, { ...a, use: 'water' }, scene, room.extra);
  // projector screen on the north side showing the current meeting
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 576;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.03), new THREE.MeshBasicMaterial({ map: tex }));
  scr.position.set(room.x0 + 4, 1.55, -(room.y0 + 5.6)); scr.userData.projector = true;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.75, 2.18, .06), new THREE.MeshStandardMaterial({ color: T.frame })); frame.position.set(0, 0, -.04); scr.add(frame);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(.08, .55, .08), new THREE.MeshStandardMaterial({ color: T.frame })); leg.position.set(0, -1.28, -.05); scr.add(leg);
  scene.add(scr); room.extra.push(scr);
  floor.projector = { mesh: scr, cv, ctx: cv.getContext('2d'), tex, meetingId: null }; projSig = '';
  // B+ upgrade (meeting M202611030011skun): kanban wall (west), 1080p 16:9 trial projection (east), rotatable portrait monitor
  // 2.5D 從南邊看：看板牆、試播投影都改掛在北牆，投影幕的左右兩側（原本在西牆、東牆，從南邊看是側面）
  room.group.traverse(o => { if ((/^Plant/.test(o.name) && o.position.z < -4) || o.name === 'Whiteboard') o.visible = false; });   // 北牆的白板與角落盆栽會擋住看板牆（報告的人改站在看板牆前）
  const kb = panel(1.9, 1.07, 1024, 576, T.frame); kb.mesh.position.set(room.x0 + 1.15, 1.62, -(room.y0 + 5.84));
  scene.add(kb.mesh); room.extra.push(kb.mesh); floor.kanban = kb; kb.mesh.userData.screen = 'kanban';
  const tr = panel(1.9, 1.07, 768, 432, T.frame); tr.mesh.position.set(room.x0 + 6.85, 1.62, -(room.y0 + 5.84));
  scene.add(tr.mesh); room.extra.push(tr.mesh); floor.trial = tr; tr.mesh.userData.screen = 'trial';
  const pm = panel(.36, .64, 216, 384, T.bezel, .6); pm.mesh.position.set(room.x0 + 7.45, 1.22, -(room.y0 + 4.2)); pm.mesh.rotation.y = -Math.PI / 5;
  scene.add(pm.mesh); room.extra.push(pm.mesh); floor.portrait = pm; pm.mesh.userData.screen = 'portrait'; drawPortrait(pm);
}
// A canvas screen with a bezel and a stand leg.
function panel(w, h, cw, ch, frameColor, legH = 0) {
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  const fm = new THREE.MeshStandardMaterial({ color: frameColor });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + .1, h + .1, .05), fm); frame.position.z = -.035; mesh.add(frame);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(.07, legH || Math.max(.2, 1.55 - h / 2 - .9), .07), fm);
  leg.position.set(0, -h / 2 - (legH || Math.max(.2, 1.55 - h / 2 - .9)) / 2, -.05); mesh.add(leg);
  return { mesh, cv, ctx: cv.getContext('2d'), tex };
}
function drawKanban() {
  const kb = floor && floor.kanban; if (!kb) return;
  const list = [...agents.values()].sort((a, b) => ORDER.indexOf(a.mode) - ORDER.indexOf(b.mode) || nickOf(a.group).localeCompare(nickOf(b.group)));
  const rank = [...agents.values()].sort((a, b) => (b.group.todayWork || 0) - (a.group.todayWork || 0) || (b.group.todayMeet || 0) - (a.group.todayMeet || 0) || nickOf(a.group).localeCompare(nickOf(b.group)));
  const sig = JSON.stringify([list.map(a => [nickOf(a.group), a.mode, a.group.pending || 0, colorOf(a.group)]), rank.map(a => [a.key, a.group.todayWork || 0, a.group.todayMeet || 0])]); if (sig === kb.sig) return; kb.sig = sig;
  const x = kb.ctx; x.fillStyle = U.dBg; x.fillRect(0, 0, 1024, 576); x.textBaseline = 'middle';
  x.fillStyle = U.dInk; x.font = `800 34px ${F}`; x.fillText('看板牆 · 代理人狀態', 36, 42);
  const cnt = {}; for (const a of list) cnt[a.mode] = (cnt[a.mode] || 0) + 1;
  x.font = `500 19px ${F}`; let cx = 400;
  for (const k of ORDER) if (cnt[k]) { const s = `${STATES[k].label} ${cnt[k]}`; x.fillStyle = css(STATES[k].tok) || '#ccc'; x.beginPath(); x.arc(cx, 44, 7, 0, 7); x.fill(); x.fillStyle = U.dInk2; x.fillText(s, cx + 12, 44); cx += x.measureText(s).width + 30; }
  x.fillStyle = U.dLine; x.fillRect(36, 76, 952, 2);
  // left: everyone's state (one column)
  const LW = 520, n = list.length || 1, rh = Math.min(36, 410 / n), fs = Math.round(Math.min(20, rh * .5));
  list.forEach((a, i) => { const bx = 36, by = 92 + i * rh, h = rh - 6, my = by + h / 2;
    x.fillStyle = U.dCard; x.beginPath(); x.roundRect(bx, by, LW, h, 8); x.fill();
    x.fillStyle = colorOf(a.group); x.fillRect(bx, by, 6, h);
    x.fillStyle = css(STATES[a.mode].tok) || '#ccc'; x.beginPath(); x.arc(bx + 26, my, Math.min(8, h / 3), 0, 7); x.fill();
    x.fillStyle = U.dInk; x.font = `700 ${fs}px ${F}`; x.fillText(nickOf(a.group), bx + 44, my);
    x.fillStyle = U.dMute; x.font = `500 ${Math.round(fs * .82)}px ${F}`; x.textAlign = 'right';
    x.fillText(STATES[a.mode].label + (a.group.pending ? ` · 待辦 ${a.group.pending}` : '') + ' · ' + (a.group.team ? a.group.team.label : ''), bx + LW - 14, my); x.textAlign = 'left'; });
  // right: today's ranking of work returned (cloud-meeting work counted separately)
  const RX = 580, RW = 408;
  x.fillStyle = U.dCard; x.beginPath(); x.roundRect(RX, 92, RW, 420, 12); x.fill();
  x.fillStyle = U.gold; x.font = `800 24px ${F}`; x.fillText('今日回傳工作排名', RX + 18, 118);
  x.fillStyle = U.dMute; x.font = `500 14px ${F}`; x.fillText('不含每小時雲端會議（發言、結論、指令回報）', RX + 18, 146);
  const max = Math.max(1, ...rank.map(a => a.group.todayWork || 0)), rr = Math.min(28, 330 / n);
  rank.forEach((a, i) => { const y = 170 + i * rr + rr / 2, w = a.group.todayWork || 0, mt = a.group.todayMeet || 0, f2 = Math.round(Math.min(17, rr * .55));
    x.fillStyle = i < 3 && w ? [U.gold, '#d9e2ea', '#e0a36a'][i] : U.dMute2; x.font = `800 ${f2}px ${F}`; x.textAlign = 'right'; x.fillText(String(i + 1), RX + 40, y); x.textAlign = 'left';
    x.fillStyle = U.dInk; x.font = `700 ${f2}px ${F}`; x.fillText(nickOf(a.group), RX + 52, y);
    const bx = RX + 132, bw = 190;
    x.fillStyle = U.dTrack; x.fillRect(bx, y - rr * .2, bw, rr * .4);
    if (w) { x.fillStyle = colorOf(a.group); x.fillRect(bx, y - rr * .2, bw * w / max, rr * .4); }
    x.fillStyle = w ? U.dInk : U.dMute2; x.font = `800 ${f2}px ${F}`; x.textAlign = 'right'; x.fillText(String(w), RX + RW - 50, y);
    x.fillStyle = U.dMute2; x.font = `500 ${Math.round(f2 * .78)}px ${F}`; x.fillText(mt ? `會${mt}` : '', RX + RW - 12, y); x.textAlign = 'left'; });
  kb.tex.needsUpdate = true;
}
function drawTrial(t) {   // 1080p 16:9 trial projection: a looping slide with a turbine and a timeline scrubber
  const tr = floor && floor.trial; if (!tr) return;
  const x = tr.ctx, W = 768, H = 432, f = (t * .06) % 1;
  const grd = x.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, U.brandDark); grd.addColorStop(1, U.brand); x.fillStyle = grd; x.fillRect(0, 0, W, H);
  x.textBaseline = 'middle'; x.fillStyle = U.onBrand; x.font = `800 30px ${F}`; x.fillText('試播 · 1920×1080 · 16:9', 28, 40);
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = `500 18px ${F}`; x.fillText('簡報／動畫實測與 QA 截圖比對', 28, 76);
  const cx = 560, cy = 190; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx, 372); x.stroke();
  x.fillStyle = U.onBrand; for (let k = 0; k < 3; k++) { x.save(); x.translate(cx, cy); x.rotate(t * 1.4 + k * 2.094); x.beginPath(); x.moveTo(-5, 0); x.quadraticCurveTo(-10, -50, 0, -104); x.quadraticCurveTo(10, -50, 5, 0); x.fill(); x.restore(); }
  x.beginPath(); x.arc(cx, cy, 8, 0, 7); x.fill();
  for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(255,255,255,' + (i / 4 < f ? .9 : .35) + ')'; x.fillRect(28, 130 + i * 44, 300 - i * 40, 16); }
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, H - 40, W, 40); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(28, H - 22, W - 56, 4);
  x.fillStyle = U.gold; x.fillRect(28, H - 22, (W - 56) * f, 4); x.beginPath(); x.arc(28 + (W - 56) * f, H - 20, 8, 0, 7); x.fill();
  tr.tex.needsUpdate = true;
}
function drawPortrait(pm) {   // rotatable portrait monitor: exam sheet vs. answer key side by side
  const x = pm.ctx; x.fillStyle = U.paper; x.fillRect(0, 0, 216, 384); x.fillStyle = U.ink; x.font = `700 20px ${F}`; x.textBaseline = 'middle';
  x.fillText('題卷 ↔ 解答', 14, 26); x.fillStyle = U.line; x.fillRect(14, 46, 188, 2);
  for (let i = 0; i < 9; i++) { x.fillStyle = U.mute2; x.fillRect(14, 64 + i * 34, 120 + (i * 37) % 60, 10); x.fillStyle = i % 3 === 2 ? U.bad : U.ok; x.fillRect(184, 62 + i * 34, 14, 14); }
  pm.tex.needsUpdate = true;
}

// D recording studio (same meeting): mic desk with acoustic shield, a 9:16 shooting spot with ring light and backdrop, ON AIR light.
function buildStudio(room) {
  const { x0, y0, w, d } = room, g = new THREE.Group(), dx = x0 + 1.4;
  const M = (c, r = .8, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...(e ? { emissive: e, emissiveIntensity: .9 } : {}) });
  const box = (sx, sy, sz, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); g.add(o); return o; };
  const cyl = (rt, rb, h, m, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 12), m); o.position.set(x, y, z); g.add(o); return o; };
  roomFloor(g, x0, y0, x0 + w, y0 + d, 0x3a3f4a, .55);
  wall(g, x0, y0, x0, y0 + d); wall(g, x0 + w, y0, x0 + w, y0 + d); wall(g, x0, y0 + d, x0 + w, y0 + d);
  wall(g, x0, y0, dx - .6, y0); wall(g, dx + .6, y0, x0 + w, y0);
  navRect(x0 + .3, y0 + .3, x0 + w - .3, y0 + d - .3); navRect(dx - .45, y0 - .6, dx + .45, y0 + .6);
  room.doors = [[dx, y0]];
  const sign = textPlane('錄課棚', T.rooms.studio, 3.2, .8); sign.position.set(x0 + w / 2, .02, -(y0 + .8)); g.add(sign);
  // acoustic foam on the inside of the north and west walls
  const foam = M(0x2a2f3a, 1);
  for (let i = 0; i < 9; i++) box(.5, .8, .06, foam, x0 + .45 + i * .6, .5, -(y0 + d - .1));
  for (let i = 0; i < 6; i++) box(.06, .8, .5, foam, x0 + .1, .5, -(y0 + .7 + i * .8));
  // mic desk (north), facing north
  const desk = M(0x8a7a66, .7), dark = M(0x1d222b, .5), metal = M(0x9aa3ad, .35);
  const deskX = x0 + 2.4, deskY = y0 + d - 1.3;
  box(1.6, .06, .7, desk, deskX, .75, -deskY); for (const sx of [-.72, .72]) box(.05, .72, .6, desk, deskX + sx, .37, -deskY);
  cyl(.012, .012, .35, metal, deskX + .15, .95, -(deskY - .12)); const mic = cyl(.04, .03, .14, dark, deskX + .15, 1.15, -(deskY - .12)); mic.rotation.x = .5;
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .2, 14, 1, true, Math.PI * .5, Math.PI), M(0x3b4250, 1)); shield.material.side = THREE.DoubleSide;
  shield.position.set(deskX + .15, 1.15, -(deskY - .02)); g.add(shield);
  box(.55, .34, .03, dark, deskX - .4, 1.0, -(deskY + .2));
  box(.5, .04, .45, M(0x4a5260, .9), deskX, .46, -(deskY - .75));   // stool
  cyl(.03, .03, .44, metal, deskX, .22, -(deskY - .75));
  // 9:16 shooting spot (east): backdrop, phone on a tripod with a ring light, two softboxes
  const sx0 = x0 + w - .35, sy = y0 + 2.3;
  box(.04, 1.7, 1.6, M(0x5d7f8f, 1), sx0, .85, -sy);
  const camX = sx0 - 1.9; for (const a of [0, 2.1, 4.2]) { const lg = cyl(.012, .012, 1.2, dark, camX + Math.cos(a) * .12, .6, -(sy + Math.sin(a) * .12)); lg.rotation.set(Math.sin(a) * .2, 0, -Math.cos(a) * .2); }
  box(.02, .3, .16, dark, camX + .02, 1.3, -sy);
  const ringMat = M(0xffffff, .3, 0xfff2d6);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .025, 8, 28), ringMat); ring.position.set(camX, 1.3, -sy); ring.rotation.y = Math.PI / 2; g.add(ring);
  for (const oy of [-1.05, 1.05]) { cyl(.015, .015, 1.5, dark, camX + .5, .75, -(sy + oy)); const sb = box(.08, .45, .45, M(0xffffff, .4, 0xfff6e8), camX + .55, 1.55, -(sy + oy)); sb.rotation.y = oy > 0 ? -.5 : .5; }
  // ON AIR light above the door, facing the corridor
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const air = new THREE.Mesh(new THREE.PlaneGeometry(.9, .34), new THREE.MeshBasicMaterial({ map: tex }));
  air.position.set(dx + 1.05, 1.3, -(y0 - .02)); g.add(air);   // faces the corridor (+z)
  const airBack = new THREE.Mesh(new THREE.BoxGeometry(.96, .4, .05), dark); airBack.position.set(dx + 1.05, 1.3, -(y0 + .015)); g.add(airBack);
  cyl(.02, .02, .3, dark, dx + 1.05, 1.0, -(y0 + .02));
  floor.onAir = { cv, ctx: cv.getContext('2d'), tex, on: null };
  setOnAir(false);
  room.anchors = {
    spots: [{ id: room.id + ':desk', type: 'SEAT', use: 'studio', position: [deskX, deskY - .75, 0], yaw_deg: 0 },
            { id: room.id + ':cam', type: 'STAND', position: [sx0 - .6, sy, 0], yaw_deg: 90 }],
    door: { id: room.id + ':door', type: 'STAND', position: [dx, y0 - .8, 0], yaw_deg: 0 }
  };
  navRect(deskX - .85, deskY - .4, deskX + .85, deskY + .4, false);
  navRect(camX - .25, sy - .25, camX + .25, sy + .25, false);
  room.group = g; scene.add(g);
  addDevice(room, room.anchors.spots[0], g, null);
}
function setOnAir(on) {
  const a = floor && floor.onAir; if (!a || a.on === on) return; a.on = on;
  const x = a.ctx; x.fillStyle = on ? '#d2202a' : '#3a3f48'; x.fillRect(0, 0, 256, 96);
  x.fillStyle = on ? '#ffffff' : '#8a929c'; x.font = `800 52px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ON AIR', 128, 50);
  a.tex.needsUpdate = true;
}
function buildPantry(room) {
  const { A, door } = buildLibRoom(room, lib.pantryScene, lib.pantryNav, pantryMeta, '茶水間');
  // 咖啡機兩台移除（老師 2026-11-06 指令 C202611061254343wir）：隱藏模型、拿掉兩個咖啡機互動點
  room.group.traverse(o => { if (/^CoffeeMachine/.test(o.name)) o.visible = false; });
  room.anchors = { devices: A.filter(a => a.type === 'POI' && a.use !== 'coffee'), seats: A.filter(a => a.type === 'SEAT'), door };
  // 果汁機（老師 2026-11-05 指令 C202611052023133izz）：放在咖啡機與微波爐之間的檯面上，程式產生模型
  const mw = room.anchors.devices.find(a => a.use === 'microwave');
  if (mw) {
    const ja = { ...mw, id: room.id + ':POI_juicer_01', use: 'juicer', position: [mw.position[0] - .65, mw.position[1], 0] };
    room.anchors.devices.push(ja);
    const jg = new THREE.Group(), p = B2T(ja.position); jg.position.set(p.x, .92, p.z);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: .5 });
    const jar = new THREE.MeshStandardMaterial({ color: 0xffa84a, roughness: .2, transparent: true, opacity: .8 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .16, 20), dark); base.position.y = .08; jg.add(base);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.14, .1, .3, 20), jar); cup.position.y = .31; jg.add(cup);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(.11, .14, .04, 20), dark); lid.position.y = .48; jg.add(lid);
    scene.add(jg); room.extra.push(jg);
  }
  for (const a of room.anchors.devices) addDevice(room, a, scene, room.extra);
}
// 休憩區（indoor-scenes 005）：沙發、懶骨頭、撞球、手足球、電視。休息的人有時來這裡坐坐或打球。
function buildLounge(room) {
  const { A, door } = buildLibRoom(room, lib.loungeScene, lib.loungeNav, loungeMeta, '休憩區');
  room.anchors = { seats: A.filter(a => a.type === 'SEAT'), games: A.filter(a => a.type === 'STAND'), devices: A.filter(a => a.type === 'POI'), door };
  for (const a of room.anchors.devices) addDevice(room, a, scene, room.extra);
}
// A device: glow + steam effects, a small name tag and an invisible hit box, so it can be clicked and operated.
function addDevice(room, a, parent, extra) {
  const info = DEV[a.use]; if (!info) return;
  const yaw = (a.yaw_deg || 0) * Math.PI / 180, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const c = B2T(a.position).addScaledVector(fwd, a.use === 'water' ? .7 : .55), tall = a.use === 'vending' || a.use === 'fridge';
  const add = o => { parent.add(o); if (extra) extra.push(o); return o; };
  const glow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, color: info.fx })));
  glow.position.set(c.x, tall ? 1.2 : 1.05, c.z); glow.scale.set(.7, .7, 1); glow.visible = false;
  const steam = [];
  if (info.steam) for (let i = 0; i < 6; i++) { const sp = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, color: 0xffffff })));
    sp.position.set(c.x, 1.1, c.z); sp.visible = false; steam.push(sp); }
  const hit = add(new THREE.Mesh(new THREE.BoxGeometry(.8, tall ? 2 : 1.3, .8), new THREE.MeshBasicMaterial()));
  hit.position.set(c.x, tall ? 1 : .65, c.z); hit.visible = false;
  const tag = add(makeTag(info.name)); tag.position.set(c.x, tall ? 2.25 : 1.6, c.z);
  const dev = { id: a.id, use: a.use, info, anchor: a, room, pos: c, glow, steam, hit, tag, runUntil: 0, bubble: null };
  hit.userData.device = tag.userData.device = dev;
  floor.devices.set(a.id, dev);
}
function makeTag(text) {   // small world-space pill above a device
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const x = cv.getContext('2d');
  x.font = `700 34px ${F}`; const w = Math.min(248, x.measureText(text).width + 40), x0 = (256 - w) / 2;
  x.fillStyle = T.tag.bg; x.strokeStyle = T.tag.line; x.lineWidth = 3;
  x.beginPath(); x.roundRect(x0, 8, w, 54, 27); x.fill(); x.stroke();
  x.fillStyle = T.tag.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 36);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); sp.scale.set(1.1, .31, 1); sp.renderOrder = 5;
  return sp;
}
let _glow = null;
function glowTex() { if (_glow) return _glow; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c); return _glow; }

// ---------- desk screens ----------
function addScreen(group, seat) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 216;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const yaw = seat.yaw_deg * Math.PI / 180, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const p = B2T(seat.position).addScaledVector(fwd, 1.0), north = seat.yaw_deg === 180;
  const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));   // the seat's right-hand side
  const bez = new THREE.MeshStandardMaterial({ color: T.bezel });
  const monitor = (w, h, m, dx, turn) => {   // dual monitors (A 辦公室升級): main + a smaller one angled in on the right
    const hd = new THREE.Group(); hd.position.set(p.x + side.x * dx, north ? 1.5 : 1.1, p.z + side.z * dx); hd.rotation.y = yaw + turn;
    hd.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m));
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); bk.rotation.y = Math.PI; bk.position.z = -.03; hd.add(bk);
    const bz = new THREE.Mesh(new THREE.BoxGeometry(w + .06, h + .06, .02), bez); bz.position.z = -.015; hd.add(bz);
    const st = new THREE.Mesh(new THREE.BoxGeometry(.05, north ? .78 : .38, .05), bez); st.position.set(0, north ? -.64 : -.44 + (.52 - h) / 2, -.03); hd.add(st);
    group.add(hd); return hd;
  };
  const holder = monitor(.82, .46, mat, -.2, 0);
  const cv2 = document.createElement('canvas'); cv2.width = 256; cv2.height = 160;
  const tex2 = new THREE.CanvasTexture(cv2); tex2.colorSpace = THREE.SRGBColorSpace;
  const holder2 = monitor(.5, .31, new THREE.MeshBasicMaterial({ map: tex2 }), .52, -.35);
  const scr = { seat, cv, ctx: cv.getContext('2d'), tex, sig: '', agent: null, cv2, ctx2: cv2.getContext('2d'), tex2, sig2: '', holders: [holder, holder2] };
  for (const h of scr.holders) h.userData.deskScreen = seat.id;
  (floor.screens || (floor.screens = new Map())).set(seat.id, scr);
  drawOff(scr);
}
function drawOff(scr) { const x = scr.ctx; x.fillStyle = U.off; x.fillRect(0, 0, 384, 216); scr.tex.needsUpdate = true; scr.sig = 'off';
  if (scr.ctx2) { scr.ctx2.fillStyle = U.off; scr.ctx2.fillRect(0, 0, 256, 160); scr.tex2.needsUpdate = true; scr.sig2 = 'off'; } }
function drawSecond(scr, ag) {   // right-hand monitor: the agent's latest records
  const g = ag.group, list = (g.list || []).slice(0, 4), sig = list.map(r => r.ts + r.topic).join('|'); if (sig === scr.sig2) return; scr.sig2 = sig;
  const x = scr.ctx2; x.fillStyle = U.dBg2; x.fillRect(0, 0, 256, 160); x.textBaseline = 'middle';
  x.fillStyle = U.dMute; x.font = `700 15px ${F}`; x.fillText('最近紀錄', 10, 14);
  list.forEach((r, i) => { const y = 40 + i * 31;
    x.fillStyle = U.dAccent; x.font = `500 13px ${F}`; x.fillText(new Date(r.ts).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }), 10, y);
    x.fillStyle = U.dInk; x.font = `500 15px ${F}`; x.fillText(wrapText(x, r.topic, 190, 1)[0] || '', 58, y); });
  scr.tex2.needsUpdate = true;
}
// Electric sit-stand desk: the library desk rises on two lift columns, the keyboard and monitors go with it, the chair rolls back.
const LIFT = .36;
function addLift(group, seat, desk, kb, chair) {
  if (!desk) return;
  desk.updateWorldMatrix(true, true);
  const bb = new THREE.Box3().setFromObject(desk), mat = new THREE.MeshStandardMaterial({ color: T.lift, roughness: .4, metalness: .3 });
  const cols = [bb.min.x + .12, bb.max.x - .12].map(cx => { const c = new THREE.Mesh(new THREE.BoxGeometry(.07, 1, .07), mat);
    c.position.set(cx, 0, (bb.min.z + bb.max.z) / 2); c.scale.y = .001; c.visible = false; group.add(c); return c; });
  const yaw = seat.yaw_deg * Math.PI / 180, back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  seat.rig = { desk, kb, chair, cols, lift: 0, target: 0, y0: { desk: desk.position.y, kb: kb ? kb.position.y : 0 }, c0: chair ? chair.position.clone() : null, back };
}
function updateLift(seat, dt) {
  const r = seat.rig; if (!r || Math.abs(r.target - r.lift) < 1e-4) return;
  r.lift += Math.sign(r.target - r.lift) * Math.min(Math.abs(r.target - r.lift), .16 * dt);   // ~2 s from sitting to standing
  r.desk.position.y = r.y0.desk + r.lift; if (r.kb) r.kb.position.y = r.y0.kb + r.lift;
  for (const c of r.cols) { c.visible = r.lift > .01; c.scale.y = Math.max(.001, r.lift); c.position.y = r.lift / 2; }
  if (r.chair) r.chair.position.copy(r.c0).addScaledVector(r.back, .45 * r.lift / LIFT);
  const scr = floor.screens.get(seat.id); if (scr) scr.holders.forEach(h => { h.position.y = (seat.yaw_deg === 180 ? 1.5 : 1.1) + r.lift; });
}
const F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
function wrapText(x, text, maxW, maxLines) {
  const out = []; let line = '';
  for (const ch of String(text || '')) { if (ch === '\n') { out.push(line); line = ''; continue; } if (x.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch; if (out.length >= maxLines) break; }
  if (out.length < maxLines && line) out.push(line);
  if (out.length === maxLines && x.measureText(out[maxLines - 1]).width > maxW - 20) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…';
  return out.slice(0, maxLines);
}
function drawScreen(scr, ag, t) {
  const g = ag.group, x = scr.ctx, color = colorOf(g), working = ag.mode === 'work' && !ag.walking;
  if (working) {   // status screen showing the newest work, redrawn only when it changes
    const a = actOf(g), sig = ['w', a.ts, a.topic, a.content, a.status, a.stage, g.pending, color].join('|'); if (sig === scr.sig) return; scr.sig = sig;
    const kind = (a.kind === 'ack' ? '回報指令' + (ACK_ZH[a.status] ? '・' + ACK_ZH[a.status] : '') : a.kind === 'say' ? '會議發言' : '工作紀錄') + (a.stageLabel && a.kind !== 'ack' ? '・' + a.stageLabel : '');
    x.fillStyle = U.paper; x.fillRect(0, 0, 384, 216);
    x.fillStyle = color; x.fillRect(0, 0, 384, 34);
    x.fillStyle = U.inkHi; x.font = `700 20px ${F}`; x.textBaseline = 'middle'; x.fillText(nickOf(g) + ' · ' + (g.team ? g.team.label : ''), 12, 18);
    x.textAlign = 'right'; x.font = `700 18px ${F}`; x.fillText(hhmm(a.ts), 372, 18); x.textAlign = 'left';
    x.fillStyle = U.ok; x.font = `700 18px ${F}`; x.fillText('● 工作中 · ' + kind, 12, 56);
    x.fillStyle = U.ink; x.font = `700 24px ${F}`; wrapText(x, a.topic, 360, 2).forEach((l, i) => x.fillText(l, 12, 90 + i * 30));
    x.fillStyle = U.ink2; x.font = `400 16px ${F}`; wrapText(x, a.content || '', 360, 2).forEach((l, i) => x.fillText(l, 12, 152 + i * 21));
    if (g.pending) { x.fillStyle = U.warn; x.font = `700 16px ${F}`; x.textAlign = 'right'; x.fillText(`待辦指令 ${g.pending}`, 372, 56); x.textAlign = 'left'; }
    scr.tex.needsUpdate = true; return;
  }
  // screensaver: a turning wind turbine, the clock and where the agent went
  scr.sig = 's';
  const away = ag.mode === 'meet' ? '開會中' : ag.mode === 'rest' ? '休息中' : ag.mode === 'patrol' ? '巡檢中' : ag.mode === 'present' ? '報告中' : ag.mode === 'record' ? '錄製中' : ag.mode === 'call' ? '通話中' : ag.mode === 'idle' ? '閒置' : '離開座位';
  const grd = x.createLinearGradient(0, 0, 0, 216); grd.addColorStop(0, U.saver1); grd.addColorStop(1, U.saver2); x.fillStyle = grd; x.fillRect(0, 0, 384, 216);
  const cx = 270 + Math.sin(t * .2 + ag.phase) * 30, cy = 92;
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx, 214); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.9)';
  for (let k = 0; k < 3; k++) { const a = t * 1.6 + ag.phase + k * 2.094; x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); x.moveTo(-3, 0); x.quadraticCurveTo(-6, -30, 0, -62); x.quadraticCurveTo(6, -30, 3, 0); x.fill(); x.restore(); }
  x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill();
  x.fillStyle = color; x.font = `700 18px ${F}`; x.textBaseline = 'middle'; x.fillText(nickOf(g), 14, 26);
  x.fillStyle = U.saverInk; x.font = `800 40px ${F}`;
  const now = new Date(); x.fillText(now.toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }), 14, 74);
  x.fillStyle = U.saverInk2; x.font = `700 18px ${F}`; x.fillText(away, 14, 120);
  x.font = `400 15px ${F}`; x.fillStyle = U.saverInk3;
  const line = ag.mode === 'meet' && g.meetMsg ? g.meetMsg.meetingTitle : ag.mode === 'rest' && ag.activity ? ag.activity : actOf(g).topic;
  wrapText(x, line, 210, 2).forEach((l, i) => x.fillText(l, 14, 150 + i * 20));
  scr.tex.needsUpdate = true;
}
// After a meeting ends, the B+ projector plays its "slides" (cover, summary, decisions, to-dos, ruling) — meetings
// awaiting the teacher's ruling first, then those that ended in the last 48 h. One page every SLIDE_S seconds;
// clicking the screen can turn pages and (in admin mode) approve the conclusion right there.
const SLIDE_S = 8, RULE_ZH = { approved: '已核准執行', amended: '已修正後核准', rejected: '不通過' };
let slideOff = 0, slideFreeze = null;   // while the projector menu is open the page stays put (slideFreeze = page index)
const slideIndex = t => slideFreeze != null ? slideFreeze : Math.floor(t / SLIDE_S) + slideOff;
function slideDeck() {
  const ended = lastMeetings.filter(q => !q.open && q.minutes);
  const pick = [...ended.filter(q => q.awaitingRuling), ...ended.filter(q => !q.awaitingRuling && Date.now() - (q.minutes.ts || q.lastTs) < 48 * 3600e3).sort((a, b) => b.lastTs - a.lastTs)].slice(0, 3);
  const deck = [];
  for (const q of pick) {
    const mn = q.minutes, dec = mn.decisions || [], acts = mn.actions || [];
    const pages = [{ q, kind: 'cover' }];
    if (mn.summary) pages.push({ q, kind: 'summary' });
    for (let i = 0; i < dec.length; i += 4) pages.push({ q, kind: 'decisions', from: i });
    for (let i = 0; i < acts.length; i += 4) pages.push({ q, kind: 'actions', from: i });
    pages.push({ q, kind: 'ruling' });
    pages.forEach((p, i) => { p.no = i + 1; p.of = pages.length; deck.push(p); });
  }
  return deck;
}
function slideStatus(q) { return q.awaitingRuling ? ['待老師裁示', U.warn] : q.ruling ? [RULE_ZH[q.ruling.decision] || '已裁示', q.ruling.decision === 'rejected' ? U.bad : U.ok] : ['已結束', U.mute]; }
function drawSlide(x, p) {
  const q = p.q, mn = q.minutes, ag = q.agenda || {}, [stTxt, stCol] = slideStatus(q);
  x.fillStyle = U.slide; x.fillRect(0, 0, 1024, 576);
  x.fillStyle = U.brandDark; x.fillRect(0, 0, 1024, 64);
  x.fillStyle = U.onBrand; x.font = `700 24px ${F}`; x.fillText(wrapText(x, '會議簡報 · ' + q.title, 700, 1)[0] || '', 32, 33);
  x.font = `500 20px ${F}`; x.textAlign = 'right'; x.fillText(`${p.no} / ${p.of}`, 992, 33); x.textAlign = 'left';
  x.fillStyle = U.line; x.fillRect(32, 540, 960, 3); x.fillStyle = U.brand; x.fillRect(32, 540, 960 * p.no / p.of, 3);
  const chip = (txt, col, cx, cy) => { x.font = `800 24px ${F}`; const w = x.measureText(txt).width + 40; x.fillStyle = col; x.beginPath(); x.roundRect(cx, cy - 22, w, 44, 22); x.fill(); x.fillStyle = U.onBrand; x.fillText(txt, cx + 20, cy); return w; };
  const H = (t, y = 112) => { x.fillStyle = U.ink; x.font = `800 40px ${F}`; x.fillText(t, 48, y); x.fillStyle = U.brand; x.fillRect(48, y + 30, 64, 5); };
  if (p.kind === 'cover') {
    chip('會議結束', U.brand, 48, 122); chip(stTxt, stCol, 220, 122);
    x.fillStyle = U.ink; x.font = `800 50px ${F}`; wrapText(x, q.title, 920, 2).forEach((l, k) => x.fillText(l, 48, 210 + k * 64));
    x.fillStyle = U.mute; x.font = `500 26px ${F}`;
    x.fillText(`主持 ${ag.host ? partyName(ag.host) : '—'} · 與會 ${(ag.attendees || []).length} 人 · 發言 ${q.msgs.length} 則`, 48, 360);
    x.fillText(`決議 ${(mn.decisions || []).length} 項 · 待辦 ${(mn.actions || []).length} 項`, 48, 404);
    if (ag.goal) { x.fillStyle = U.ink2; x.font = `400 24px ${F}`; x.fillText(wrapText(x, '目標：' + ag.goal, 920, 1)[0] || '', 48, 460); }
  } else if (p.kind === 'summary') {
    H('結論摘要');
    x.fillStyle = U.ink2; x.font = `400 30px ${F}`; wrapText(x, mn.summary, 920, 8).forEach((l, k) => x.fillText(l, 48, 198 + k * 44));
  } else if (p.kind === 'decisions') {
    H('決議' + ((mn.decisions || []).length > 4 ? `（${p.from / 4 + 1}）` : ''));
    let y = 196;
    (mn.decisions || []).slice(p.from, p.from + 4).forEach((d, k) => { const ls = wrapText(x, d, 860, 2);
      x.fillStyle = U.brand; x.beginPath(); x.arc(66, y, 16, 0, 7); x.fill(); x.fillStyle = U.onBrand; x.font = `800 18px ${F}`; x.textAlign = 'center'; x.fillText(String(p.from + k + 1), 66, y + 1); x.textAlign = 'left';
      x.fillStyle = U.ink; x.font = `500 26px ${F}`; ls.forEach((l, j) => x.fillText(l, 100, y + j * 36)); y += 36 * ls.length + 32; });
  } else if (p.kind === 'actions') {
    H('待辦與負責人');
    let y = 200;
    (mn.actions || []).slice(p.from, p.from + 4).forEach(ac => {
      x.fillStyle = U.card; x.beginPath(); x.roundRect(48, y - 34, 928, 72, 12); x.fill();
      x.fillStyle = U.accent; x.font = `800 26px ${F}`; x.fillText(wrapText(x, partyName(ac.to), 200, 1)[0] || '—', 72, y + 2);
      x.fillStyle = U.ink; x.font = `500 24px ${F}`; x.fillText(wrapText(x, ac.task || '', 640, 1)[0] || '', 300, y + 2);
      x.fillStyle = ac.command_id ? U.ok : U.warn; x.font = `700 18px ${F}`; x.textAlign = 'right'; x.fillText(ac.command_id ? '已派指令' : '待派', 956, y + 2); x.textAlign = 'left';
      y += 88; });
  } else {
    H('老師裁示');
    chip(stTxt, stCol, 48, 210);
    x.fillStyle = U.ink2; x.font = `500 28px ${F}`;
    const n = (mn.actions || []).length;
    const lines = q.awaitingRuling ? [n ? `核准後，${n} 項待辦會各自變成一條指令，交給負責的人執行。` : '結論沒有列出待辦；要派工請在會議頁「修正後核准」。', '點這面投影幕即可「核准執行」、「修正後核准」或「不通過」（需管理登入）。']
      : q.ruling ? [q.ruling.note ? '老師說明：' + q.ruling.note : '裁示已送出。', q.ruling.decision === 'rejected' ? '主持人會依原因處理（例如重新討論）。' : '指令已派出，進度在會議頁與各人物的側欄。']
      : [(mn.actions || []).some(a => a.command_id) ? '主持人已派出指令，進度在會議頁與各人物的側欄。' : '這場會議沒有待辦。'];
    let y = 290; for (const t of lines) for (const l of wrapText(x, t, 920, 3)) { x.fillText(l, 48, y); y += 42; } 
  }
}
function drawProjector() {
  const t = performance.now() / 1000, pj = floor && floor.projector; if (!pj) return;
  const cur = lastMeetings.find(q => q.open && q.id === floor.meeting.meetingId) || null, last = lastMeetings[0] || null;
  const deck = cur ? [] : slideDeck(), page = deck.length ? deck[(slideIndex(t) % deck.length + deck.length) % deck.length] : null;
  const sig = JSON.stringify(cur ? [cur.id, cur.msgs.length, cur.title] : page ? ['slide', page.q.id, page.kind, page.from || 0, page.of, slideStatus(page.q)[0], deck.length] : ['none', last && last.id, last && !!last.minutes]); if (sig === projSig) return; projSig = sig;
  const x = pj.ctx; pj.meetingId = cur ? cur.id : page ? page.q.id : last ? last.id : null; pj.slide = page;
  x.fillStyle = U.paper; x.fillRect(0, 0, 1024, 576);
  x.textBaseline = 'middle';
  if (cur) {
    x.fillStyle = U.warn; x.beginPath(); x.roundRect(40, 34, 150, 52, 26); x.fill();
    x.fillStyle = U.onBrand; x.font = `800 30px ${F}`; x.fillText('會議中', 70, 61);
    x.fillStyle = U.ink; x.font = `800 46px ${F}`; x.fillText(wrapText(x, cur.title, 780, 1)[0] || '', 210, 62);
    const ag = cur.agenda || {}; x.fillStyle = U.mute; x.font = `500 24px ${F}`;
    x.fillText(`主持 ${ag.host ? partyName(ag.host) : '—'} · 與會 ${(ag.attendees || []).length} 人 · 發言 ${cur.msgs.length} 則`, 40, 118);
    x.fillStyle = U.line; x.fillRect(40, 146, 944, 2);
    const recent = cur.msgs.slice(-3);
    if (!recent.length) { x.fillStyle = U.mute; x.font = `500 30px ${F}`; x.fillText('等待與會代理人發言…', 40, 220);
      (ag.agenda || []).slice(0, 4).forEach((a, i) => { x.fillStyle = U.ink; x.font = `500 28px ${F}`; x.fillText(`${i + 1}. ${a}`, 60, 290 + i * 48); }); }
    recent.forEach((q, i) => {
      const y = 186 + i * 128, who = q.from ? partyName(q.from) : '—';
      x.fillStyle = q.from && q.from.team === 'HUMAN' ? U.warn : U.accent; x.font = `800 28px ${F}`; x.fillText(who, 40, y);
      x.fillStyle = U.ink; x.font = `400 27px ${F}`; wrapText(x, q.content, 940, 2).forEach((l, k) => x.fillText(l, 40, y + 40 + k * 36));
    });
  } else if (page) {
    drawSlide(x, page);
  } else {
    x.fillStyle = U.ink; x.font = `800 52px ${F}`; x.fillText('會議室', 40, 70);
    x.fillStyle = U.mute; x.font = `500 30px ${F}`; x.fillText('目前沒有進行中的會議', 40, 136);
    if (last) { x.fillStyle = U.ink; x.font = `700 30px ${F}`; x.fillText('上一場：' + (wrapText(x, last.title, 820, 1)[0] || ''), 40, 220);
      x.font = `400 26px ${F}`; x.fillStyle = U.ink2; wrapText(x, last.minutes ? last.minutes.summary : `${last.msgs.length} 則發言`, 940, 5).forEach((l, k) => x.fillText(l, 40, 274 + k * 38)); }
    else { x.font = `400 26px ${F}`; x.fillStyle = U.ink2; x.fillText('在看板的「會議」按「發起會議」，代理人排程執行時會來這裡發言。', 40, 220); }
  }
  pj.tex.needsUpdate = true;
}

// Meeting rooms 2 & 3 and project offices: a table with chairs, a wall screen, door to the corridor.
function buildTableRoom(room, opt) {
  const { x0, y0, w, d } = room, g = new THREE.Group(), dx = x0 + w / 2, south = opt.door === 'S';
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 });
  const box = (sx, sy, sz, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, -z); g.add(o); return o; };
  roomFloor(g, x0, y0, x0 + w, y0 + d, opt.color);
  const doorY = south ? y0 : y0 + d, backY = south ? y0 + d : y0;
  wall(g, x0, y0, x0, y0 + d); wall(g, x0 + w, y0, x0 + w, y0 + d); wall(g, x0, backY, x0 + w, backY);
  wall(g, x0, doorY, dx - .6, doorY); wall(g, dx + .6, doorY, x0 + w, doorY);
  navRect(x0 + .3, y0 + .3, x0 + w - .3, y0 + d - .3); navRect(dx - .45, doorY - .6, dx + .45, doorY + .6);
  room.doors = [[dx, doorY]];
  const sign = textPlane(opt.sign, opt.signColor, Math.min(w - .6, 5), 1.1); sign.position.set(dx, .02, -(south ? y0 + .75 : y0 + d - .75)); g.add(sign);
  // table + chairs (people sit on both long sides, facing the table)
  const n = opt.seats || 6, per = Math.ceil(n / 2), tw = Math.max(2.2, per * .85), cy = y0 + d / 2 + (south ? .25 : -.25);
  const wood = M(T.table), dark = M(T.tableLeg), cloth = M(opt.color);
  box(tw, .06, 1.0, wood, dx, .74, cy); for (const sx of [-tw / 2 + .12, tw / 2 - .12]) box(.08, .72, .8, dark, dx + sx, .36, cy);
  navRect(dx - tw / 2 - .1, cy - .55, dx + tw / 2 + .1, cy + .55, false);
  const seats = [];
  for (let i = 0; i < n; i++) {
    const side = i < per ? 1 : -1, j = i < per ? i : i - per, cnt = i < per ? per : n - per;
    const sx = dx + (j - (cnt - 1) / 2) * .85, sy = cy + side * .95;
    seats.push({ id: room.id + ':seat' + i, type: 'SEAT', position: [sx, sy, 0], yaw_deg: side > 0 ? 180 : 0 });
    box(.46, .07, .46, cloth, sx, .45, sy); box(.46, .5, .06, cloth, sx, .72, sy + side * .23); box(.05, .42, .05, dark, sx, .22, sy);
  }
  // wall screen on the far wall, facing into the room
  const scr = panel(opt.seats ? 2.2 : 1.8, opt.seats ? 1.24 : 1.0, 768, 432, T.frame);
  scr.mesh.position.set(dx, 1.5, -(south ? y0 + d - .12 : y0 + .12)); if (!south) scr.mesh.rotation.y = Math.PI;
  scr.mesh.userData.screen = room.kind; scr.mesh.userData.roomId = room.id; g.add(scr.mesh);
  room.screen = scr; room.sig = ''; room.cap = n;
  room.anchors = { seats, door: { id: room.id + ':door', type: 'STAND', position: [dx, south ? y0 - .8 : y0 + d + .8, 0], yaw_deg: 0 } };
  room.group = g; scene.add(g);
}
// Which room a meeting is held in: biggest meetings first, each takes the smallest free room that seats everyone
// (B+ 15 人、中會議室 8 人、小會議室 6 人); if none fits it takes the biggest free room; with no room left it shares B+.
function assignMeetRooms() {
  meetAssign = new Map(); if (!floor) return;
  const rooms = [floor.meeting, ...(floor.smallMeets || [])];
  const size = q => (q.agenda && q.agenda.attendees || []).length;
  const open = lastMeetings.filter(q => q.open).sort((a, b) => size(b) - size(a) || b.lastTs - a.lastTs || (a.id < b.id ? -1 : 1));
  for (const r of rooms) r.meetingId = null;
  const free = [...rooms].sort((a, b) => (a.cap || 0) - (b.cap || 0));
  for (const q of open) {
    if (!free.length) break;
    const r = free.find(r => (r.cap || 0) >= size(q)) || free[free.length - 1];
    free.splice(free.indexOf(r), 1); meetAssign.set(q.id, r); r.meetingId = q.id;
  }
}
const meetRoomOf = id => (id && meetAssign.get(id)) || floor.meeting;
const meetKeyOf = g => g.meetMsg ? meetRoomOf(g.meetMsg.meeting_id).id : '';
const projKeyOf = g => { const a = actOf(g); return a.project_id && floor && floor.byProject && floor.byProject.has(a.project_id) ? a.project_id : ''; };
const projRoomOf = g => { const k = projKeyOf(g); return k ? floor.byProject.get(k) : null; };
// small meeting room screens (which meeting is on) and project office boards (goal, members, progress)
function drawRoomScreens() {
  if (!floor) return;
  for (const r of floor.rooms) {
    if (!r.screen) continue;
    const x = r.screen.ctx, W = 768, H = 432;
    if (r.kind === 'smallmeet') {
      const q = r.meetingId ? lastMeetings.find(m => m.id === r.meetingId) : null;
      const sig = JSON.stringify(q ? [q.id, q.title, q.msgs.length] : ['none']); if (sig === r.sig) continue; r.sig = sig;
      x.fillStyle = U.paper; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
      x.fillStyle = U.ink; x.font = `800 40px ${F}`; x.fillText(r.label, 30, 50);
      if (q) {
        x.fillStyle = U.warn; x.beginPath(); x.roundRect(30, 96, 130, 46, 23); x.fill(); x.fillStyle = U.onBrand; x.font = `800 26px ${F}`; x.fillText('會議中', 52, 120);
        x.fillStyle = U.ink; x.font = `800 38px ${F}`; wrapText(x, q.title, 700, 2).forEach((l, i) => x.fillText(l, 30, 196 + i * 50));
        const ag = q.agenda || {}; x.fillStyle = U.mute; x.font = `500 26px ${F}`;
        x.fillText(`主持 ${ag.host ? partyName(ag.host) : '—'} · 與會 ${(ag.attendees || []).length} 人 · 發言 ${q.msgs.length} 則`, 30, 330);
      } else { x.fillStyle = U.mute; x.font = `600 30px ${F}`; x.fillText('目前沒有會議', 30, 200); }
    } else if (r.kind === 'project') {
      const pj = lastProjects.find(q => q.id === r.pid);
      const sig = JSON.stringify(pj || ['none']); if (sig === r.sig) continue; r.sig = sig;
      x.fillStyle = U.projPaper; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
      x.fillStyle = U.proj; x.fillRect(0, 0, W, 64); x.fillStyle = U.onBrand; x.font = `800 32px ${F}`; x.fillText('專案 · ' + (wrapText(x, pj ? pj.title : '', 560, 1)[0] || ''), 24, 34);
      if (pj) {
        x.fillStyle = U.projInk; x.font = `500 24px ${F}`; wrapText(x, pj.goal || '', 720, 3).forEach((l, i) => x.fillText(l, 24, 104 + i * 34));
        x.fillStyle = U.mute; x.font = `600 24px ${F}`; x.fillText(`負責人 ${pj.lead} · 成員 ${pj.members.length} 人${pj.openMeetings ? ` · 進行中會議 ${pj.openMeetings}` : ''}`, 24, 230);
        x.font = `500 22px ${F}`; wrapText(x, pj.members.join('、'), 720, 1).forEach(l => x.fillText(l, 24, 268));
        const frac = pj.total ? pj.done / pj.total : 0;
        x.fillStyle = U.projTrack; x.beginPath(); x.roundRect(24, 320, 720, 28, 14); x.fill();
        x.fillStyle = U.proj; x.beginPath(); x.roundRect(24, 320, Math.max(28, 720 * frac), 28, 14); x.fill();
        x.fillStyle = U.projInk; x.font = `700 24px ${F}`; x.fillText(pj.total ? `指令完成 ${pj.done} / ${pj.total}` : '還沒有指令', 24, 384);
      }
    }
    r.screen.tex.needsUpdate = true;
  }
}

function clearFloor() {
  if (!floor) return;
  for (const r of floor.rooms) { if (r.group) scene.remove(r.group); (r.extra || []).forEach(o => scene.remove(o)); }
  projSig = '';
  (floor.extra || []).forEach(o => scene.remove(o));
  nav.walk.clear(); floor = null;
}

// Lay out (2026-11-29 2.5D 緊湊樓層，三排兩條走廊)：
//   南排：團隊辦公室＋共用座位（門朝北）；走廊一
//   中排：西端通道、B+ 大會議室 15 人、中會議室 8 人、小會議室 6 人（門朝南）；走廊二
//   北排：茶水間、休憩區、錄課棚（門朝南）
//   進行中的專案各一間專案辦公室，放在中排或北排比較短的那一排。
function buildFloor(teams, needShared, projects = []) {
  clearFloor();
  const OD = 5.6, CORR = 2, MD = 6, GAP = .4, PASS = 1.6, rooms = [];
  const south = [];
  // 共用座位（老師 2026-11-06 指令 C202611061254343wir）：緊鄰 NCUT_PJ 辦公室（沒有 NCUT_PJ 就接在最後一間團隊辦公室後面）
  const sharedRoom = needShared ? { id: 'office:__shared', kind: 'office', team: '__shared', label: '共用座位', color: css('--muted') || U.mute, cols: colsFor(needShared), d: OD, doorSide: 'N' } : null;
  const pjAt = teams.findIndex(t => String(t.key).toLowerCase() === 'ncut_pj'), sharedAfter = pjAt >= 0 ? pjAt : teams.length - 1;
  teams.forEach((t, i) => {
    south.push({ id: 'office:' + t.key, kind: 'office', team: t.key, label: t.label, color: t.color, cols: colsFor(t.count), d: OD, doorSide: 'N' });
    if (sharedRoom && i === sharedAfter) south.push(sharedRoom);
  });
  if (sharedRoom && !teams.length) south.push(sharedRoom);
  for (const r of south) r.w = officeW(r.cols);
  const mid = [{ id: 'meet', kind: 'meeting', w: 8, d: 6 }, { id: 'meet2', kind: 'smallmeet', label: '中會議室', seats: 8, w: 6.5, d: 6 }, { id: 'meet3', kind: 'smallmeet', label: '小會議室', seats: 6, w: 5.5, d: 6 }];
  const north = [{ id: 'pantry', kind: 'pantry', w: 8, d: 6 }, ...(lib.loungeScene ? [{ id: 'lounge', kind: 'lounge', w: 10, d: 8 }] : []), { id: 'studio', kind: 'studio', w: 6, d: 6 }];
  const rowW = list => list.reduce((s, r) => s + r.w, 0) + GAP * Math.max(0, list.length - 1);
  for (const pj of projects) { const r = { id: 'proj:' + pj.id, kind: 'project', pid: pj.id, label: pj.title, w: 6, d: 6 };   // 進行中的專案各一間
    (PASS + GAP + rowW(mid) <= rowW(north) ? mid : north).push(r); }
  const W = Math.max(rowW(south), PASS + GAP + rowW(mid), rowW(north), 12);
  const yM = OD + CORR, yN = yM + MD + CORR, ND = Math.max(6, ...north.map(r => r.d));
  const place = (list, x, y) => { for (const r of list) { r.x0 = x; r.y0 = y; x += r.w + GAP; rooms.push(r); } return x - GAP; };
  place(south, (W - rowW(south)) / 2, 0);
  const midEnd = place(mid, PASS + GAP, yM);
  place(north, (W - rowW(north)) / 2, yN); for (const r of north) r.northEdge = true;
  floor = { rooms, W, D: yN + ND, extra: [], screens: new Map(), devices: new Map(), walls: [] }; cutSig = null;
  // base floor + corridors (two east–west corridors joined by a passage at the west end, and at the east end when there is room)
  const base = new THREE.Group(), walk = [[0, OD, W, yM], [0, yM + MD, W, yN], [0, yM, PASS, yM + MD]];
  if (W - midEnd > 1.4) walk.push([midEnd + GAP, yM, W, yM + MD]);
  if (!T.scene) floorPlane(base, -1, -1, W + 1, floor.D + 1, T.ground ? new THREE.Color(T.ground) : new THREE.Color(bgColor()).offsetHSL(0, 0, -.06));
  for (const [x0, y0, x1, y1] of walk) {
    if (T.floor) floorPatch(base, T.floor.corridor, x0, y0, x1, y1, -.003); else floorPlane(base, x0, y0, x1, y1, new THREE.Color(T.corridor), 1, .001);
    navRect(x0 + .3, y0 + .3, x1 - .3, y1 - .3);
  }
  for (const [x0, , x1] of walk.slice(2)) navRect(x0 + .3, OD + .3, x1 - .3, yN - .3);   // 通道接上兩條走廊
  scene.add(base); floor.extra.push(base);
  for (const r of rooms) {
    wallCtx = [r.x0 + r.w / 2, r.y0 + r.d / 2];
    r.kind === 'meeting' ? buildMeeting(r) : r.kind === 'pantry' ? buildPantry(r) : r.kind === 'studio' ? buildStudio(r) : r.kind === 'lounge' ? buildLounge(r)
      : r.kind === 'smallmeet' ? buildTableRoom(r, { door: 'S', color: T.rooms.meet, sign: `${r.label}（${r.seats} 人）`, signColor: T.rooms.meetSign || T.rooms.meet, seats: r.seats })
      : r.kind === 'project' ? buildTableRoom(r, { door: 'S', color: T.rooms.project, sign: '專案：' + r.label, signColor: T.rooms.projectSign || T.rooms.project, seats: 8 }) : buildOffice(r);
  }
  wallCtx = null;
  for (const r of rooms) roomOutline(r, roomColor(r));
  // 場景風格：外面的環境（海上平台、庭園…）與每個門口的門框
  if (T.scene && SCENES[T.scene]) { const env = SCENES[T.scene]({ W, D: floor.D, rooms, corr: [[OD, yM], [yM + MD, yN]] }); scene.add(env.group); floor.extra.push(env.group); floor.envTick = env.tick;
    for (const r of rooms) for (const [dx, dy] of r.doors || []) doorFrame(env.group, T.scene, dx, dy, roomColor(r) || U.mute); }
  // corridor waypoints for patrols
  floor.corridor = [[.15, OD], [.5, OD], [.85, OD], [.85, yM + MD], [.5, yM + MD], [.15, yM + MD]].map(([f, y], i) => ({ id: 'corr' + i, type: 'STAND', position: [W * f, y + CORR / 2, 0], yaw_deg: 0 }));
  floor.byTeam = new Map(rooms.filter(r => r.kind === 'office').map(r => [r.team, r]));
  floor.meeting = rooms.find(r => r.kind === 'meeting'); floor.pantry = rooms.find(r => r.kind === 'pantry'); floor.studio = rooms.find(r => r.kind === 'studio');
  floor.lounge = rooms.find(r => r.kind === 'lounge');
  floor.smallMeets = rooms.filter(r => r.kind === 'smallmeet'); floor.byProject = new Map(rooms.filter(r => r.kind === 'project').map(r => [r.pid, r]));
  drawProjector(); fit();
}

// ---------- people ----------
const SKIN = 0xf0c8a4, PANTS = 0x2d3640;
const EYES = 0x1b1d26, BROWS = 0x3a2a22, MOUTH = 0x8a3b36, SHOES = 0x1d2127;
// A low-poly person. `look` (config.agents[].look) sets hair colour/style, clothes, skin and accessories.
// Optional look fields (all have defaults, so old configs still work):
//   pants 褲子、shoes 鞋子、eyes 眼睛、brows 眉毛（預設髮色）顏色；glasses 眼鏡、badge 識別證（true 或顏色）；height 身高倍率（0.85～1.15，預設 1）。
// Face, legs and blinking follow the 2026-11-03 meeting M202611031429y54f (plan B, command C20261103165839m9c0).
// 2026-11-29 老師選 A+B 卡通風格：Q 版比例（頭放大 1.6 倍、身體與腿變短）、卡通著色（三階明暗）、深色描邊、大眼睛加亮點與腮紅。
const TOON_RAMP = (() => { const t = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
const OUTLINE_C = 0x241f2b, OUTLINE_T = .016, HEAD_S = 1.6, HIP_Y = .36;
// 描邊：背面朝外推一點的外殼（inverted hull）；方塊改用放大，避免邊角裂開
function outlineMat() {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { color: { value: new THREE.Color(OUTLINE_C) }, opacity: { value: 1 }, thick: { value: OUTLINE_T } },
    vertexShader: 'uniform float thick; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * thick, 1.0); }',
    fragmentShader: 'uniform vec3 color; uniform float opacity; void main() { gl_FragColor = vec4(color, opacity); }' });
}
function addOutlines(root, om) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.noOutline) list.push(o); });
  for (const o of list) {
    const geo = o.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere(); if (geo.boundingSphere.radius < .04) continue;
    const hull = new THREE.Mesh(geo, om); hull.userData.noOutline = true; hull.raycast = () => {};
    if (geo.type === 'BoxGeometry') { const p = geo.parameters, t = OUTLINE_T * 2; hull.scale.set(1 + t / p.width, 1 + t / p.height, 1 + t / p.depth); hull.material = om.boxVariant; }
    o.add(hull);
  }
}
function makePerson(color, look = {}) {
  const g = new THREE.Group(), mats = [];
  const mat = (c, r = .7) => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: TOON_RAMP }); mats.push(m); return m; };
  const shirt = mat(look.shirt || color, .6), skin = mat(look.skin || SKIN), pants = mat(look.pants || PANTS, .8);
  const hips = new THREE.Group(); hips.position.y = HIP_Y; g.add(hips);
  // two short legs: hip pivot → thigh → knee pivot → shin + shoe, so they swing when walking and bend when seated
  const shoe = mat(look.shoes || SHOES, .5);
  const leg = side => { const hp = new THREE.Group(); hp.position.x = side * .075; hips.add(hp);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(.12, .17, .15), pants); thigh.position.y = -.085; hp.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -.17; hp.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(.11, .14, .14), pants); shin.position.y = -.07; knee.add(shin);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(.13, .06, .2), shoe); sh.position.set(0, -.16, -.03); knee.add(sh);
    hp.userData.knee = knee; return hp; };
  const legL = leg(-1), legR = leg(1);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .16, 4, 14), shirt); torso.position.y = .58; g.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .055, .06, 10), skin); neck.position.y = .85; neck.userData.noOutline = true; g.add(neck);
  // the head is modelled at the old size and scaled up, so hair styles and glasses keep fitting
  const head = new THREE.Group(); head.position.y = 1.04; head.scale.setScalar(HEAD_S); g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(.15, 20, 16), skin));
  // face (looks toward -z): big oval eyes with a highlight (blink = scale.y), brows, a small smile, blush
  const eyeM = mat(look.eyes || EYES, .3), browM = mat(look.brows || look.hair || BROWS, .8), shine = new THREE.MeshBasicMaterial({ color: 0xffffff }); mats.push(shine);
  const eyes = [-1, 1].map(sx => { const e = new THREE.Group(); e.position.set(sx * .056, .0, -.136); head.add(e);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 10), eyeM); ball.scale.set(.82, 1.25, .45); e.add(ball);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(.0095, 8, 6), shine); hi.position.set(sx * .008 + .007, .014, -.012); e.add(hi);
    e.userData.noOutline = true; ball.userData.noOutline = hi.userData.noOutline = true; return e; });
  for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.046, .011, .011), browM); b.position.set(sx * .056, .058, -.14); b.rotation.z = -sx * .14; head.add(b);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(.02, 10, 8), mat(0xf29a9a, .9)); blush.scale.set(1.2, .6, .3); blush.position.set(sx * .092, -.036, -.118); head.add(blush); }
  if (!(look.extra || []).includes('mask')) { const mo = new THREE.Mesh(new THREE.TorusGeometry(.019, .006, 6, 12, Math.PI), mat(MOUTH, .6)); mo.position.set(0, -.058, -.145); mo.rotation.z = Math.PI; head.add(mo); }
  const arm = side => { const pv = new THREE.Group(); pv.position.set(side * .215, .76, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(.05, .15, 3, 8), shirt); m.position.y = -.12; pv.add(m);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), skin); hand.position.y = -.25; pv.add(hand); g.add(pv); return pv; };
  const armL = arm(-1), armR = arm(1);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.34, .42, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .02; ring.userData.noOutline = true; g.add(ring);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.045, .04, .1, 10), mat(0xffffff)); cup.position.set(0, -.27, -.03); cup.visible = false; armR.add(cup);
  dress({ g, head, torso, mat }, look);
  const om = outlineMat(); om.boxVariant = outlineMat(); om.boxVariant.uniforms.thick.value = 0; mats.push(om, om.boxVariant);
  addOutlines(g, om);
  const height = Math.min(1.15, Math.max(.85, Number(look.height) || 1)); g.scale.setScalar(height);
  return { g, hips, torso, head, armL, armR, legL, legR, eyes, height, ring, cup, mats };
}
// Blink about every 4 s (offset per person); called every frame from animate().
function blink(p, t, ph) { if (!p.eyes) return; const s = (t + ph * 3) % 4.2 < .13 ? .1 : 1; for (const e of p.eyes) e.scale.y = s; }
// Legs swing opposite to the arms while walking (the trailing knee bends); knees bend 90° when seated.
function poseLegs(p, swing, seated) {
  if (!p.legL) return;
  p.legL.rotation.x = -swing; p.legR.rotation.x = swing;
  const k = seated ? -Math.PI / 2 : -Math.abs(swing) * .6;
  p.legL.userData.knee.rotation.x = seated || swing > 0 ? k : 0;
  p.legR.userData.knee.rotation.x = seated || swing < 0 ? k : 0;
}
// Hair and accessories. The face looks toward -z.
function dress({ g, head, torso, mat }, look) {
  const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const style = look.style || 'short', extra = new Set(look.extra || []);
  if (look.hair) {
    const hair = mat(look.hair, .85);
    // cap: upper part of a slightly larger sphere, tipped back so the forehead stays visible
    const cap = add(head, new THREE.SphereGeometry(.162, 18, 10, 0, Math.PI * 2, 0, Math.PI * .55), hair, 0, .012, .012, .38);
    if (style === 'spiky') for (const [x, y, z, rx, rz] of [[0, .14, .04, -.5, 0], [-.08, .12, .05, -.4, .55], [.08, .12, .05, -.4, -.55], [-.04, .1, .12, -1.1, .3], [.04, .1, .12, -1.1, -.3], [0, .13, -.06, .35, 0], [-.11, .05, .06, -.3, 1.1], [.11, .05, .06, -.3, -1.1]])
      add(head, new THREE.ConeGeometry(.06, .19, 6), hair, x * 1.25, y * 1.1, z * 1.2, -rx * 1.15, 0, rz * 1.15);
    if (style === 'long') add(head, new THREE.CapsuleGeometry(.12, .3, 3, 10), hair, 0, -.18, .07, -.12);
    if (style === 'ponytail') { add(head, new THREE.SphereGeometry(.05, 8, 6), hair, 0, .13, .1); for (const rz of [-.5, 0, .5]) add(head, new THREE.ConeGeometry(.035, .14, 5), hair, Math.sin(rz) * .05, .2, .13, -.6, 0, rz); }
    if (style === 'lowtail') add(head, new THREE.CapsuleGeometry(.03, .26, 3, 6), hair, 0, -.2, .16, .15);
    if (style === 'twintail') for (const sx of [-1, 1]) add(head, new THREE.CapsuleGeometry(.035, .26, 3, 6), hair, sx * .07, -.22, .15, .2);
    if (style === 'bun') add(head, new THREE.SphereGeometry(.07, 10, 8), hair, 0, .12, .11);
    cap.userData.hair = true;
  }
  if (extra.has('headband') || extra.has('hairband')) {
    const band = extra.has('hairband') ? mat(0xc8323c, .6) : mat(0x283a5c, .6);
    add(head, new THREE.TorusGeometry(.158, .016, 6, 24), band, 0, .055, 0, Math.PI / 2 + .18);
    if (extra.has('headband')) add(head, new THREE.BoxGeometry(.11, .045, .012), mat(0xc9d1d9, .3), 0, .07, -.152, -.18);
  }
  if (extra.has('mask')) add(head, new THREE.SphereGeometry(.158, 16, 8, Math.PI * 1.1, Math.PI * .8, Math.PI * .47, Math.PI * .33), mat(0x1f2a3d, .8), 0, 0, 0);
  if (extra.has('vest')) add(g, new THREE.CapsuleGeometry(.185, .14, 4, 12), mat(0x5d6b3c, .8), 0, .6, 0);
  if (extra.has('cape')) add(g, new THREE.BoxGeometry(.42, .5, .03), mat(look.capeColor || 0xf2f2ee, .8), 0, .56, .19, -.08);
  if (extra.has('cloak')) { const cl = mat(0x16171d, .8); add(g, new THREE.CylinderGeometry(.2, .27, .6, 12), cl, 0, .5, 0);
    for (const [x, y, z] of [[.12, .62, .19], [-.15, .42, .21], [.17, .38, -.19], [-.1, .66, -.2]]) add(g, new THREE.SphereGeometry(.05, 8, 6), mat(0xc0282d, .7), x, y, z).scale.set(1.4, .8, .4); }
  if (look.glasses) { const gm = mat(typeof look.glasses === 'string' ? look.glasses : 0x2b2f38, .3);
    for (const sx of [-1, 1]) add(head, new THREE.TorusGeometry(.034, .006, 6, 16), gm, sx * .05, .03, -.158);
    add(head, new THREE.BoxGeometry(.034, .006, .006), gm, 0, .035, -.16); }
  if (look.badge) { add(g, new THREE.BoxGeometry(.07, .09, .012), mat(0xf6f7f9, .4), .085, .64, -.17);
    add(g, new THREE.BoxGeometry(.07, .022, .014), mat(typeof look.badge === 'string' ? look.badge : 0x3a6fd8, .5), .085, .675, -.171); }
  if (extra.has('gourd')) { const gd = mat(0xb68a5a, .7); add(g, new THREE.SphereGeometry(.12, 12, 10), gd, .04, .5, .21); add(g, new THREE.SphereGeometry(.08, 12, 10), gd, -.02, .7, .21); }
}
function setFaded(p, faded) { for (const m of p.mats) { m.transparent = faded; m.depthWrite = !faded; if (m.uniforms) m.uniforms.opacity.value = faded ? .42 : 1; else m.opacity = faded ? .42 : 1; } p.ring.visible = !faded; }

// Compact name tag: team-coloured pill with a state dot and the short name. Details live in the panel.
function makeLabel() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  spr.renderOrder = 10; spr.center.set(.5, 0);
  let sig = '';
  function set(d) {
    const s = JSON.stringify([d.name, d.teamColor, d.stateColor, d.faded]); if (s === sig) return; sig = s;
    ctx.clearRect(0, 0, 256, 64);
    const F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
    ctx.font = `700 30px ${F}`;
    let name = d.name; while (name.length > 1 && ctx.measureText(name).width > 180) name = name.slice(0, -1);
    if (name !== d.name) name += '…';
    const w = Math.min(248, ctx.measureText(name).width + 62), x0 = (256 - w) / 2; out.frac = w / 256;
    ctx.globalAlpha = d.faded ? .55 : 1;
    ctx.fillStyle = d.teamColor; ctx.beginPath(); ctx.roundRect(x0, 6, w, 46, 23); ctx.fill();
    ctx.beginPath(); ctx.moveTo(122, 51); ctx.lineTo(128, 60); ctx.lineTo(134, 51); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x0 + 24, 29, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = d.stateColor; ctx.beginPath(); ctx.arc(x0 + 24, 29, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b141c'; ctx.textBaseline = 'middle'; ctx.fillText(name, x0 + 44, 30);
    ctx.globalAlpha = 1; tex.needsUpdate = true;
  }
  const out = { spr, set, frac: .5 }; return out;
}
// Speech bubble (screen-space, like the name tag) for short lines: greetings, device sounds, what someone is doing.
function makeBubble() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  spr.renderOrder = 11; spr.center.set(.5, 0); spr.visible = false;
  const b = { spr, until: 0, text: '' };
  b.say = (text, sec, now) => {
    b.until = now + sec; spr.visible = true; if (text === b.text) return; b.text = text;
    ctx.clearRect(0, 0, 512, 96); ctx.font = `700 34px ${F}`;
    let t = String(text); while (t.length > 1 && ctx.measureText(t).width > 440) t = t.slice(0, -1);
    if (t !== String(text)) t += '…';
    const w = Math.min(500, ctx.measureText(t).width + 44), x0 = (512 - w) / 2;
    ctx.fillStyle = T.bubble.bg; ctx.strokeStyle = T.bubble.line; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x0, 4, w, 70, 22); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(244, 72); ctx.lineTo(256, 90); ctx.lineTo(268, 72); ctx.fill();
    ctx.fillStyle = T.bubble.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 256, 40);
    tex.needsUpdate = true;
  };
  return b;
}

// ---------- agents ----------
const agents = new Map();   // key -> agent
const deskOf = new Map();   // key -> seat anchor (reassigned when the floor is rebuilt)
const held = new Map();     // anchor id -> key
let lastGroups = [], lastOpts = { fresh: new Set(), active: true }, firstPlacement = true;

const nickOf = g => g.nick || g.account.split('@')[0];
const partyName = q => window.cloudlogBridge && window.cloudlogBridge.name ? window.cloudlogBridge.name(q) : (q && (q.name || String(q.account || '').split('@')[0])) || '—';
function colorOf(g) { const m = /var\((--[\w-]+)\)/.exec(g.team ? g.team.hue : ''); return css(m ? m[1] : '--t5') || '#888'; }
const homeOf = g => floor.byTeam.get(OFFICE_TEAMS.includes(g.teamKey) ? g.teamKey : '__shared') || floor.rooms.find(r => r.kind === 'office');
function release(key) { for (const [id, k] of held) if (k === key) held.delete(id); }
function claim(key, list) { for (const a of list) { const h = held.get(a.id); if (!h || h === key) { held.set(a.id, key); return a; } } return null; }
function deskFor(ag) {
  if (!deskOf.has(ag.key)) {
    const seats = homeOf(ag.group).anchors.seats, used = new Set([...deskOf.values()].map(a => a.id));
    deskOf.set(ag.key, seats.find(s => !used.has(s.id)) || jitter(seats[0], ag.key, .9));
  }
  return deskOf.get(ag.key);
}
function jitter(a, key, r = .45) {
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0;
  const ang = (Math.abs(h) % 360) * Math.PI / 180;
  const [sx, sz] = snap(a.position[0] + Math.cos(ang) * r, -(a.position[1] + Math.sin(ang) * r));
  return { ...a, id: a.id + '~', position: [sx, -sz, 0], shared: true };
}
function targetFor(ag) {
  const k = ag.key, home = homeOf(ag.group), meet = floor.meeting.anchors; release(k);
  switch (ag.mode) {
    case 'meet': { const mr = meetRoomOf(ag.group.meetMsg && ag.group.meetMsg.meeting_id).anchors; return claim(k, mr.seats) || jitter(mr.door, k, .8); }
    case 'present': return claim(k, meet.stands) || claim(k, home.anchors.board) || deskFor(ag);
    case 'call': return deskFor(ag);   // 電話亭移除後，通話就在座位上講
    case 'record': { const st = floor.studio && floor.studio.anchors; return st ? claim(k, st.spots) || jitter(st.door, k, .8) : deskFor(ag); }
    case 'patrol': {
      const route = [home.anchors.board[0], home.anchors.water[0], home.anchors.door, ...floor.corridor, meet.door, home.anchors.door];
      return jitter(route[ag.step++ % route.length], k + ag.step, .35);
    }
    case 'rest': {   // rests at the desk; now and then a trip to the pantry (sometimes a chat at the table), then back
      const pt = floor.pantry && floor.pantry.anchors;
      if (!pt) return jitter(home.anchors.water[0], k, .6);
      if (ag.restPhase === 'desk') {
        const lg = floor.lounge && floor.lounge.anchors;
        if (lg && Math.random() < .4) {   // 四成去休憩區：坐沙發、懶骨頭，或打撞球、手足球
          const spot = claim(k, [...lg.seats, ...lg.games].sort(() => Math.random() - .5));
          if (spot) { ag.restPhase = spot.type === 'SEAT' ? 'lounge' : 'game'; ag.activity = LOUNGE_ZH[spot.use] || '在休憩區休息'; return spot; }
        }
        const pick = [...pt.devices].sort(() => Math.random() - .5);
        const d = claim(k, pick) || jitter(pick[0], k, .5);
        ag.restPhase = 'device'; ag.device = d; ag.activity = USE_ZH[d.use] || '使用設備'; return d;
      }
      if (ag.restPhase === 'device') {
        const prev = ag.device && ag.device.use;
        ag.activity = prev === 'microwave' ? '吃便當' : prev === 'vending' || prev === 'fridge' ? '喝飲料' : '喝咖啡';
        const s = Math.random() < .3 && claim(k, [...pt.seats].sort(() => Math.random() - .5));
        if (s) { ag.restPhase = 'chat'; ag.activity += '聊天'; return s; }
      } else if (ag.restPhase !== 'lounge' && ag.restPhase !== 'game') ag.activity = '';   // just started resting: stay at the desk first, so not everyone heads to the pantry at once
      ag.restPhase = 'desk'; return deskFor(ag);
    }
    default: { const pr = ag.mode === 'work' && projRoomOf(ag.group); return pr ? claim(k, pr.anchors.seats) || jitter(pr.anchors.door, k, .8) : deskFor(ag); }
  }
}
function placeAt(ag, a) { const p = B2T(a.position); ag.p.g.position.set(p.x, 0, p.z); ag.path = []; arrive(ag, a); }
function goTo(ag, a) { ag.target = a; ag.seated = false; const p = B2T(a.position), cur = ag.p.g.position; ag.path = astar(cur.x, cur.z, p.x, p.z).slice(1); ag.walking = true; }
function arrive(ag, a) {
  ag.walking = false; ag.target = a;
  ag.p.g.rotation.y = (a.yaw_deg || 0) * Math.PI / 180;
  ag.seated = a.type === 'SEAT' && !a.shared;
  const p = B2T(a.position); ag.p.g.position.x = p.x; ag.p.g.position.z = p.z;
  if (ag.ov) { const s = ag.ov.steps[ag.ov.i]; ag.wait = s.hold; if (s.say) say(ag, s.say, Math.min(s.hold, 4)); return; }
  ag.wait = ag.mode === 'patrol' ? 2.5 + Math.random() * 2 : ag.mode === 'rest' ? (ag.restPhase === 'device' ? 6 + Math.random() * 3 : ag.restPhase === 'chat' ? 20 + Math.random() * 15
    : ag.restPhase === 'lounge' || ag.restPhase === 'game' ? 25 + Math.random() * 25 : 40 + Math.random() * 110) : Infinity;
}

// ---------- viewer-driven actions (local only: nothing is written to Drive) ----------
const ACTIONS = [
  ['wave', '打招呼'], ['stretch', '伸懶腰'], ['pantry', '去茶水間'], ['lounge', '去休憩區'], ['meet', '去會議室'],
  ['board', '到白板前'], ['studio', '去錄課棚'], ['stand', '站著工作'], ['patrol', '巡一圈'], ['desk', '回座位工作']
];
const ACT_NAME = Object.fromEntries(ACTIONS);
const now = () => clock.elapsedTime;
function say(ag, text, sec = 3) { ag.bubble.say(text, sec, now()); }
function devSay(dev, text, sec = 2.5) {
  if (!dev.bubble) { dev.bubble = makeBubble(); scene.add(dev.bubble.spr); (dev.room.extra || (dev.room.extra = [])).push(dev.bubble.spr);
    dev.bubble.spr.position.set(dev.pos.x, dev.tag.position.y + .25, dev.pos.z); }
  dev.bubble.say(text, sec, now());
}
function deviceStep(ag, dev) {
  const spot = claim(ag.key, [dev.anchor]) || jitter(dev.anchor, ag.key, .5);
  return dev.use === 'studio' ? { to: spot, anim: 'record', hold: 12, device: dev, say: '開始錄音' }
    : { to: spot, anim: 'use', hold: 7, device: dev, say: USE_ZH[dev.use] || '使用設備' };
}
function planFor(ag, kind, dev) {
  const k = ag.key, home = homeOf(ag.group), meet = floor.meeting.anchors, pt = floor.pantry && floor.pantry.anchors;
  release(k);
  switch (kind) {
    case 'wave': return [{ anim: 'wave', hold: 3.5, say: '嗨！' }];
    case 'stretch': return [{ anim: 'stretch', hold: 3, say: '伸個懶腰～' }];
    case 'device': return [deviceStep(ag, dev)];
    case 'pantry': {
      const free = [...floor.devices.values()].filter(d => d.room === floor.pantry && !held.has(d.id) && d.runUntil <= now());
      const d = free[Math.floor(Math.random() * free.length)] || [...floor.devices.values()].find(d => d.room === floor.pantry);
      const steps = d ? [deviceStep(ag, d)] : [];
      if (pt) steps.push({ to: claim(k, [...pt.seats].sort(() => Math.random() - .5)) || jitter(pt.door, k, .8), anim: 'sip', hold: 16, say: '休息一下' });
      return steps;
    }
    case 'lounge': { const lg = floor.lounge && floor.lounge.anchors; if (!lg) return [];
      const spot = claim(k, [...lg.seats, ...lg.games].sort(() => Math.random() - .5)) || jitter(lg.door, k, .8);
      return [{ to: spot, anim: spot.type === 'SEAT' ? 'relax' : 'use', hold: 20, say: LOUNGE_ZH[spot.use] || '休息一下' }]; }
    case 'meet': return [{ to: claim(k, meet.seats) || jitter(meet.door, k, .8), anim: 'meet', hold: 25, say: '來開會' }];
    case 'board': return [{ to: claim(k, home.anchors.board) || jitter(home.anchors.board[0], k, .5), anim: 'present', hold: 15, say: '我來說明一下' }];
    case 'patrol': return [home.anchors.water[0], home.anchors.door, ...floor.corridor, home.anchors.door]
      .map((a, i) => ({ to: jitter(a, k + i, .35), anim: 'patrol', hold: 1.8 }));
    case 'desk': return [{ to: deskFor(ag), anim: 'work', hold: 40, say: '回來工作' }];
    case 'stand': return [{ to: deskFor(ag), anim: 'work', hold: 45, stand: true, say: '站著工作' }];
    case 'call': return [{ to: deskFor(ag), anim: 'call', hold: 20, say: '視訊通話中' }];
    case 'studio': { const st = floor.studio && floor.studio.anchors; if (!st) return [];
      return [{ to: claim(k, st.spots) || jitter(st.door, k, .8), anim: 'record', hold: 20, say: '開始錄製' }]; }
  }
  return [];
}
function command(key, kind, dev) {
  const ag = agents.get(key); if (!ag || !floor) return;
  const steps = planFor(ag, kind, dev); if (!steps.length) return;
  ag.ov = { kind, steps, i: 0, label: kind === 'device' ? '去用' + dev.info.name : ACT_NAME[kind] };
  setFaded(ag.p, false); runStep(ag);
}
function runStep(ag) {
  const s = ag.ov.steps[ag.ov.i];
  if (s.to) goTo(ag, s.to);
  else { ag.walking = false; ag.path = []; ag.wait = s.hold; if (s.say) say(ag, s.say, s.hold); }
}
function nextStep(ag) {
  const s = ag.ov.steps[ag.ov.i];
  if (s.device && s.device.info.done) devSay(s.device, s.device.info.done);
  if (++ag.ov.i < ag.ov.steps.length) runStep(ag); else endOverride(ag);
}
function endOverride(ag) {
  if (!ag.ov) return;
  ag.ov = null; ag.restPhase = null; release(ag.key); setFaded(ag.p, ag.mode === 'idle'); goTo(ag, targetFor(ag));
}
function runDevice(dev) { dev.runUntil = now() + RUN_SEC; dev.doneSaid = false; devSay(dev, dev.info.run + '…', 2); }
function deviceUser(dev) {
  for (const ag of agents.values()) {
    const s = ag.ov && ag.ov.steps[ag.ov.i];
    if (s && s.device === dev && !ag.walking) return ag;
    if (!ag.ov && ag.mode === 'rest' && ag.restPhase === 'device' && !ag.walking && ag.device && ag.device.id.replace(/~$/, '') === dev.id) return ag;
  }
  return null;
}

function upsert(g, i) {
  let ag = agents.get(g.key);
  const mode = classify(g), color = colorOf(g);
  if (!ag) {
    const p = makePerson(new THREE.Color(color), g.look || {}); p.g.userData.key = g.key;
    const label = makeLabel(), bubble = makeBubble();
    ag = { key: g.key, group: g, p, label, bubble, mode, step: i, path: [], walking: false, wait: Infinity, phase: Math.random() * 6, seated: false, ov: null };
    scene.add(p.g); scene.add(label.spr); scene.add(bubble.spr); agents.set(g.key, ag);
    if (firstPlacement) placeAt(ag, targetFor(ag));
    else { const d = B2T(homeOf(g).anchors.door.position); p.g.position.set(d.x, 0, d.z); goTo(ag, targetFor(ag)); }
  } else { ag.group = g; const pk = projKeyOf(g);
    if (ag.mode !== mode || (mode === 'work' && pk !== ag.projKey) || (mode === 'meet' && meetKeyOf(g) !== ag.meetKey)) { ag.mode = mode; if (!ag.ov) goTo(ag, targetFor(ag)); } }   // a viewer action finishes first
  ag.projKey = projKeyOf(g); ag.meetKey = meetKeyOf(g);
  ag.mode = mode; ag.group = g;
  if (!(g.look && g.look.shirt)) ag.p.mats[0].color.set(color);
  ag.p.ring.material.color.set(color);
  setFaded(ag.p, mode === 'idle' && !ag.ov); ag.p.cup.visible = mode === 'rest';
  const topic = mode === 'meet' && g.meetMsg ? '說：' + g.meetMsg.content : mode === 'rest' && ag.activity ? ag.activity : actOf(g).topic;
  ag.label.set({ team: g.team ? g.team.label : '—', teamColor: color, name: nickOf(g), state: STATES[mode].label,
    stateColor: css(STATES[mode].tok) || '#ccc', topic, faded: mode === 'idle' });
  const desk = deskFor(ag), scr = floor.screens.get(desk.id); if (scr) scr.agent = ag;
}
function relabelAll() { if (lib) update(lastGroups, lastOpts); }

function update(groups, opts = {}) {
  lastGroups = groups; lastOpts = { fresh: opts.fresh || new Set(), active: opts.active !== false }; lastMeetings = opts.meetings || lastMeetings; lastProjects = opts.projects || lastProjects;
  if (!lib) return;
  // which offices are needed: the configured teams always get a room; everyone else shares one
  const counts = new Map(); let shared = 0;
  for (const g of groups) { if (OFFICE_TEAMS.includes(g.teamKey)) counts.set(g.teamKey, (counts.get(g.teamKey) || 0) + 1); else shared++; }
  const teams = OFFICE_TEAMS.map(k => {
    const g = groups.find(x => x.teamKey === k);
    return { key: k, label: g && g.team ? g.team.label : k.toUpperCase(), color: g ? colorOf(g) : (css('--muted') || '#888'), count: counts.get(k) || 0 };
  });
  const sig = JSON.stringify([teams.map(t => [t.key, colsFor(t.count), t.color, t.label]), shared ? colsFor(shared) : 0, css('--office-bg'), themeName, lastProjects.map(x => [x.id, x.title])]);
  if (sig !== layoutSig) {
    layoutSig = sig;
    for (const ag of agents.values()) { scene.remove(ag.p.g); scene.remove(ag.label.spr); scene.remove(ag.bubble.spr); }
    closeMenu();
    agents.clear(); deskOf.clear(); held.clear(); firstPlacement = true;
    buildFloor(teams, shared, lastProjects);
  }
  assignMeetRooms();
  const keep = new Set(groups.map(g => g.key));
  for (const [k, ag] of agents) if (!keep.has(k)) { scene.remove(ag.p.g); scene.remove(ag.label.spr); scene.remove(ag.bubble.spr); release(k); deskOf.delete(k); agents.delete(k); }
  for (const scr of floor.screens.values()) scr.agent = null;
  groups.forEach((g, i) => upsert(g, i));
  for (const scr of floor.screens.values()) if (!scr.agent && scr.sig !== 'off') drawOff(scr);
  if (groups.length) firstPlacement = false;
  drawProjector(); drawRoomScreens(); renderLegend();
}
function renderLegend() {
  const counts = {}; for (const ag of agents.values()) counts[ag.mode] = (counts[ag.mode] || 0) + 1;
  legend.replaceChildren();
  for (const k of ORDER) {
    const s = document.createElement('span'); s.style.setProperty('--c', `var(${STATES[k].tok})`);
    const i = document.createElement('i'); const b = document.createElement('b'); b.textContent = String(counts[k] || 0);
    s.append(i, STATES[k].label, b); legend.append(s);
  }
  const rv = document.createElement('button'); rv.type = 'button'; rv.textContent = '重設視角'; rv.onclick = () => { if (floor) { closeMenu(); viewAz = null; fit(true); } }; legend.append(rv);
  const ro = document.createElement('button'); ro.type = 'button'; ro.textContent = '旋轉 45°'; ro.title = '從另一個角落看（也可以按住右鍵或用兩指旋轉）';
  ro.onclick = () => { if (floor) { closeMenu(); rotateView(1); } }; legend.append(ro);
  const t = document.createElement('button'); t.type = 'button'; t.textContent = showNames ? '隱藏名牌' : '顯示名牌';
  t.onclick = () => { showNames = !showNames; try { localStorage.setItem('cloudlog.names', showNames ? '1' : '0'); } catch {} renderLegend(); };
  legend.append(t);
  const lt = document.createElement('button'); lt.type = 'button'; lt.textContent = LITE ? '一般畫質' : (slowHint ? '畫面慢？試試輕量模式' : '輕量模式');
  lt.title = '輕量模式：降低解析度與更新頻率，較慢的電腦也順暢'; if (slowHint && !LITE) lt.classList.add('hot');
  lt.onclick = () => { LITE = !LITE; slowHint = false; try { localStorage.setItem('cloudlog.lite', LITE ? '1' : '0'); } catch {}
    renderer.setPixelRatio(pixelRatio()); resize(); renderLegend(); };
  legend.append(lt);
  const names = Object.keys(THEMES);
  if (names.length > 1) { const tb = document.createElement('button'); tb.type = 'button'; tb.textContent = '風格：' + (T.label || themeName);
    tb.title = '切換辦公室風格（只改外觀，會議、指令等功能不變）'; tb.onclick = () => setTheme(names[(names.indexOf(themeName) + 1) % names.length]); legend.append(tb); }
  if (floor) { const teamRooms = floor.rooms.filter(r => r.kind === 'office' && r.team !== '__shared').length, shared = floor.byTeam.has('__shared');
    const projRooms = floor.byProject ? floor.byProject.size : 0;
    info.textContent = box.clientWidth < 560 ? `${teamRooms} 間辦公室${projRooms ? ` · ${projRooms} 個專案` : ''} · ${agents.size} 位代理人` : `${teamRooms} 間團隊辦公室${shared ? ' ＋ 共用座位' : ''}${projRooms ? ` ＋ ${projRooms} 間專案辦公室` : ''} ＋ 3 間會議室（15／8／6 人） ＋ 茶水間${floor.lounge ? ' ＋ 休憩區' : ''} ＋ 錄課棚 · ${agents.size} 位代理人`; }
}

// ---------- animation ----------
const clock = new THREE.Clock();
function animate(ag, dt, t) {
  const p = ag.p, ph = ag.phase;
  blink(p, t, ph);
  if (ag.walking) {
    if (!ag.path.length) { arrive(ag, ag.target); }
    else {
      const [tx, tz] = ag.path[0], pos = p.g.position, dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz), sp = 1.3 * dt;
      if (d <= sp) { pos.x = tx; pos.z = tz; ag.path.shift(); } else { pos.x += dx / d * sp; pos.z += dz / d * sp; }
      if (d > 1e-3) p.g.rotation.y = Math.atan2(-dx, -dz);
      const sw = Math.sin(t * 9 + ph);
      p.g.position.y = Math.abs(sw) * .035; p.hips.rotation.x = 0;
      p.armL.rotation.set(sw * .55, 0, 0); p.armR.rotation.set(-sw * .55, 0, 0); p.head.rotation.set(0, 0, 0); p.torso.scale.y = 1; p.cup.visible = false;
      poseLegs(p, sw * .5, false);
      return;
    }
  }
  { // sit-stand: at their own desk, working people sometimes raise the desk and stand for a while
    const desk = deskOf.get(ag.key), atDesk = desk && ag.target && ag.target.id === desk.id && !desk.shared && desk.rig;
    const step = ag.ov && ag.ov.steps[ag.ov.i], working = step ? step.anim === 'work' : ag.mode === 'work';
    if (atDesk && working) {
      if (step && step.stand) ag.standing = true;
      else if (!ag.standNext || t > ag.standNext) { ag.standing = Math.random() < .35; ag.standNext = t + 60 + Math.random() * 120; }
      const up = desk.rig.lift > LIFT * .6; ag.seated = !(ag.standing || up);
    } else if (ag.standing) { ag.standing = false; }
  }
  p.g.position.y = ag.seated ? .47 - HIP_Y * (p.height || 1) : 0;   // 短腿的 Q 版人物坐下時把身體抬到椅面高度
  p.hips.rotation.x = ag.seated ? Math.PI / 2 : 0; poseLegs(p, 0, ag.seated);
  p.head.rotation.set(0, 0, 0); p.armL.rotation.set(0, 0, 0); p.armR.rotation.set(0, 0, 0); p.torso.scale.y = 1;
  const m = ag.ov ? ag.ov.steps[ag.ov.i].anim : ag.mode === 'rest' ? (ag.restPhase === 'device' || ag.restPhase === 'game' ? 'use' : ag.restPhase === 'lounge' ? 'relax' : 'sip') : ag.mode;
  p.cup.visible = m === 'sip';
  switch (m) {
    case 'wave': p.armR.rotation.x = 2.75; p.armR.rotation.z = .35 + Math.sin(t * 11 + ph) * .4; p.head.rotation.y = Math.sin(t * 2 + ph) * .15; p.head.rotation.x = -.08; break;
    case 'stretch': { const k = Math.min(1, (3 - Math.max(0, ag.wait)) * 1.6); p.armL.rotation.x = p.armR.rotation.x = 2.95 * k; p.armL.rotation.z = -.25 * k; p.armR.rotation.z = .25 * k; p.head.rotation.x = -.3 * k; p.torso.scale.y = 1 + .06 * k; break; }
    case 'use': p.armL.rotation.x = 1.2 + Math.sin(t * 6 + ph) * .15; p.armR.rotation.x = 1.35 + Math.sin(t * 6 + ph + 1) * .2; p.head.rotation.x = .15; break;
    case 'relax': p.armL.rotation.x = p.armR.rotation.x = .35; p.armL.rotation.z = -.2; p.armR.rotation.z = .2; p.head.rotation.x = -.05; p.head.rotation.y = Math.sin(t * .4 + ph) * .25; break;
    case 'sip': p.armR.rotation.x = 1.5 + Math.max(0, Math.sin(t * .9 + ph)) * .9; p.armL.rotation.z = -.08; p.head.rotation.y = Math.sin(t * .6 + ph) * .3; break;
    case 'work': p.armL.rotation.x = 1.25 + Math.sin(t * 13 + ph) * .1; p.armR.rotation.x = 1.25 + Math.sin(t * 13 + ph + 1.7) * .1; p.head.rotation.x = .12 + Math.sin(t * 1.3 + ph) * .04; break;
    case 'meet': p.armL.rotation.x = .9; p.armR.rotation.x = .9 + Math.max(0, Math.sin(t * .8 + ph)) * .7; p.head.rotation.x = Math.max(0, Math.sin(t * 2.2 + ph)) * .18; p.head.rotation.y = Math.sin(t * .5 + ph) * .35; break;
    case 'call': p.armR.rotation.x = 2.5; p.armR.rotation.z = -.55; p.head.rotation.z = .12; p.head.rotation.x = Math.max(0, Math.sin(t * 3 + ph)) * .1;
      p.armL.rotation.x = .4 + Math.max(0, Math.sin(t * 1.3 + ph)) * .6; break;
    case 'record': p.head.rotation.x = Math.max(0, Math.sin(t * 6 + ph)) * .08; p.head.rotation.y = Math.sin(t * .7 + ph) * .15;
      p.armR.rotation.x = 1.0 + Math.sin(t * 2.3 + ph) * .35; p.armL.rotation.x = ag.seated ? .9 : .5 + Math.sin(t * 1.7 + ph + 1) * .3; break;
    case 'present': p.armR.rotation.x = 2.3 + Math.sin(t * 2 + ph) * .25; p.armR.rotation.z = .25; p.armL.rotation.x = .3 + Math.sin(t * 1.4 + ph) * .2; break;
    case 'patrol': p.head.rotation.y = Math.sin(t * 1.6 + ph) * .7; p.armL.rotation.z = -.15; p.armR.rotation.x = .5; break;
    default: p.head.rotation.x = .35; p.armL.rotation.x = ag.seated ? .9 : 0; p.armR.rotation.x = ag.seated ? .9 : 0;
  }
  if (ag.wait !== Infinity) { ag.wait -= dt; if (ag.wait <= 0) { if (ag.ov) nextStep(ag); else goTo(ag, targetFor(ag)); } }
}
renderer.setAnimationLoop(() => {
  const nowMs = performance.now(); if (LITE && nowMs - lastFrame < 1000 / 24) return;   // skip before getDelta so no time is lost
  lastFrame = nowMs;
  const dt = Math.min(clock.getDelta(), .1);
  if (document.hidden || box.hidden || !box.clientWidth || !onScreen) return;
  if (!LITE && !slow.shown) { if (!slow.t0) slow.t0 = nowMs; slow.n++;
    if (nowMs - slow.t0 > 5000) { slow.shown = true; if (slow.n / ((nowMs - slow.t0) / 1000) < 22) { slowHint = true; renderLegend(); } } }
  const t = clock.elapsedTime;
  if (floor && floor.envTick) floor.envTick(t);
  if (floor) for (const dev of floor.devices.values()) {
    if (dev.runUntil && t >= dev.runUntil) { dev.runUntil = 0; devSay(dev, dev.info.done || '好了'); }
    const on = dev.runUntil > t || !!deviceUser(dev);
    dev.glow.visible = on; if (on) { const s = .55 + Math.sin(t * 5) * .12; dev.glow.scale.set(s, s, 1); }
    dev.steam.forEach((sp, i) => { sp.visible = on; if (!on) return; const f = (t * .45 + i / dev.steam.length) % 1;
      sp.position.set(dev.pos.x + Math.sin(f * 6 + i) * .06, 1.15 + f * .8, dev.pos.z); sp.material.opacity = .55 * (1 - f); const s = .12 + f * .22; sp.scale.set(s, s, 1); });
    dev.tag.visible = showNames;
    if (dev.bubble && dev.bubble.spr.visible && t > dev.bubble.until) dev.bubble.spr.visible = false;
    if (dev.bubble) { const s = (aspect < 1 ? 96 : 120) * pxWorld(); dev.bubble.spr.scale.set(s * 2, s * 2 * 96 / 512, 1); }
  }
  if (floor) for (const r of floor.rooms) if (r.anchors && r.anchors.seats) for (const st of r.anchors.seats) if (st.rig) {
    const scr = floor.screens.get(st.id), ag = scr && scr.agent; st.rig.target = ag && ag.standing ? LIFT : 0; updateLift(st, dt); }
  if (floor && t - (floor.scrT || 0) > (LITE ? 2 : .5)) { floor.scrT = t; for (const scr of floor.screens.values()) if (scr.agent) { drawScreen(scr, scr.agent, t); drawSecond(scr, scr.agent); }
    drawKanban(); drawTrial(t); drawProjector();
    if (floor.studio) { const inside = ag => !ag.walking && ((ag.ov ? ag.ov.steps[ag.ov.i].anim === 'record' : ag.mode === 'record'));
      setOnAir([...agents.values()].some(inside) || [...floor.devices.values()].some(d => d.use === 'studio' && d.runUntil > t)); } }
  for (const ag of agents.values()) {
    animate(ag, dt, t);
    const gp = ag.p.g.position;
    ag.label.spr.visible = showNames;
    ag.label.spr.position.set(gp.x, 1.42 * (ag.p.height || 1) + gp.y + (ag.labelDy || 0), gp.z);
    const s = (aspect < 1 ? 92 : 108) * pxWorld(); ag.label.spr.scale.set(s, s / 4, 1);
    const bb = ag.bubble; if (bb.spr.visible && t > bb.until) bb.spr.visible = false;
    if (bb.spr.visible) { bb.spr.position.copy(ag.label.spr.position); bb.spr.center.y = showNames ? -.75 : 0; bb.spr.scale.set(s * 2, s * 2 * 96 / 512, 1); }
  }
  declutter(dt);
  meetingTalk(t);
  stepFly(t);
  if (menu.el && menu.track) placeMenu();
  controls.update(); cutaway(); renderer.render(scene, camera);
});

// 名牌避讓：坐得很近的人名牌會疊在一起。每張畫面把名牌投影到螢幕上，由下往上排，被擋到的就往上推，再慢慢移過去。
const _v = new THREE.Vector3();
function declutter(dt) {
  if (!showNames) return;
  const h = box.clientHeight, w = box.clientWidth, list = [];
  for (const ag of agents.values()) {
    const sp = ag.label.spr; _v.copy(sp.position); _v.y -= ag.labelDy || 0; _v.project(camera);
    list.push({ ag, x: (_v.x + 1) / 2 * w, y: (1 - _v.y) / 2 * h, w: sp.scale.x / pxWorld() * ag.label.frac + 4, h: sp.scale.y / pxWorld() * .8 });
  }
  list.sort((a, b) => b.y - a.y || a.x - b.x);
  const placed = [], k = pxWorld() / Math.max(.2, Math.cos(camAngles().el));
  for (const L of list) {
    let y = L.y;
    for (let i = 0; i < 8; i++) { const hit = placed.find(P => Math.abs(P.x - L.x) < (P.w + L.w) / 2 && y - P.y < L.h && P.y - y < P.h); if (!hit) break; y = hit.y - hit.h; }
    placed.push({ ...L, y });
    const want = (L.y - y) * k, ag = L.ag; ag.labelDy = (ag.labelDy || 0) + (want - (ag.labelDy || 0)) * Math.min(1, dt * 6);
  }
}
// Meeting speech: one short bubble at a time, taking turns among people sitting in the meeting room.
const TALK_EVERY = 6, TALK_CHARS = 14;
let talkAt = 0, talkTurn = 0;
function meetingTalk(t) {
  if (t < talkAt) return;
  talkAt = t + TALK_EVERY;
  const list = [...agents.values()].filter(ag => ag.mode === 'meet' && ag.group.meetMsg && !ag.ov && !ag.walking)
    .sort((a, b) => a.group.meetMsg.ts - b.group.meetMsg.ts);
  if (!list.length) return;
  const ag = list[talkTurn++ % list.length], text = String(ag.group.meetMsg.content || '').replace(/\s+/g, ' ').trim();
  if (text) say(ag, text.length > TALK_CHARS ? text.slice(0, TALK_CHARS) + '…' : text, TALK_EVERY - 1);
}

// ---------- picking + action menu ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
const menu = { el: null, track: null, below: false };
function closeMenu() { if (menu.el) menu.el.remove(); menu.el = null; menu.track = null;
  if (slideFreeze != null) { slideOff = slideFreeze - Math.floor(performance.now() / 1000 / SLIDE_S); slideFreeze = null; } }
function placeMenu() {   // keep the menu next to the person / device it belongs to
  const el = menu.el, w = box.clientWidth, h = box.clientHeight;
  const v = menu.track().clone().project(camera);
  if (v.z > 1) return;
  const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, mw = el.offsetWidth, mh = el.offsetHeight;
  let left = x + 14, top = y - mh / 2;
  if (menu.below) { left = x - mw / 2; top = y + 12; }   // under a screen, so it doesn't cover it
  else if (left + mw > w - 8) left = x - mw - 14;
  left = Math.max(8, Math.min(left, w - mw - 8)); top = Math.max(8, Math.min(top, h - mh - 8));
  el.style.left = left + 'px'; el.style.top = top + 'px';
}
function showMenu(title, sub, items, track, note = true, below = false) {
  closeMenu();
  const el = document.createElement('div'); el.className = 'o-menu'; el.setAttribute('role', 'menu');
  const head = document.createElement('div'); head.className = 'o-menu-h';
  const b = document.createElement('b'); b.textContent = title; head.append(b);
  if (sub) { const sp = document.createElement('span'); sp.textContent = sub; head.append(sp); }
  const x = document.createElement('button'); x.type = 'button'; x.className = 'o-menu-x'; x.textContent = '×'; x.setAttribute('aria-label', '關閉'); x.onclick = closeMenu; head.append(x);
  const list = document.createElement('div'); list.className = 'o-menu-l';
  for (const it of items) {
    if (it.sep) { const hr = document.createElement('div'); hr.className = 'o-menu-sep'; hr.textContent = it.sep; list.append(hr); continue; }
    const bt = document.createElement('button'); bt.type = 'button'; bt.setAttribute('role', 'menuitem'); bt.className = it.cls || '';
    if (it.dot) { const i = document.createElement('i'); i.style.background = it.dot; bt.append(i); }
    bt.append(it.label); bt.disabled = !!it.disabled;
    bt.onclick = ev => { ev.stopPropagation(); const keep = it.run(); if (!keep) closeMenu(); };
    list.append(bt);
  }
  const foot = document.createElement('div'); foot.className = 'o-menu-f'; foot.textContent = '只在這個畫面播放，不會寫入雲端';
  el.append(head, list); if (note) el.append(foot);
  for (const ev of ['pointerdown', 'pointerup', 'wheel']) el.addEventListener(ev, e => e.stopPropagation());
  box.append(el); menu.el = el; menu.track = track; menu.below = below; placeMenu();
  const first = list.querySelector('button:not(:disabled)'); if (first) first.focus({ preventScroll: true });
}
const shortName = ag => nickOf(ag.group);
function stateText(ag) { return ag.ov ? '指揮中：' + ag.ov.label : STATES[ag.mode].label + (ag.mode === 'rest' && ag.activity ? '・' + ag.activity : ''); }
function personMenu(ag) {
  const items = [{ label: '查看紀錄與指令', cls: 'pri', run: () => { if (window.cloudlogBridge) window.cloudlogBridge.open(ag.key); } }, { sep: '讓他做…' }];
  for (const [k, name] of ACTIONS) items.push({ label: name, run: () => command(ag.key, k) });
  if (ag.ov) items.push({ label: '停止，回到自動', cls: 'mut', run: () => endOverride(ag) });
  showMenu(shortName(ag) + (ag.group.team ? ' · ' + ag.group.team.label : ''), stateText(ag), items, () => ag.p.g.position.clone().setY(1.2));
}
function deviceMenu(dev, pickPerson = false) {
  const user = deviceUser(dev), running = dev.runUntil > now();
  const status = user ? shortName(user) + ' 正在' + (USE_ZH[dev.use] || '使用') : running ? dev.info.run : '待機中';
  const roomName = dev.room.kind === 'pantry' ? '茶水間' : dev.room.kind === 'meeting' ? '會議室' : dev.room.label;
  const track = () => dev.pos.clone().setY(1.1);
  if (pickPerson) {   // choose who should come and use it, nearest first
    const list = [...agents.values()].sort((a, b) => a.p.g.position.distanceTo(dev.pos) - b.p.g.position.distanceTo(dev.pos));
    const items = [{ label: '← 返回', cls: 'mut', run: () => { deviceMenu(dev); return true; } }];
    for (const ag of list) items.push({ label: shortName(ag) + '（' + stateText(ag) + '）', dot: colorOf(ag.group), disabled: ag === user, run: () => command(ag.key, 'device', dev) });
    showMenu('叫誰來用' + dev.info.name + '？', roomName, items, track); return;
  }
  showMenu(dev.info.name + ' · ' + roomName, status, [
    { label: dev.info.act, cls: 'pri', disabled: running, run: () => runDevice(dev) },
    { label: '叫人來用…', disabled: !agents.size, run: () => { deviceMenu(dev, true); return true; } }
  ], track);
}
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
// ---------- camera focus: clicking a room, a screen, a person or a device brings the camera to it ----------
const _q = new THREE.Quaternion(), FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function flyTo(t, az, el, zoom, sec = .9) {   // 鏡頭飛到：目標點、方位角、俯角、zoom（正交鏡頭靠 zoom 拉近）
  const c = camAngles(); let daz = az - c.az; daz = Math.atan2(Math.sin(daz), Math.cos(daz));   // 走最短的方向轉
  fly = { t0: clock.elapsedTime, sec, ft: controls.target.clone(), tt: t.clone(), faz: c.az, daz, fel: c.el, tel: el, fz: camera.zoom, tz: zoom };
  userMoved = true;
}
function stepFly(t) {
  if (!fly) return;
  const k = Math.min(1, (t - fly.t0) / fly.sec), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;   // ease in-out
  setCam(new THREE.Vector3().lerpVectors(fly.ft, fly.tt, e), fly.faz + fly.daz * e, fly.fel + (fly.tel - fly.fel) * e, fly.fz * Math.pow(fly.tz / fly.fz, e));
  if (k >= 1) fly = null;
}
const clampZoom = z => Math.min(controls.maxZoom, Math.max(controls.minZoom, z));
function focusPoint(p, near) {   // pan to p keeping the viewing direction; zoom in so about `near` metres fit the height
  const { az, el } = camAngles();
  flyTo(p.clone().addScaledVector(viewDir(az, el), -(p.y - .3) / Math.sin(el)), az, el, clampZoom(Math.max(camera.zoom, VIEW_H / near)));
}
function focusFace(obj, w, h, el = .36, margin = 1.6) {   // look straight at a flat screen (its front is the local +z)
  if (aspect < 1) margin = Math.min(margin, 1.15);   // phones: fill the narrow width, the menu goes under it
  obj.updateWorldMatrix(true, false);
  const c = new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(_q)); n.y = 0; n.normalize();
  const az = Math.atan2(n.x, n.z), zoom = clampZoom(Math.min(VIEW_H * aspect / (w * margin), VIEW_H / (h * margin)));
  flyTo(c, az, el, zoom);
  return { c, right: new THREE.Vector3(n.z, 0, -n.x) };   // right-hand side as seen from the front
}
function focusRoom(r) {   // the whole room, seen from the current side
  const { az, el } = camAngles(), f = frameBox(r.x0 - .2, r.y0 - .2, r.x0 + r.w + .2, r.y0 + r.d + .2, az, el, 1.12, 1.6, overlays());
  flyTo(f.t, az, el, clampZoom(f.zoom));
}
const ROOM_ZH = { meeting: 'B+ 大會議室（會議／試播）', pantry: '茶水間', studio: '錄課棚', lounge: '休憩區' };
const roomName = r => ROOM_ZH[r.kind] || (r.kind === 'smallmeet' ? r.label : r.kind === 'project' ? '專案：' + r.label : r.team === '__shared' ? '共用座位' : r.label + ' 辦公室');
const inRoom = (r, v) => v.x >= r.x0 && v.x <= r.x0 + r.w && -v.z >= r.y0 && -v.z <= r.y0 + r.d;
const backItem = () => ({ label: '回到全景', cls: 'mut', run: () => fit(true) });
function roomMenu(r) {
  focusRoom(r);
  const here = [...agents.values()].filter(ag => inRoom(r, ag.p.g.position));
  const items = here.map(ag => ({ label: shortName(ag) + '（' + stateText(ag) + '）', dot: colorOf(ag.group),
    run: () => { focusPoint(ag.p.g.position.clone().setY(1), 8); personMenu(ag); return true; } }));
  if (!here.length) items.push({ label: '目前沒有人', disabled: true, run: () => {} });
  items.push(backItem());
  showMenu(roomName(r), here.length ? `${here.length} 位代理人在這裡` : '', items, () => new THREE.Vector3(r.x0 + r.w, 1, -(r.y0 + r.d / 2)), false);
}
const openPlan = () => { if (window.cloudlogBridge && window.cloudlogBridge.plan) window.cloudlogBridge.plan(); };
const SCREENS = {
  projector: { name: '會議室投影幕', sub: '進行中的會議；會議結束後播放會議簡報', w: 3.6, h: 2.03,
    open: ['打開會議紀錄', () => { if (window.cloudlogBridge) window.cloudlogBridge.meetings(floor.projector.meetingId || 'list'); }] },
  kanban: { name: '看板牆', sub: '每位代理人的即時狀態', w: 1.9, h: 1.07, open: ['打開規劃頁', openPlan] },
  trial: { name: '1080p 試播投影', sub: '16:9 試播畫面', w: 1.9, h: 1.07, open: ['打開規劃頁', openPlan] },
  portrait: { name: '直立副螢幕', sub: '題目卷與解答卷並排對照', w: .36, h: .64, open: null }
};
// Projector menu while it plays a meeting's slides: turn pages, open the minutes, approve the conclusion (admin).
function projectorItems(items, kind, obj, confirm = false, msg = null) {
  if (slideFreeze == null) { slideFreeze = slideIndex(performance.now() / 1000); projSig = ''; drawProjector(); }
  const pj = floor.projector, page = pj.slide, br = window.cloudlogBridge, id = pj.meetingId;
  const again = (c, m) => () => { const it = []; projectorItems(it, kind, obj, c, m); it.push(backItem()); const S = SCREENS.projector, f = focusFace(obj, S.w, S.h), narrow = aspect < 1, pg = floor.projector.slide, fz = slideFreeze;
    showMenu(S.name, pg ? '會議簡報：' + pg.q.title : S.sub, it, () => narrow ? f.c.clone().setY(f.c.y - S.h / 2) : f.c.clone().addScaledVector(f.right, S.w / 2 + .15), false, narrow); slideFreeze = fz; return true; };
  if (msg) items.push({ label: msg.text, cls: msg.bad ? 'mut' : 'pri', disabled: true, run: () => {} });
  if (page) {
    const r = br && br.ruling ? br.ruling(page.q.id) : null;
    if (r && r.awaiting && !msg) {
      if (!r.admin) items.push({ label: '管理登入後可在這裡核准', cls: 'pri', run: () => { if (br.login) br.login(); } });
      else if (!r.n) items.push({ label: '沒有待辦，到會議頁裁示', cls: 'pri', run: () => br.meetings(page.q.id) });
      else if (!confirm) items.push({ label: `核准執行（派出 ${r.n} 條指令）`, cls: 'pri', run: again(true) });
      else items.push({ label: `確定核准，派出 ${r.n} 條指令`, cls: 'pri', run: () => { br.approve(page.q.id).then(m => { projSig = ''; drawProjector(); again(false, m)(); }); return true; } },
        { label: '取消', run: again(false) });
      if (r.admin) items.push({ label: '修正後核准／不通過…', run: () => br.meetings(page.q.id) });
    }
    const turn = d => () => { slideFreeze = slideIndex(performance.now() / 1000) + d; projSig = ''; drawProjector(); return again(false)(); };
    items.push({ label: '下一頁', run: turn(1) }, { label: '上一頁', run: turn(-1) });
  }
  items.push({ label: '打開會議紀錄', cls: page ? '' : 'pri', run: () => { if (br) br.meetings(id || 'list'); } });
}
function screenMenu(kind, obj) {
  let S = SCREENS[kind];
  if (kind === 'smallmeet' || kind === 'project') { const r = floor.rooms.find(q => q.id === obj.userData.roomId) || {};
    S = kind === 'smallmeet' ? { name: (r.label || '會議室') + ' 螢幕', sub: r.meetingId ? '進行中的會議' : '目前沒有會議', w: 1.8, h: 1.0,
        open: r.meetingId ? ['打開會議紀錄', () => { if (window.cloudlogBridge) window.cloudlogBridge.meetings(r.meetingId); }] : null }
      : { name: '專案：' + (r.label || ''), sub: '目標、成員與指令進度', w: 2.2, h: 1.24, open: ['打開專案', () => { if (window.cloudlogBridge && window.cloudlogBridge.project) window.cloudlogBridge.project(r.pid); }] }; }
  const f = focusFace(obj, S.w, S.h), items = [];
  if (kind === 'projector') projectorItems(items, kind, obj);
  else if (S.open) items.push({ label: S.open[0], cls: 'pri', run: S.open[1] });
  items.push(backItem());
  const narrow = aspect < 1, fz = slideFreeze, pg = kind === 'projector' && floor.projector.slide;
  showMenu(S.name, pg ? '會議簡報：' + pg.q.title : S.sub, items, () => narrow ? f.c.clone().setY(f.c.y - S.h / 2) : f.c.clone().addScaledVector(f.right, S.w / 2 + .15), false, narrow);
  if (kind === 'projector') slideFreeze = fz;
}
function deskScreenMenu(seatId) {   // close-up of someone's desk monitors
  const scr = floor.screens.get(seatId); if (!scr) return;
  const f = focusFace(scr.holders[0], .82, .46, .62, 1.9), ag = scr.agent, items = [];
  if (ag) items.push({ label: '查看紀錄與指令', cls: 'pri', run: () => { if (window.cloudlogBridge) window.cloudlogBridge.open(ag.key); } },
    { label: '讓他做…', run: () => { personMenu(ag); return true; } });
  items.push(backItem());
  const narrow = aspect < 1;
  showMenu(ag ? shortName(ag) + ' 的螢幕' : '空座位', ag ? stateText(ag) : '', items, () => narrow ? f.c.clone().setY(f.c.y - .25) : f.c.clone().addScaledVector(f.right, .75), false, narrow);
}
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  if (!floor) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const targets = [...agents.values()].flatMap(ag => [ag.p.g, ...(showNames ? [ag.label.spr] : [])]);
  if (floor.projector) targets.push(floor.projector.mesh);
  if (floor.kanban) targets.push(floor.kanban.mesh, floor.trial.mesh);
  if (floor.portrait) targets.push(floor.portrait.mesh);
  for (const rm of floor.rooms) if (rm.screen) targets.push(rm.screen.mesh);
  for (const scr of floor.screens.values()) targets.push(...scr.holders);
  for (const dev of floor.devices.values()) targets.push(dev.hit, ...(showNames ? [dev.tag] : []));
  const hit = ray.intersectObjects(targets, true).find(h => h.object.visible || h.object.userData.device);
  const tagged = k => { for (let o = hit && hit.object; o; o = o.parent) if (o.userData[k] != null) return o; return null; };
  if (hit) {
    let o;
    if (tagged('projector')) { screenMenu('projector', floor.projector.mesh); return; }
    if (hit.object.userData.device) { const dev = hit.object.userData.device; focusPoint(dev.pos.clone().setY(.9), 6); deviceMenu(dev); return; }
    if ((o = tagged('screen'))) { screenMenu(o.userData.screen, o); return; }
    o = tagged('key');
    const key = o ? o.userData.key : [...agents.values()].find(ag => ag.label.spr === hit.object)?.key;
    const ag = key && agents.get(key);
    if (ag) { focusPoint(ag.p.g.position.clone().setY(1), 8); personMenu(ag); return; }
    if ((o = tagged('deskScreen'))) { deskScreenMenu(o.userData.deskScreen); return; }
  }
  // nothing clickable under the pointer: fly to the room that was clicked
  const pt = new THREE.Vector3();
  const room = ray.ray.intersectPlane(FLOOR_PLANE, pt) && floor.rooms.find(rm => inRoom(rm, pt));
  if (room) roomMenu(room); else closeMenu();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.el) closeMenu(); });

// ---------- boot ----------
async function boot() {
  try {
    const [office, meet, meetNavG, mm, pan, panNav, pm] = await Promise.all([
      loadGlb(LIB_OFFICE + 'scene.glb'), loadGlb(LIB_MEET + 'scene.glb'), loadGlb(LIB_MEET + 'navmesh.glb'),
      fetch(LIB_MEET + 'scene.json').then(r => r.json()),
      loadGlb(LIB_PANTRY + 'scene.glb'), loadGlb(LIB_PANTRY + 'navmesh.glb'), fetch(LIB_PANTRY + 'scene.json').then(r => r.json())]);
    lib = office.scene; lib.meetScene = meet.scene; lib.meetNav = meetNavG.scene; meetMeta = mm;
    lib.pantryScene = pan.scene; lib.pantryNav = panNav.scene; pantryMeta = pm;
    try { const [lo, loNav, lm] = await Promise.all([loadGlb(LIB_LOUNGE + 'scene.glb'), loadGlb(LIB_LOUNGE + 'navmesh.glb'), fetch(LIB_LOUNGE + 'scene.json').then(r => r.json())]);
      lib.loungeScene = lo.scene; lib.loungeNav = loNav.scene; loungeMeta = lm; } catch (e) { console.warn('休憩區場景載入失敗，先不顯示', e); }
    resize(); tintModels();
    update(lastGroups, lastOpts);
    if (window.cloudlogBridge) window.cloudlogBridge.refresh();
  } catch (e) {
    console.error(e); info.textContent = '辦公室場景載入失敗';
    const d = document.createElement('div'); d.className = 'o-err'; d.textContent = '無法載入 3D 場景：' + (e.message || e) + '。請確認 indoor-scenes 已公開（或已開 GitHub Pages）且 config.js 的 sceneBase 正確；也可以先切換到「圓框」檢視。'; box.append(d);
  }
}
window.cloudlogOffice = { update, command: (key, kind) => command(key, kind) };
boot();
