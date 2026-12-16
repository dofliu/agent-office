// Office view, drawn by js/scenes.js. Since 2026-12-13 (v5) there are two open scenes, each with day and night:
// 離岸風場 (js/wind.js: turbine platforms by TEAM, substation meeting deck, SOV mother ship; people cross by crew boat) and
// 桌上模型 (js/table.js: a hex-tile board model on a desk). The older layouts (三層樓, 格子公寓, 劇場式) were removed
// on 2026-12-13 (find them in Git if ever needed). 「地面」 switches the ground (scene's own / light / white);
// the room bar above the view flies the camera to a room.
// Agents are Q-style people who act out their latest record; work one agent hands to another is carried over
// (on foot or by boat, or by the scene's courier drone / card).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SCENES } from './scenes.js';

const CFG = window.AGENT_OFFICE_CONFIG || {};
// TEAM order for seating: teammates sit next to each other, in this order; everyone else after them.
const TEAM_ORDER = (CFG.officeTeams || ['DofLab', 'DofGM', 'NCUT_PJ']).map(t => String(t).replace(/^(?:(?:team|personal)\s+|個人\s*)/i, '').trim().toLowerCase());
const box = document.getElementById('office'), info = document.getElementById('oInfo'), legend = document.getElementById('oLegend');
const topBar = document.getElementById('oTop') || info, roomBar = document.getElementById('oRooms');   // 上面的資訊列＋跳到各區的按鈕列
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
  train:   { label: '培訓',   tok: '--s-train' },
  rest:    { label: '休息',   tok: '--s-break' },
  idle:    { label: '閒置',   tok: '--s-idle' }
};
const ORDER = ['work', 'meet', 'call', 'present', 'record', 'train', 'patrol', 'rest', 'idle'];
// 名牌（2026-12-13 老師要小一點、可以只用一個字）：abbr 一字圓章（拉近看自動換成全名）、full 全名、off 隱藏；
// 2026-12-15 試用 pic 頭像：config.js 有 pic 的人頭上是老師做的插畫頭像（依狀態換圖，拉近看加名字），沒有 pic 的人照舊一字圓章。
// 存在 cloudlog.tags（舊的 cloudlog.names：'0' 隱藏、'full' 全名照舊，其他改用新的預設）
const HAS_PIC = (CFG.agents || []).some(a => a && a.pic && !a.hide), PIC_DIR = String(CFG.picDir || 'img/agents/').replace(/\/?$/, '/');
const NAME_MODES = [...(HAS_PIC ? ['pic'] : []), 'abbr', 'full', 'off'], NAME_TEXT = { pic: '名牌：頭像', abbr: '名牌：一字', full: '名牌：全名', off: '名牌：隱藏' };
let nameMode = 'abbr', showNames = true, slowHint = false, nameFull = false;
// 一字縮寫：config.js 的 agents[].abbr；沒寫就去掉開頭的「小」「阿」取第一個字，和前面的人重複就換下一個字
const ABBR = (() => { const out = new Map(), used = new Set(), list = (CFG.agents || []).filter(a => a.nick && !a.hide);
  for (const a of list) if (a.abbr) { out.set(a.nick, String(a.abbr)); used.add(String(a.abbr)); }
  for (const a of list) if (!out.has(a.nick)) { const full = [...a.nick], core = [...a.nick.replace(/^[小阿](?=.)/, '')];
    const c = core.find(ch => !used.has(ch)) || full.find(ch => !used.has(ch)) || core[0]; out.set(a.nick, c); used.add(c); }
  return out; })();
// ---------- 風格：js/themes.js 定義外觀（場景、配色、燈光、預設視角），這裡只負責套用；協作功能不受影響 ----------
const mergeTheme = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? mergeTheme(a[k], b[k]) : b[k]; return o; };
const THEMES = { ...(window.AGENT_OFFICE_THEMES || {}) };
for (const k in (CFG.themes || {})) THEMES[k] = THEMES[k] ? mergeTheme(THEMES[k], CFG.themes[k]) : CFG.themes[k];   // config.js 可以加風格或只改幾個欄位
const THEME_BASE = window.AGENT_OFFICE_THEME_BASE || {};
const THEME_NAMES = Object.keys(THEMES).filter(k => SCENES[THEMES[k].scene]);
const THEME_LIST = THEME_NAMES.filter(k => !THEMES[k].hidden);   // 「場景」按鈕輪流切換的（config.js 自己加的 hidden 外觀只能用網址 ?theme= 打開）
let themeName = THEME_LIST[0] || THEME_NAMES[0];
// 記住的外觀存在 cloudlog.look（舊的 cloudlog.theme 不再採用）；hidden 的外觀不記也不採用。
// 2026-12-13 拿掉的舊配置（tower、cells、theater…）網址或瀏覽器記住的都改看 config.js 的預設
try { const q = /[?&]theme=([\w-]+)/.exec(location.search), s = localStorage.getItem('cloudlog.look'); themeName = (q && q[1]) || (THEME_LIST.includes(s) ? s : '') || CFG.theme || themeName; } catch { themeName = CFG.theme || themeName; }
if (!THEME_NAMES.includes(themeName)) themeName = THEME_NAMES.includes(CFG.theme) ? CFG.theme : THEME_LIST[0] || THEME_NAMES[0];   // 舊的風格名稱（default、night、tower…）已取消
let T = mergeTheme(THEME_BASE, THEMES[themeName] || {}), U = T.ui;   // T = 目前的風格，U = 螢幕畫面的配色
nameMode = NAME_MODES[0];
try { const v = localStorage.getItem('cloudlog.tags'), old = localStorage.getItem('cloudlog.names'); nameMode = NAME_MODES.includes(v) ? v : old === '0' ? 'off' : old === 'full' ? 'full' : NAME_MODES[0]; } catch {}
showNames = nameMode !== 'off';
// 地面（2026-12-13 老師要可以直接換成白色或淺色）：scene 場景原本的（海面、木桌面）、light 淺色、white 白色；存在 cloudlog.ground
const GROUND_MODES = ['scene', 'light', 'white'], GROUND_TEXT = { light: '淺色', white: '白色' };
let groundMode = 'scene';
try { const v = localStorage.getItem('cloudlog.ground'); if (GROUND_MODES.includes(v)) groundMode = v; } catch {}
const teamKey = t => String(t || '').replace(/^(?:(?:team|personal)\s+|個人\s*)/i, '').trim().toLowerCase() || '—';   // 和 app.js 的 teamKey 一樣

// How recent the agent's newest work is (a record, a report on a command or a meeting message; see app.js `act`):
// within ACTIVE it sits at its own desk and the screen shows that work; ACTIVE..IDLE resting; older than IDLE idle.
const ACTIVE = Math.max(.25, Number(CFG.activeHours) || 2) * HOUR, IDLE = Math.max(ACTIVE, (Number(CFG.idleHours) || 6) * HOUR);
const NOW_WIN = 45 * MIN;   // only very recent work sends people to the studio, meeting room…
const actOf = g => g.act || g.latest;
const ACK_ZH = { received: '已收到', in_progress: '進行中', awaiting_approval: '待核准', done: '完成', declined: '不做', blocked: '卡住' };
const hhmm = ts => new Date(ts).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
// 培訓：最新的動作是讀手冊寫回條或寫自我介紹（app.js 的 trainAt），45 分鐘內 → 到人資・培訓（坐滿了就在座位上讀）
const training = g => !!g.trainAt && Date.now() - g.trainAt < NOW_WIN && g.trainAt > Math.max(actOf(g).ts || 0, g.meetMsg ? g.meetMsg.ts || 0 : 0);
function classify(g) {
  if (training(g)) return 'train';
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
// 輕量模式（電腦較慢時）：解析度 1 倍、不反鋸齒、沒有影子、每秒最多 24 張、螢幕少更新；設定存在 localStorage，網址加 ?lite=1 也可以
let LITE = false;
try { LITE = localStorage.getItem('cloudlog.lite') === '1' || /[?&]lite=1/.test(location.search); } catch {}
const renderer = new THREE.WebGLRenderer({ antialias: !LITE });
const pixelRatio = () => LITE ? 1 : Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio());
renderer.shadowMap.enabled = !LITE; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let onScreen = true;   // 捲到看不到 3D 時就不畫
new IntersectionObserver(es => { onScreen = es.some(e => e.isIntersecting); }).observe(box);
let lastFrame = 0;
const slow = { t0: 0, n: 0, shown: false };   // 開頭幾秒量一下每秒張數，太慢就提示輕量模式
box.prepend(renderer.domElement);
const scene = new THREE.Scene();
// 2.5D：正交鏡頭、斜斜往下看，整個場景一個畫面放得下。
// 拖曳＝平移、滾輪／雙指＝縮放、右鍵或雙指轉動＝旋轉（俯角限制在 17°～69°），「旋轉」按鈕每次轉 45°。
const CAM_D = 60, VIEW_H = 20;                     // 鏡頭離目標的距離；zoom = 1 時畫面高 20 公尺
let aspect = 1;
const camera = new THREE.OrthographicCamera(-VIEW_H / 2, VIEW_H / 2, VIEW_H / 2, -VIEW_H / 2, .1, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.screenSpacePanning = false; controls.zoomToCursor = true;
controls.minPolarAngle = Math.PI / 2 - 1.2; controls.maxPolarAngle = Math.PI / 2 - .3; controls.minZoom = .3; controls.maxZoom = 40;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
let userMoved = false, fly = null, viewAz = null; controls.addEventListener('start', () => { userMoved = true; fly = null; markRoom(''); });   // 自己拖動畫面：按鈕列不標哪一區
const viewDir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
function camAngles() { const o = camera.position.clone().sub(controls.target); return { az: Math.atan2(o.x, o.z), el: Math.asin(Math.min(1, o.y / o.length())) }; }
const hemi = new THREE.HemisphereLight(0xffffff, 0x667788, 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006;
scene.add(sun, sun.target);
function skyTex(c) {   // 天空：由上到下的漸層（正交鏡頭的背景貼滿畫面）
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  c.forEach((col, i) => g.addColorStop(i / Math.max(1, c.length - 1), col)); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function applyTheme() {
  U = T.ui; const l = T.light; hemi.color.set(l.sky); hemi.groundColor.set(l.floor); hemi.intensity = l.ambient; sun.color.set(l.sun); sun.intensity = l.sunPower;
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  scene.background = Array.isArray(T.sky) ? skyTex(T.sky) : new THREE.Color(T.bg); box.style.background = Array.isArray(T.sky) ? `linear-gradient(${T.sky.join(',')})` : T.bg;
  controls.maxPolarAngle = Math.PI / 2 - (T.view.elMin != null ? T.view.elMin : .3);   // 使用者能把鏡頭壓多低
}
// 地面：場景回傳 ground { name, set(mode) }（離岸風場的海面、桌上模型的桌面）；淺色、白色時背景（天空、桌子外面）也跟著換成同一色系，
// 白天、夜晚都一樣（夜晚的淺色是比較暗的灰，免得整片發亮）
const GROUND_BG = { light: ['#eef2f4', '#3a4450'], white: ['#ffffff', '#4a525c'] };
function applyGround() {
  const g = floor && floor.env.ground; if (g && g.set) g.set(groundMode);
  if (groundMode === 'scene' || !g) { applyTheme(); return; }
  const c = GROUND_BG[groundMode][T.night ? 1 : 0];
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  scene.background = new THREE.Color(c); box.style.background = c;
}
function setTheme(name) {
  if (!THEME_NAMES.includes(name)) name = THEME_NAMES[0];
  themeName = name; T = mergeTheme(THEME_BASE, THEMES[name]); try { if (!THEMES[name].hidden) localStorage.setItem('cloudlog.look', name); } catch {}
  applyTheme(); layoutSig = ''; viewAz = null; relabelAll(); renderLegend();   // 場景重建一次，螢幕、名牌都換成新風格
}
applyTheme();
new MutationObserver(() => relabelAll()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---------- floor state ----------
let lastMeetings = [], lastProjects = [], lastTodo = null, lastHr = null;   // lastTodo：app.js 的老師待辦摘要（大螢幕的待辦頁、老師桌上的文件夾）；lastHr：培訓教室螢幕的手冊狀況
let meetAssign = new Map();   // meeting_id -> meeting room
let floor = null;             // current built scene
let layoutSig = '', lastPortrait = null;
let roomSig = '', roomOn = 'all';   // 跳到各區的按鈕列：上次畫的內容、目前標起來的那一區
// 可走的格子：每個地板高度一組（key = 地板高度，以公分計）；目前兩個場景都只有 0 這一層
const lvKey = fy => Math.round((fy || 0) * 100);
const nav = { levels: new Map(), set: fy => { const k = lvKey(fy); if (!nav.levels.has(k)) nav.levels.set(k, new Set()); return nav.levels.get(k); },
  free: (x, z, fy) => nav.set(fy).has(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) };

function resize() {
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); aspect = w / h;
  camera.left = -VIEW_H * aspect / 2; camera.right = VIEW_H * aspect / 2; camera.top = VIEW_H / 2; camera.bottom = -VIEW_H / 2; camera.updateProjectionMatrix();
  if (floor && SCENES[T.scene].portrait && (aspect < 1) !== floor.portrait) { layoutSig = ''; relabelAll(); return; }   // 直式、橫式的配置不一樣
  if (floor && (!userMoved || (aspect < 1) !== lastPortrait)) fit();
}
new ResizeObserver(resize).observe(box);
const pxWorld = () => VIEW_H / camera.zoom / Math.max(1, box.clientHeight);   // 一個螢幕像素是幾公尺（名牌、泡泡固定大小用）

// 一塊範圍（three 座標 x0,z0,x1,z1）在某個方向看過去，要放在畫面正中央時的目標點與 zoom
function frameBox(area, az, el, pad = 1, hs = [0, 1.6], inset = [0, 0], py = .3) {   // py = 鏡頭轉軸移到的高度（null = 不移）
  // area = [x0,z0,x1,z1]、外框點 [[x,z]…]（乘上 hs 這些高度）或立體的點 [[x,y,z]…]；inset = 上下被浮動列蓋住的像素
  const dir = viewDir(az, el), right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), up = new THREE.Vector3().crossVectors(dir, right);
  const pts = (Array.isArray(area[0]) ? area : [[area[0], area[1]], [area[2], area[1]], [area[0], area[3]], [area[2], area[3]]])
    .flatMap(p => p.length === 3 ? [p] : hs.map(h => [p[0], h, p[1]]));
  const c = new THREE.Vector3(pts.reduce((s, p) => s + p[0], 0) / pts.length, 0, pts.reduce((s, p) => s + p[2], 0) / pts.length); let a = [1e9, -1e9, 1e9, -1e9];
  for (const [x, y, z] of pts) {
    const v = new THREE.Vector3(x, y, z).sub(c), px = v.dot(right), py = v.dot(up);
    a = [Math.min(a[0], px), Math.max(a[1], px), Math.min(a[2], py), Math.max(a[3], py)];
  }
  const t = c.addScaledVector(right, (a[0] + a[1]) / 2).addScaledVector(up, (a[2] + a[3]) / 2);
  if (py != null) t.addScaledVector(dir, -(t.y - py) / dir.y);   // 沿視線移回地面附近（正交鏡頭的畫面不變）
  const h = Math.max(1, box.clientHeight), free = Math.max(.35, 1 - (inset[0] + inset[1]) / h);
  const zoom = Math.min(VIEW_H * aspect / ((a[1] - a[0]) * pad), VIEW_H * free / ((a[3] - a[2]) * pad));
  t.addScaledVector(up, -(inset[1] - inset[0]) / 2 / h * VIEW_H / zoom);   // 空出上面的資訊列與下面的圖例（下面蓋得多，畫面就往上移）
  return { t, zoom, az, el };
}
const overlays = () => { const b = box.getBoundingClientRect(), i = topBar.getBoundingClientRect(), l = legend.getBoundingClientRect();   // 上面：資訊列＋房間按鈕列
  return [i.height ? Math.max(0, i.bottom - b.top) + 4 : 0, l.height ? Math.max(0, b.bottom - l.top) + 4 : 0]; };
const viewOf = () => { const v = T.view; return { az: viewAz != null ? viewAz : (aspect < 1 ? 0 : v.az), el: aspect < 1 ? (v.elP != null ? v.elP : Math.max(v.el, .9)) : v.el }; };
let fitInset = '';   // 上一次 fit 時資訊列與圖例佔的高度（圖例換行變高時重新 fit）
function fit(animate = false) {   // the whole scene in view; animate = fly there (重設視角, 回到全景)
  lastPortrait = aspect < 1; fitInset = overlays().join();
  const v = viewOf(), f = frameBox(floor.env.outline || floor.bounds, v.az, v.el, 1.02, floor.env.hs || T.view.hs || [0, 2], overlays());
  controls.minZoom = f.zoom * .6;
  if (animate) flyTo(f.t, f.az, f.el, f.zoom);
  else { fly = null; setCam(f.t, f.az, f.el, f.zoom); }
  userMoved = false; markRoom('all');
}
function setCam(t, az, el, zoom) {
  controls.target.copy(t); camera.position.copy(t).addScaledVector(viewDir(az, el), CAM_D);
  if (zoom != null) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
  controls.update();
}
function rotateView(step) {   // 每次轉 45°，繞著目前畫面中心
  const { az, el } = camAngles(); viewAz = Math.round((az + step * Math.PI / 4) / (Math.PI / 4)) * (Math.PI / 4);
  flyTo(controls.target.clone(), viewAz, el, camera.zoom);
}

// ---------- nav (cells in three x/z) ----------
function navCells(x0, z0, x1, z1, on, test, fy = 0) {
  const S = nav.set(fy);
  for (let i = Math.floor(x0 / CELL); i < Math.ceil(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j < Math.ceil(z1 / CELL); j++) {
    const cx = (i + .5) * CELL, cz = (j + .5) * CELL; if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
    if (test && !test(cx, cz)) continue; const k = i + ',' + j; on ? S.add(k) : S.delete(k);
  }
}
function snap(x, z, fy = 0) { if (nav.free(x, z, fy)) return [x, z]; let b = [x, z], bd = 1e9;
  for (const k of nav.set(fy)) { const [i, j] = k.split(',').map(Number), cx = (i + .5) * CELL, cz = (j + .5) * CELL, d = (cx - x) ** 2 + (cz - z) ** 2; if (d < bd) { bd = d; b = [cx, cz]; } } return b; }
function astar(sx, sz, gx, gz, fy = 0) {
  const c = CELL, ci = v => Math.floor(v / c), [s0, s1] = snap(sx, sz, fy), [g0, g1] = snap(gx, gz, fy), Wk = nav.set(fy);
  const si = ci(s0), sj = ci(s1), gi = ci(g0), gj = ci(g1), k = (i, j) => i + ',' + j, open = new Map(), came = new Map(), G = new Map(), h = (i, j) => Math.hypot(i - gi, j - gj);
  G.set(k(si, sj), 0); open.set(k(si, sj), h(si, sj));
  const N = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let guard = 0;
  while (open.size && guard++ < 40000) { let bk = null, bf = 1e9; for (const [kk, f] of open) if (f < bf) { bf = f; bk = kk; }
    open.delete(bk); const [i, j] = bk.split(',').map(Number); if (i === gi && j === gj) break;
    for (const [di, dj] of N) { const ni = i + di, nj = j + dj, nk = k(ni, nj); if (!Wk.has(nk)) continue;
      if (di && dj && (!Wk.has(k(i + di, j)) || !Wk.has(k(i, j + dj)))) continue;
      const g = G.get(bk) + Math.hypot(di, dj); if (g < (G.get(nk) ?? 1e9)) { G.set(nk, g); came.set(nk, bk); open.set(nk, g + h(ni, nj)); } } }
  const gk = k(gi, gj); if (!came.has(gk) && gk !== k(si, sj)) return [[sx, sz], [gx, gz]];
  const cells = []; let cu = gk; while (cu) { cells.push(cu); cu = came.get(cu); } cells.reverse();
  const pts = cells.map(q => { const [i, j] = q.split(',').map(Number); return [(i + .5) * c, (j + .5) * c]; }); pts[0] = [s0, s1]; pts[pts.length - 1] = [g0, g1];
  const los = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (c * .4)); for (let t = 1; t < n; t++) { if (!nav.free(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n, fy)) return false; } return true; };
  const out = [pts[0]]; let a = 0; while (a < pts.length - 1) { let b = pts.length - 1; while (b > a + 1 && !los(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
  out.push([gx, gz]);
  return out;
}

// ---------- screens ----------
// Desk monitor in front of each seat: shows the agent's newest work, or a screensaver when they are away.
function addScreen(seat) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 216;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const yaw = seat.yaw_deg * Math.PI / 180, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), s0 = B2T(seat.position), p = s0.clone().addScaledVector(fwd, .86);
  const hd = new THREE.Group(); hd.position.set(p.x, 1.04 + groundAt(s0.x, s0.z, seat.fy) + (seat.lift > 0 ? seat.lift : 0), p.z); hd.rotation.y = yaw;
  hd.add(new THREE.Mesh(new THREE.PlaneGeometry(.56, .315), new THREE.MeshBasicMaterial({ map: tex })));
  const bez = new THREE.MeshStandardMaterial({ color: T.bezel, roughness: .5 });
  const bz = new THREE.Mesh(new THREE.BoxGeometry(.62, .37, .03), bez); bz.position.z = -.018; hd.add(bz);
  const st = new THREE.Mesh(new THREE.BoxGeometry(.05, .3, .05), bez); st.position.set(0, -.3, -.03); hd.add(st);
  hd.userData.deskScreen = seat.id; floor.env.group.add(hd);
  const scr = { seat, cv, ctx: cv.getContext('2d'), tex, sig: '', agent: null, holders: [hd] };
  floor.screens.set(seat.id, scr); drawOff(scr);
}
function drawOff(scr) { const x = scr.ctx; x.fillStyle = U.off; x.fillRect(0, 0, 384, 216); scr.tex.needsUpdate = true; scr.sig = 'off'; }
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
  const away = ag.mode === 'meet' ? '開會中' : ag.mode === 'rest' ? '休息中' : ag.mode === 'patrol' ? '巡檢中' : ag.mode === 'present' ? '報告中' : ag.mode === 'record' ? '錄製中' : ag.mode === 'call' ? '通話中' : ag.mode === 'train' ? '培訓中' : ag.mode === 'idle' ? '閒置' : '離開座位';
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
  const line = ag.mode === 'meet' && g.meetMsg ? g.meetMsg.meetingTitle : ag.mode === 'train' && g.trainWhat ? g.trainWhat : ag.mode === 'rest' && ag.activity ? ag.activity : actOf(g).topic;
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

// The big screen: one page every SLIDE_S seconds — the status board (everyone's state + today's ranking), then each
// meeting in progress, then the slides of meetings that ended (awaiting the teacher's ruling first).
function bigPages() {
  const live = lastMeetings.filter(q => q.open && meetAssign.has(q.id)).sort((a, b) => b.lastTs - a.lastTs).slice(0, 2);
  return [{ kind: 'kanban' }, ...(lastTodo && lastTodo.n ? [{ kind: 'todo' }] : []), ...live.map(q => ({ kind: 'live', q })), ...slideDeck()];
}
function drawBig() {
  const b = floor && floor.big; if (!b) return;
  const pages = bigPages(), i = ((slideIndex(performance.now() / 1000) % pages.length) + pages.length) % pages.length, page = pages[i];
  b.page = page; b.pageNo = [i + 1, pages.length]; b.meetingId = page.q ? page.q.id : null;
  if (page.kind === 'kanban') return drawKanban(b);
  if (page.kind === 'todo') return drawTodo(b);
  const sig = JSON.stringify(page.kind === 'live' ? ['live', page.q.id, page.q.msgs.length, page.q.title, i, pages.length] : ['slide', page.q.id, page.kind, page.from || 0, page.of, slideStatus(page.q)[0], i, pages.length]);
  if (sig === b.sig) return; b.sig = sig;
  const x = b.ctx; x.textBaseline = 'middle';
  if (page.kind === 'live') drawLive(x, page.q); else drawSlide(x, page);
  pageDots(x, b); b.tex.needsUpdate = true;
}
function pageDots(x, b) {   // which page of the rotation this is (bottom right)
  const [n, of] = b.pageNo; if (of < 2) return; x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.roundRect(1024 - 22 - of * 18, 552, of * 18 + 8, 18, 9); x.fill();
  for (let k = 0; k < of; k++) { x.fillStyle = k === n - 1 ? '#ffffff' : 'rgba(255,255,255,.45)'; x.beginPath(); x.arc(1024 - 10 - (of - k) * 18 + 4, 561, 5, 0, 7); x.fill(); }
}
function drawKanban(b) {
  const list = [...agents.values()].sort((a, b) => ORDER.indexOf(a.mode) - ORDER.indexOf(b.mode) || nickOf(a.group).localeCompare(nickOf(b.group)));
  const rank = [...agents.values()].sort((a, b) => (b.group.todayWork || 0) - (a.group.todayWork || 0) || (b.group.todayMeet || 0) - (a.group.todayMeet || 0) || nickOf(a.group).localeCompare(nickOf(b.group)));
  const sig = 'k' + JSON.stringify([list.map(a => [nickOf(a.group), a.mode, a.group.pending || 0, colorOf(a.group)]), rank.map(a => [a.key, a.group.todayWork || 0, a.group.todayMeet || 0]), b.pageNo, themeName]); if (sig === b.sig) return; b.sig = sig;
  const x = b.ctx; x.fillStyle = U.dBg; x.fillRect(0, 0, 1024, 576); x.textBaseline = 'middle';
  x.fillStyle = U.dInk; x.font = `800 34px ${F}`; x.fillText('研究室看板 · 代理人狀態', 36, 42);
  const cnt = {}; for (const a of list) cnt[a.mode] = (cnt[a.mode] || 0) + 1;
  x.font = `500 19px ${F}`; let cx = 440;
  for (const k of ORDER) if (cnt[k]) { const s = `${STATES[k].label} ${cnt[k]}`; x.fillStyle = css(STATES[k].tok) || '#ccc'; x.beginPath(); x.arc(cx, 44, 7, 0, 7); x.fill(); x.fillStyle = U.dInk2; x.fillText(s, cx + 12, 44); cx += x.measureText(s).width + 28; }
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
  pageDots(x, b); b.tex.needsUpdate = true;
}
const TODO_C = { '待裁示': 'warn', '待核准': 'warn', '會議請求': 'brand', '專案請求': 'brand', '卡住': 'bad', '會議逾期': 'bad', '拖太久': 'mute', '沒填 TEAM': 'mute' };
function drawTodo(b) {   // 老師待辦：等老師決定的事與卡住、逾期的事
  const td = lastTodo || { n: 0, lines: [] }, sig = 't' + JSON.stringify([td, b.pageNo, themeName]); if (sig === b.sig) return; b.sig = sig;
  const x = b.ctx; x.fillStyle = U.paper; x.fillRect(0, 0, 1024, 576); x.textBaseline = 'middle';
  x.fillStyle = U.warn; x.beginPath(); x.roundRect(40, 30, 64, 64, 18); x.fill();
  x.fillStyle = U.onBrand; x.font = `800 40px ${F}`; x.textAlign = 'center'; x.fillText(String(td.n), 72, 63); x.textAlign = 'left';
  x.fillStyle = U.ink; x.font = `800 42px ${F}`; x.fillText('老師待辦', 124, 50);
  x.fillStyle = U.mute; x.font = `500 22px ${F}`; x.fillText('點大螢幕 →「打開老師待辦」，可以直接核准、裁示或改正', 124, 84);
  x.fillStyle = U.line; x.fillRect(40, 116, 944, 2);
  td.lines.forEach(([tag, text], i) => { const y = 156 + i * 52;
    x.font = `800 20px ${F}`; const w = x.measureText(tag).width + 28; x.fillStyle = U[TODO_C[tag] || 'mute']; x.beginPath(); x.roundRect(40, y - 18, w, 36, 18); x.fill();
    x.fillStyle = U.onBrand; x.fillText(tag, 54, y + 1);
    x.fillStyle = U.ink; x.font = `500 26px ${F}`; x.fillText(wrapText(x, text, 940 - w - 20, 1)[0] || '', 40 + w + 18, y + 1); });
  if (td.more) { x.fillStyle = U.mute; x.font = `500 22px ${F}`; x.fillText(`還有 ${td.more} 件…`, 40, 156 + td.lines.length * 52); }
  pageDots(x, b); b.tex.needsUpdate = true;
}
function drawLive(x, q) {   // a meeting in progress: title, who, the last three messages
  const ag = q.agenda || {}, room = meetAssign.get(q.id);
  x.fillStyle = U.paper; x.fillRect(0, 0, 1024, 576);
  x.fillStyle = U.warn; x.beginPath(); x.roundRect(40, 34, 150, 52, 26); x.fill();
  x.fillStyle = U.onBrand; x.font = `800 30px ${F}`; x.fillText('會議中', 70, 61);
  x.fillStyle = U.ink; x.font = `800 44px ${F}`; x.fillText(wrapText(x, q.title, 780, 1)[0] || '', 210, 62);
  x.fillStyle = U.mute; x.font = `500 24px ${F}`;
  x.fillText(`${room ? room.label + ' · ' : ''}主持 ${ag.host ? partyName(ag.host) : '—'} · 與會 ${(ag.attendees || []).length} 人 · 發言 ${q.msgs.length} 則`, 40, 118);
  x.fillStyle = U.line; x.fillRect(40, 146, 944, 2);
  const recent = q.msgs.slice(-3);
  if (!recent.length) { x.fillStyle = U.mute; x.font = `500 30px ${F}`; x.fillText('等待與會代理人發言…', 40, 220);
    (ag.agenda || []).slice(0, 4).forEach((a, i) => { x.fillStyle = U.ink; x.font = `500 28px ${F}`; x.fillText(wrapText(x, `${i + 1}. ${a}`, 920, 1)[0] || '', 60, 290 + i * 48); }); }
  recent.forEach((m, i) => {
    const y = 186 + i * 128, who = m.from ? partyName(m.from) : '—';
    x.fillStyle = m.from && m.from.team === 'HUMAN' ? U.warn : U.accent; x.font = `800 28px ${F}`; x.fillText(who, 40, y);
    x.fillStyle = U.ink; x.font = `400 27px ${F}`; wrapText(x, m.content, 940, 2).forEach((l, k) => x.fillText(l, 40, y + 40 + k * 36));
  });
}

// Which room a meeting is held in: biggest meetings first, each takes the smallest free room that seats everyone;
// if none fits it takes the biggest free room; with no room left it shares the big room.
function assignMeetRooms() {
  meetAssign = new Map(); if (!floor) return;
  const rooms = floor.meets, size = q => (q.agenda && q.agenda.attendees || []).length;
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

function clearFloor() {
  if (!floor) return;
  scene.remove(floor.env.group);
  floor.env.group.traverse(o => { if (o.geometry) o.geometry.dispose(); for (const m of o.material ? [].concat(o.material) : []) { if (m.map) m.map.dispose(); if (m.alphaMap) m.alphaMap.dispose(); m.dispose(); } });
  nav.levels.clear(); floor = null;
}
// 場景要知道的人員組成（依 TEAM 分區；人資、其他 AI 有自己的區）
const peopleOf = g => ({ key: g.key, team: g.teamKey, label: g.team ? g.team.label : g.teamKey, ext: !!g.ext, hr: !!g.isHr, color: colorOf(g) });
// Build the scene for these agents (the office grows its desks with the head count).
function buildFloor(groups) {
  clearFloor();
  const env = SCENES[T.scene]({ count: groups.length, P: T.palette || {}, portrait: aspect < 1, people: groups.map(peopleOf), teamOrder: TEAM_ORDER, night: !!T.night });
  scene.add(env.group);
  const toA = (s, id, type, use) => ({ id, type, use, position: [s.x, -s.z, 0], yaw_deg: (s.rot || 0) * 180 / Math.PI, lift: s.y || 0, fy: s.fy || 0, deco: s.deco, desk: !!s.desk, room: s.room });
  floor = { env, rooms: [], screens: new Map(), bounds: env.bounds, portrait: aspect < 1 };
  for (const r of env.rooms) floor.rooms.push({ id: r.id, kind: r.kind, label: r.label, cap: r.cap, area: r.area, ys: r.ys, who: r.who || null,
    anchors: { seats: r.seats.map((s, i) => toA(s, r.id + ':seat' + i, 'SEAT')), door: toA(r.door, r.id + ':door', 'STAND') } });
  floor.office = floor.rooms.find(r => r.kind === 'office') || floor.rooms[0];
  // 辦公桌：場景標 desk 的座位（分好幾區，人資的座位在人資・培訓），沒標就是第一間辦公室的座位
  floor.desks = (env.desks || []).some(s => s.desk) ? floor.rooms.flatMap(r => r.anchors.seats.filter(s => s.desk)) : floor.office.anchors.seats;
  floor.meets = floor.rooms.filter(r => r.kind === 'meet').sort((a, b) => b.cap - a.cap); floor.meeting = floor.meets[0];
  floor.rest = env.rest.map((s, i) => toA(s, 'rest' + i, s.sit ? 'SEAT' : 'STAND', s.use));
  floor.stands = env.stands.map((s, i) => toA(s, 'stand' + i, 'STAND'));
  floor.patrol = env.patrol.map((s, i) => toA(s, 'patrol' + i, 'STAND'));
  floor.train = (env.train || []).map((s, i) => toA(s, 'train' + i, 'SEAT'));   // 培訓教室的座位
  floor.entry = env.entry ? toA(env.entry, 'entry', 'STAND') : null;            // 新來的人從大門走進來
  // walkable cells: inside the scene, minus furniture
  const [x0, z0, x1, z1] = env.bounds;
  navCells(x0, z0, x1, z1, true, env.walk); for (const [a, b, c, d] of env.blocks) navCells(a, b, c, d, false);
  for (const s of floor.desks) addScreen(s);
  // 小螢幕（人資・培訓顯示手冊與已讀、會議桌旁的顯示這間的會議）
  floor.boards = (env.boards || []).map(b => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), new THREE.MeshBasicMaterial({ map: tex }));
    mesh.position.set(b.x, b.y, b.z); mesh.rotation.y = b.rot || 0; mesh.userData.board = b.id; env.group.add(mesh);
    return { ...b, mesh, cv, ctx: cv.getContext('2d'), tex, sig: '' };
  });
  floor.todo = env.todo ? todoStack(env.todo) : null;
  // the big screen
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 576;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const S = env.screen, mesh = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.position.set(S.x, S.y, S.z); mesh.rotation.set(S.tilt || 0, S.rot || 0, 0, 'YXZ'); mesh.userData.screen = 'big'; env.group.add(mesh);   // tilt：往後仰（桌上模型的平板）
  floor.big = { mesh, cv, ctx: cv.getContext('2d'), tex, sig: '', w: S.w, h: S.h, page: null, pageNo: [1, 1] };
  // sun shadow covers the whole scene
  const hs = env.hs || T.view.hs || [0, 2], half = Math.max(x1 - x0, z1 - z0, hs[1] - hs[0]) / 2 + 4, sp = T.light.sunPos || [-10, 18, 8];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; sun.target.position.set(cx, 0, cz); sun.position.set(cx + sp[0], sp[1], cz + sp[2]);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 80 }); sun.shadow.camera.updateProjectionMatrix();
  applyGround(); renderRooms(); fit();
}
// 老師桌上的文件夾：一份＝一件老師待辦（最多疊 12 份），上面一個固定大小的牌子「老師待辦 N」；點了打開老師待辦
function todoStack(p) {
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.userData.todo = 1; floor.env.group.add(g);
  const folders = [];
  if (p.cards) {   // 桌上模型：老師的指令卡攤在桌上（兩排，一張＝一件待辦）
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 180; const x = cv.getContext('2d');
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 128, 180); x.fillStyle = '#f5c518'; x.fillRect(0, 0, 128, 42);
    x.fillStyle = '#3b2a10'; x.font = `800 26px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('指令', 64, 22);
    x.fillStyle = '#cfc7b8'; for (let i = 0; i < 5; i++) x.fillRect(16, 64 + i * 22, i === 4 ? 58 : 96, 7);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.MeshStandardMaterial({ color: '#f5c518', roughness: .6 }), face = new THREE.MeshStandardMaterial({ map: tex, roughness: .85 });
    const bg = new THREE.BoxGeometry(1.0, .05, 1.4), fg = new THREE.PlaneGeometry(.86, 1.22);
    for (let i = 0; i < 12; i++) { const c = new THREE.Group(), col = i % 6, row = Math.floor(i / 6);
      const m = new THREE.Mesh(bg, back); m.castShadow = true; c.add(m); const f = new THREE.Mesh(fg, face); f.rotation.x = -Math.PI / 2; f.position.y = .027; c.add(f);
      c.position.set((col - 2.5) * .95 + row * .4, .025 + i * .012, row * 1.1 - .55); c.rotation.y = (col - 2.5) * -.08 + Math.sin(i * 2.1) * .06; c.visible = false; g.add(c); folders.push(c); }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(6.4, .6, 3.2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .3; g.add(hit);
  } else {
    const cols = ['#e0a43a', '#d9694f', '#2a9db5', '#5b6bbd'], geo = new THREE.BoxGeometry(.3, .026, .23);
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[i % 4], roughness: .75 }));
      m.position.set(Math.sin(i * 2.3) * .016, .013 + i * .028, Math.cos(i * 1.7) * .012); m.rotation.y = Math.sin(i * 1.3) * .14; m.castShadow = true; m.visible = false; g.add(m); folders.push(m); }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(.6, .55, .5), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .22; g.add(hit);   // 好點一點
  }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); spr.renderOrder = 9; spr.center.set(.5, 0); spr.userData.todo = 1;
  spr.position.set(p.x, p.y + (p.cards ? 1.2 : .55), p.z + (p.cards ? .9 : 0)); floor.env.group.add(spr);
  return { g, folders, spr, ctx: cv.getContext('2d'), tex, sig: '' };
}
function todoDesk() {
  const s = floor && floor.todo; if (!s) return;
  const n = lastTodo ? lastTodo.n || 0 : 0, sig = n + '|' + themeName; if (sig === s.sig) return; s.sig = sig;
  s.folders.forEach((f, i) => { f.visible = i < Math.min(12, n); });
  const x = s.ctx, word = '老師待辦';
  x.clearRect(0, 0, 256, 64); x.fillStyle = n ? U.warn : 'rgba(84,94,106,.82)'; x.beginPath(); x.roundRect(6, 6, 244, 52, 26); x.fill();
  x.fillStyle = '#ffffff'; x.font = `800 27px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n ? `${word} ${n}` : `${word}：沒有`, 128, 33); x.textAlign = 'left';
  s.tex.needsUpdate = true;
}
// 培訓教室的螢幕：每份手冊目前的版本、等核准的新版、讀過的人數、公告、正在培訓的人（資料是 app.js 的 hrBoard）
function drawTrainBoard(b) {
  const hr = lastHr, live = [...agents.values()].filter(ag => ag.mode === 'train').map(ag => nickOf(ag.group)).sort();
  const sig = JSON.stringify([hr, live, themeName]); if (sig === b.sig) return; b.sig = sig;
  const x = b.ctx, W = 512; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.fillStyle = U.paper; x.fillRect(0, 0, W, 288);
  x.fillStyle = U.brandDark; x.fillRect(0, 0, W, 46);
  x.fillStyle = U.onBrand; x.font = `800 22px ${F}`; x.fillText('人資・培訓教室', 16, 24);
  if (hr) { x.font = `500 15px ${F}`; x.textAlign = 'right'; x.fillText('人資：' + hr.hr, W - 16, 24); x.textAlign = 'left'; }
  if (!hr) { x.fillStyle = U.mute; x.font = `500 19px ${F}`; x.fillText('手冊與已讀：輸入讀取密碼後顯示', 16, 100); b.tex.needsUpdate = true; return; }
  hr.docs.slice(0, 4).forEach((d, i) => { const y = 72 + i * 33;
    x.fillStyle = U.ink; x.font = `700 17px ${F}`; x.fillText(wrapText(x, d.title, 206, 1)[0] || '', 16, y);
    x.font = `700 14px ${F}`; x.fillStyle = d.v ? U.ok : U.mute; x.fillText(d.v ? 'v' + d.v : '尚無', 232, y);
    if (d.pending) { x.fillStyle = U.warn; x.fillText(`v${d.pending} 待核准`, 272, y); }
    if (d.required && d.v) { const bx = 372, bw = 76, k = hr.of ? Math.min(1, d.read / hr.of) : 0;
      x.fillStyle = U.line; x.fillRect(bx, y - 4, bw, 8); x.fillStyle = U.ok; x.fillRect(bx, y - 4, bw * k, 8);
      x.fillStyle = U.ink2; x.font = `500 13px ${F}`; x.textAlign = 'right'; x.fillText(`${d.read}/${hr.of}`, W - 14, y); x.textAlign = 'left'; } });
  x.fillStyle = U.line; x.fillRect(16, 204, W - 32, 2); x.font = `500 15px ${F}`;
  [hr.ann ? ['公告：' + hr.ann, U.warn] : null, [live.length ? '正在培訓：' + live.join('、') : '目前沒有人在培訓', live.length ? U.accent : U.mute],
    hr.props ? [`等整併的修訂提議 ${hr.props} 則`, U.ink2] : null].filter(Boolean).slice(0, 3).forEach(([t, c], i) => { x.fillStyle = c; x.fillText(wrapText(x, t, W - 32, 1)[0] || '', 16, 226 + i * 24); });
  b.tex.needsUpdate = true;
}
// 會議室牆上的螢幕：這間正在開的會（標題、主持、最新一則發言），沒有會議就顯示「空閒」與時間
function drawMeetBoard(b) {
  const r = floor.rooms.find(x => x.id === b.room), q = r && r.meetingId ? lastMeetings.find(m => m.id === r.meetingId) : null, clock = hhmm(Date.now());
  const sig = JSON.stringify(q ? [q.id, q.title, q.msgs.length, themeName] : ['idle', clock, r && r.cap, themeName]); if (sig === b.sig) return; b.sig = sig;
  const x = b.ctx, W = 512; x.textBaseline = 'middle'; x.textAlign = 'left';
  if (!q) {
    x.fillStyle = U.dBg; x.fillRect(0, 0, W, 288);
    x.fillStyle = U.dInk; x.font = `800 26px ${F}`; x.fillText(r ? r.label : '會議室', 26, 46);
    x.fillStyle = U.ok; x.font = `700 20px ${F}`; x.fillText('● 空閒', 26, 86);
    x.fillStyle = U.dInk; x.font = `800 72px ${F}`; x.fillText(clock, 24, 170);
    x.fillStyle = U.dMute; x.font = `500 16px ${F}`; x.fillText(`可坐 ${r ? r.cap : '—'} 人 · 會議依人數分到坐得下的最小房間`, 26, 244);
    b.tex.needsUpdate = true; return;
  }
  const ag = q.agenda || {}, last = q.msgs[q.msgs.length - 1];
  x.fillStyle = U.paper; x.fillRect(0, 0, W, 288);
  x.fillStyle = U.warn; x.beginPath(); x.roundRect(16, 14, 86, 34, 17); x.fill();
  x.fillStyle = U.onBrand; x.font = `800 18px ${F}`; x.fillText('會議中', 29, 32);
  x.fillStyle = U.ink; x.font = `800 22px ${F}`; x.fillText(wrapText(x, q.title, W - 132, 1)[0] || '', 114, 32);
  x.fillStyle = U.mute; x.font = `500 15px ${F}`; x.fillText(`主持 ${ag.host ? partyName(ag.host) : '—'} · 與會 ${(ag.attendees || []).length} 人 · 發言 ${q.msgs.length} 則`, 16, 72);
  x.fillStyle = U.line; x.fillRect(16, 92, W - 32, 2);
  if (last) { x.fillStyle = last.from && last.from.team === 'HUMAN' ? U.warn : U.accent; x.font = `800 18px ${F}`; x.fillText(last.from ? partyName(last.from) : '—', 16, 118);
    x.fillStyle = U.ink; x.font = `400 17px ${F}`; wrapText(x, last.content, W - 32, 5).forEach((l, i) => x.fillText(l, 16, 148 + i * 26)); }
  else { x.fillStyle = U.mute; x.font = `500 18px ${F}`; x.fillText('等待與會代理人發言…', 16, 122);
    (ag.agenda || []).slice(0, 4).forEach((a, i) => { x.fillStyle = U.ink; x.font = `500 16px ${F}`; x.fillText(wrapText(x, `${i + 1}. ${a}`, W - 40, 1)[0] || '', 24, 158 + i * 28); }); }
  b.tex.needsUpdate = true;
}
function drawBoards() { if (floor && floor.boards) for (const b of floor.boards) (b.kind === 'train' ? drawTrainBoard : drawMeetBoard)(b); }

const SKIN = 0xf0c8a4, PANTS = 0x2d3640;
const EYES = 0x1b1d26, BROWS = 0x3a2a22, MOUTH = 0x8a3b36, SHOES = 0x1d2127;
// A low-poly person. `look` (config.agents[].look) sets hair colour/style, clothes, skin and accessories.
// Optional look fields (all have defaults, so old configs still work):
//   pants 褲子、shoes 鞋子、eyes 眼睛、brows 眉毛（預設髮色）顏色；glasses 眼鏡、badge 識別證（true 或顏色）；height 身高倍率（0.85～1.15，預設 1）。
// Face, legs and blinking follow the 2026-11-03 meeting M202611031429y54f (plan B, command C20261103165839m9c0).
// 2026-11-29 老師選 A+B 卡通風格：Q 版比例（頭放大 1.6 倍、身體與腿變短）、卡通著色（三階明暗）、深色描邊、大眼睛加亮點與腮紅。
const TOON_RAMP = (() => { const t = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
const OUTLINE_C = 0x241f2b, OUTLINE_T = .016, HEAD_S = 1.6, HIP_Y = .36, PIECE_H = .07;   // PIECE_H：棋子底座的厚度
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
function makePerson(color, look = {}, piece = false) {   // piece：腳下是 TEAM 顏色的棋子底座（桌上模型），否則是一圈光環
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
  const ring = piece ? new THREE.Mesh(new THREE.CylinderGeometry(.36, .42, .07, 28), new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP }))
    : new THREE.Mesh(new THREE.RingGeometry(.34, .42, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
  if (piece) ring.position.y = -.035; else { ring.rotation.x = -Math.PI / 2; ring.position.y = .02; } ring.userData.noOutline = true; g.add(ring);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.045, .04, .1, 10), mat(0xffffff)); cup.position.set(0, -.27, -.03); cup.visible = false; armR.add(cup);
  const doc = new THREE.Mesh(new THREE.BoxGeometry(.2, .03, .27), mat(0xf2c14e)); doc.position.set(0, -.3, -.1); doc.visible = false; armR.add(doc);   // 交辦的文件夾
  dress({ g, head, torso, mat }, look);
  const om = outlineMat(); om.boxVariant = outlineMat(); om.boxVariant.uniforms.thick.value = 0; mats.push(om, om.boxVariant);
  addOutlines(g, om);
  g.traverse(o => { if (o.isMesh && !o.userData.noOutline && o !== ring) o.castShadow = true; });
  const height = Math.min(1.15, Math.max(.85, Number(look.height) || 1)); g.scale.setScalar(height);
  return { g, hips, torso, head, armL, armR, legL, legR, eyes, height, ring, cup, doc, mats, piece };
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
function setFaded(p, faded) { for (const m of p.mats) { m.transparent = faded; m.depthWrite = !faded; if (m.uniforms) m.uniforms.opacity.value = faded ? .42 : 1; else m.opacity = faded ? .42 : 1; } p.faded = faded; p.ring.visible = !faded; }

// Compact name tag: team-coloured pill with a state dot and the short name. Details live in the panel.
function makeLabel() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  spr.renderOrder = 10; spr.center.set(.5, 0);
  let sig = '';
  function set(d) {
    const s = JSON.stringify([d.name, d.abbr, d.full, d.teamColor, d.stateColor, d.faded]); if (s === sig) return; sig = s;
    ctx.clearRect(0, 0, 256, 64);
    const F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
    if (!d.full) {   // 一字圓章：TEAM 顏色的圓、白邊、右上角是狀態點
      const cx = 128, cy = 29, r = 25; ctx.globalAlpha = d.faded ? .55 : 1;
      ctx.fillStyle = d.teamColor; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(121, 51); ctx.lineTo(128, 61); ctx.lineTo(135, 51); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.arc(cx, cy, r - 2.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#0b141c'; ctx.font = `800 31px ${F}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.abbr || d.name.slice(0, 1), cx, cy + 1); ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx + 20, cy - 18, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.stateColor; ctx.beginPath(); ctx.arc(cx + 20, cy - 18, 7, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; out.frac = 62 / 256; tex.needsUpdate = true; return;
    }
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
  const out = { spr, set, frac: .5, hf: .8 }; return out;
}
// 頭像名牌（2026-12-15 試用）：TEAM 顏色的框裡放插畫頭像（依狀態換圖），右上角狀態點，拉近看底下加名字；閒置的人半透明。
const PIC_W = 192, PIC_H = 212, picCache = new Map();   // 網址 -> { img, ok, wait: [重畫的函式] }
function picImage(url, redraw) {
  let e = picCache.get(url);
  if (!e) { e = { img: new Image(), ok: false, bad: false, wait: [] }; picCache.set(url, e);
    e.img.onload = () => { e.ok = true; const w = e.wait; e.wait = []; w.forEach(f => f()); };
    e.img.onerror = () => { e.bad = true; const w = e.wait; e.wait = []; w.forEach(f => f()); };
    e.img.src = url; }
  if (!e.ok && !e.bad && !e.wait.includes(redraw)) e.wait.push(redraw);
  return e;
}
function makePic() {
  const cv = document.createElement('canvas'); cv.width = PIC_W; cv.height = PIC_H;
  const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;   // 縮小顯示時不要被 mipmap 糊掉
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  spr.renderOrder = 10; spr.center.set(.5, 0); spr.visible = false;
  let sig = '', last = null;
  const out = { spr, ready: false, frac: 184 / PIC_W, hf: .9, aspect: PIC_H / PIC_W };
  const redraw = () => { sig = ''; if (last) out.set(last); };
  out.set = d => {
    last = d; const pic = picImage(d.url, redraw); out.ready = pic.ok;
    const s = JSON.stringify([d.url, pic.ok, d.name, d.full, d.teamColor, d.stateColor, d.faded]); if (s === sig) return; sig = s;
    ctx.clearRect(0, 0, PIC_W, PIC_H); if (!pic.ok) return;
    ctx.globalAlpha = d.faded ? .6 : 1;
    ctx.fillStyle = d.teamColor; ctx.beginPath(); ctx.roundRect(4, 4, 184, 184, 24); ctx.fill();
    ctx.beginPath(); ctx.moveTo(80, 186); ctx.lineTo(96, 206); ctx.lineTo(112, 186); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(12, 12, 168, 168, 17); ctx.clip();
    ctx.drawImage(pic.img, 12, 12, 168, 168);
    if (d.full) {   // 拉近看：底下一條名字
      ctx.fillStyle = 'rgba(10,19,27,.72)'; ctx.fillRect(12, 142, 168, 38);
      ctx.fillStyle = '#ffffff'; ctx.font = `700 25px ${F}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let name = d.name; while (name.length > 1 && ctx.measureText(name).width > 156) name = name.slice(0, -1);
      ctx.fillText(name === d.name ? name : name + '…', 96, 162); }
    ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(12, 12, 168, 168, 17); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(170, 22, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = d.stateColor; ctx.beginPath(); ctx.arc(170, 22, 12, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; tex.needsUpdate = true;
  };
  return out;
}
// 頭像的四種狀態：app.js 依最新工作算好（g.picState）；沒有就從辦公室的狀態推
const PIC_OF = { work: 'working', call: 'working', record: 'working', present: 'working', patrol: 'working', train: 'working', meet: 'busy', rest: 'resting', idle: 'idle' };
const picUrlOf = (g, mode) => g.pic ? PIC_DIR + encodeURIComponent(g.pic) + '_' + (g.picState || PIC_OF[mode] || 'working') + '.jpg' : '';
const usePic = ag => nameMode === 'pic' && !!ag.pic && ag.pic.ready;
const tagOf = ag => usePic(ag) ? ag.pic : ag.label;   // 現在看得到的名牌
function dropTags(ag) { scene.remove(ag.label.spr); scene.remove(ag.bubble.spr); if (ag.pic) scene.remove(ag.pic.spr); }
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
const deskOf = new Map();   // key -> seat anchor (reassigned when the scene is rebuilt)
const held = new Map();     // anchor id -> key
let lastGroups = [], lastOpts = { fresh: new Set(), active: true }, firstPlacement = true;

const nickOf = g => g.nick || g.account.split('@')[0];
const abbrOf = g => ABBR.get(nickOf(g)) || [...nickOf(g).replace(/^[小阿](?=.)/, '')][0] || '?';
const partyName = q => window.cloudlogBridge && window.cloudlogBridge.name ? window.cloudlogBridge.name(q) : (q && (q.name || String(q.account || '').split('@')[0])) || '—';
function colorOf(g) { const m = /var\((--[\w-]+)\)/.exec(g.team ? g.team.hue : ''); return css(m ? m[1] : '--t5') || '#888'; }
function release(key) { for (const [id, k] of held) if (k === key) held.delete(id); }
function claim(key, list) { for (const a of list) { const h = held.get(a.id); if (!h || h === key) { held.set(a.id, key); return a; } } return null; }
// Seats by area: 人資 → 人資・培訓的人資座位、其他 AI → 夥伴 AI、有自己區的 TEAM → 那一區、其他人 → 專案・個人；同一區依暱稱排。
// 同一種人可以有好幾區（離岸風場的夥伴 AI 坐兩座平台）：座位接起來依序坐
const homeOf = new Map();    // key -> 他那一區（座位不夠時站在那一區）
function planSeats(groups) {
  deskOf.clear(); homeOf.clear();
  const mine = g => floor.rooms.filter(r => r.who && (g.isHr ? r.who.hr : g.ext ? r.who.ext : (r.who.teams || []).includes(g.teamKey)));
  const roomsOf = g => { const l = mine(g); return l.length ? l : [floor.rooms.find(r => r.who && r.who.rest) || floor.office]; };
  const by = new Map(); for (const g of groups) { const rs = roomsOf(g), k = rs.map(r => r.id).join(); if (!by.has(k)) by.set(k, { rs, list: [] }); by.get(k).list.push(g); }
  for (const { rs, list } of by.values()) { const seats = rs.flatMap(r => r.anchors.seats.filter(s => s.desk));
    list.sort((a, b) => nickOf(a).localeCompare(nickOf(b), 'zh-Hant')).forEach((g, i) => { const s = seats[i];
      if (s) deskOf.set(g.key, s); homeOf.set(g.key, s ? rs.find(r => r.anchors.seats.includes(s)) : rs[0]); }); }
}
function deskFor(ag) {   // 沒有座位（人比座位多）就站在自己那間的桌子旁邊
  if (!deskOf.has(ag.key)) { const r = homeOf.get(ag.key) || floor.office; deskOf.set(ag.key, jitter(r.anchors.seats.find(s => s.desk) || r.anchors.seats[0] || r.anchors.door, ag.key, 1.2)); }
  return deskOf.get(ag.key);
}
function jitter(a, key, r = .45) {
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0;
  const ang = (Math.abs(h) % 360) * Math.PI / 180;
  const [sx, sz] = snap(a.position[0] + Math.cos(ang) * r, -(a.position[1] + Math.sin(ang) * r), a.fy);
  return { ...a, id: a.id + '~', position: [sx, -sz, 0], shared: true };
}
// 休息去處：打亂順序；有島的場景（離岸風場）大約三分之二的時候先挑同一座平台或船上的（換島要坐交通船）
function restSpots(ag) {
  const pool = [...floor.rest].sort(() => Math.random() - .5), fy = ag.fy || 0, I = floor.env.islandAt, pos = ag.p.g.position, here = I ? I(pos.x, pos.z) : null;
  const same = I ? s => { const q = B2T(s.position); return I(q.x, q.z) === here; } : s => Math.abs((s.fy || 0) - fy) < .5;
  return Math.random() < .65 ? [...pool.filter(same), ...pool.filter(s => !same(s))] : pool;
}
function targetFor(ag) {
  const k = ag.key; release(k);
  switch (ag.mode) {
    case 'meet': { const mr = meetRoomOf(ag.group.meetMsg && ag.group.meetMsg.meeting_id).anchors; return claim(k, mr.seats) || jitter(mr.door, k, .8); }
    case 'present': return claim(k, floor.stands) || deskFor(ag);   // 在大螢幕前報告
    case 'train': return ag.group.isHr ? deskFor(ag) : claim(k, floor.train) || deskFor(ag);   // 到人資・培訓讀手冊（人資本來就坐在那裡；坐滿了就在座位上讀）
    case 'patrol': return jitter(floor.patrol[ag.step++ % floor.patrol.length], k + ag.step, .35);
    case 'rest': {   // rests at the desk; now and then goes out (steps, benches, flowers, under a tree…), then back
      if (ag.restPhase === 'desk' && Math.random() < .55) {
        const spot = claim(k, restSpots(ag));
        if (spot) { ag.restPhase = 'out'; ag.activity = spot.use || '休息'; return spot; }
      }
      ag.restPhase = 'desk'; ag.activity = ''; return deskFor(ag);
    }
    default: return deskFor(ag);   // work, call (在座位上講), record (在座位上錄)
  }
}
const groundAt = (x, z, fy) => floor && floor.env.heightAt ? floor.env.heightAt(x, z) : fy || 0;   // 離岸風場：平台、變電站、母船的甲板高度
// Route: A* on the walkable cells; to another island (離岸風場) walk to the dock and take the crew boat, the rest is found ashore.
function route(sx, sz, sfy, gx, gz) {
  const I = floor.env.islandAt;
  if (I) { const a = I(sx, sz), b = I(gx, gz);
    if (a != null && b != null && a !== b) { const d = floor.env.docks[a]; return [...astar(sx, sz, d.x, d.z, sfy).slice(1), { boat: a, to: b }]; } }
  return astar(sx, sz, gx, gz, sfy).slice(1);
}
function placeAt(ag, a) { const p = B2T(a.position); ag.fy = a.fy || 0; ag.gy = groundAt(p.x, p.z, ag.fy); ag.p.g.position.set(p.x, ag.gy, p.z); ag.path = []; arrive(ag, a); }
function goTo(ag, a) {
  ag.target = a; ag.seated = false; ag.walking = true;
  if (ag.boat) return;   // 在船上：上岸後再找路
  const p = B2T(a.position), cur = ag.p.g.position; ag.path = route(cur.x, cur.z, ag.fy, p.x, p.z);
}
function arrive(ag, a) {
  ag.walking = false; ag.target = a;
  ag.p.g.rotation.y = (a.yaw_deg || 0) * Math.PI / 180;
  ag.seated = a.type === 'SEAT' && !a.shared;
  const p = B2T(a.position); ag.p.g.position.x = p.x; ag.p.g.position.z = p.z;
  if (ag.ov) { const s = ag.ov.steps[ag.ov.i]; ag.wait = s.hold; if (s.say) say(ag, s.say, Math.min(s.hold, 4)); if (s.onArrive) s.onArrive(ag); return; }
  ag.wait = ag.mode === 'patrol' ? 2.5 + Math.random() * 2 : ag.mode === 'rest' ? (ag.restPhase === 'out' ? 25 + Math.random() * 25 : 40 + Math.random() * 110) : Infinity;
}

// ---------- viewer-driven actions (local only: nothing is written to Drive) ----------
const ACTIONS = [
  ['wave', '打招呼'], ['stretch', '伸懶腰'], ['rest', '去休息一下'], ['meet', '去會議室'],
  ['screen', '到大螢幕前報告'], ['patrol', '巡一圈'], ['desk', '回座位工作']
];
const ACT_NAME = Object.fromEntries(ACTIONS);
const now = () => clock.elapsedTime;
function say(ag, text, sec = 3) { ag.bubble.say(text, sec, now()); }
function planFor(ag, kind) {
  const k = ag.key; release(k);
  switch (kind) {
    case 'wave': return [{ anim: 'wave', hold: 3.5, say: '嗨！' }];
    case 'stretch': return [{ anim: 'stretch', hold: 3, say: '伸個懶腰～' }];
    case 'rest': { const spot = claim(k, restSpots(ag)) || jitter(floor.rest[0], k, .8);
      return [{ to: spot, anim: spot.type === 'SEAT' ? 'relax' : 'patrol', hold: 20, say: spot.use || '休息一下' }]; }
    case 'meet': return [{ to: claim(k, floor.meeting.anchors.seats) || jitter(floor.meeting.anchors.door, k, .8), anim: 'meet', hold: 25, say: '來開會' }];
    case 'screen': return [{ to: claim(k, floor.stands) || jitter(floor.stands[0], k, .5), anim: 'present', hold: 15, say: '我來報告一下' }];
    case 'patrol': return [...floor.patrol, floor.office.anchors.door].map((a, i) => ({ to: jitter(a, k + i, .35), anim: 'patrol', hold: 1.8 }));
    case 'desk': return [{ to: deskFor(ag), anim: 'work', hold: 40, say: '回來工作' }];
    case 'call': return [{ to: deskFor(ag), anim: 'call', hold: 20, say: '視訊通話中' }];
    case 'train': return [{ to: claim(k, floor.train) || deskFor(ag), anim: 'train', hold: 25, say: '來讀手冊' }];
  }
  return [];
}
ACT_NAME.train = '去人資・培訓';
function command(key, kind) {
  const ag = agents.get(key); if (!ag || !floor) return;
  const steps = planFor(ag, kind); if (!steps.length) return;
  ag.ov = { kind, steps, i: 0, label: ACT_NAME[kind] || kind }; ag.carry = false;
  setFaded(ag.p, false); runStep(ag);
}
function runStep(ag) {
  const s = ag.ov.steps[ag.ov.i], to = s.toFn ? s.toFn() : s.to;
  if (to) goTo(ag, to);
  else { ag.walking = false; ag.path = []; ag.wait = s.hold; if (s.say) say(ag, s.say, s.hold); }
}
function nextStep(ag) { if (++ag.ov.i < ag.ov.steps.length) runStep(ag); else endOverride(ag); }
function endOverride(ag) {
  if (!ag.ov) return;
  ag.ov = null; ag.carry = false; ag.restPhase = null; release(ag.key); setFaded(ag.p, ag.mode === 'idle'); goTo(ag, targetFor(ag));
}

function upsert(g, i) {
  let ag = agents.get(g.key);
  const mode = classify(g), color = colorOf(g);
  if (!ag) {
    const p = makePerson(new THREE.Color(color), g.look || {}, !!floor.env.piece); p.g.userData.key = g.key;
    const label = makeLabel(), bubble = makeBubble();
    ag = { key: g.key, group: g, p, label, bubble, mode, step: i, path: [], walking: false, wait: Infinity, phase: Math.random() * 6, seated: false, ov: null, fy: 0, gy: 0, carry: false, docUntil: 0 };
    scene.add(p.g); scene.add(label.spr); scene.add(bubble.spr); agents.set(g.key, ag);
    if (firstPlacement) placeAt(ag, targetFor(ag));
    else { const da = floor.entry || floor.office.anchors.door, d = B2T(da.position); ag.fy = da.fy || 0; ag.gy = groundAt(d.x, d.z, ag.fy); p.g.position.set(d.x, ag.gy, d.z); goTo(ag, targetFor(ag)); }   // 新來的人從大門（或辦公室門口）走進來
  } else { ag.group = g;
    if (ag.mode !== mode || (mode === 'meet' && meetKeyOf(g) !== ag.meetKey)) { ag.mode = mode; if (!ag.ov) goTo(ag, targetFor(ag)); } }   // a viewer action finishes first
  ag.meetKey = meetKeyOf(g);
  ag.mode = mode; ag.group = g;
  if (!(g.look && g.look.shirt)) ag.p.mats[0].color.set(color);
  ag.p.ring.material.color.set(color);
  setFaded(ag.p, mode === 'idle' && !ag.ov); ag.p.cup.visible = mode === 'rest';
  const topic = mode === 'meet' && g.meetMsg ? '說：' + g.meetMsg.content : mode === 'train' && g.trainWhat ? g.trainWhat : mode === 'rest' && ag.activity ? ag.activity : actOf(g).topic;
  ag.labelData = { team: g.team ? g.team.label : '—', teamColor: color, name: nickOf(g), abbr: abbrOf(g), state: STATES[mode].label,
    stateColor: css(STATES[mode].tok) || '#ccc', topic, faded: mode === 'idle' };
  ag.label.set({ ...ag.labelData, full: nameFull });
  ag.labelData.url = picUrlOf(g, mode);
  if (ag.labelData.url) { if (!ag.pic) { ag.pic = makePic(); scene.add(ag.pic.spr); } ag.pic.set({ ...ag.labelData, full: nameFull }); }
  else if (ag.pic) { scene.remove(ag.pic.spr); ag.pic = null; }
  const desk = deskFor(ag), scr = floor.screens.get(desk.id); if (scr) scr.agent = ag;
}
function relabelAll() { if (floor || lastGroups.length) update(lastGroups, lastOpts); }

function update(groups, opts = {}) {
  lastGroups = groups; lastOpts = { fresh: opts.fresh || new Set(), active: opts.active !== false, handoffs: opts.handoffs || lastOpts.handoffs }; lastMeetings = opts.meetings || lastMeetings; lastProjects = opts.projects || lastProjects; lastTodo = opts.todo || lastTodo;
  if (opts.hr !== undefined) lastHr = opts.hr;
  // 場景依 TEAM 分區，所以人員組成（誰是人資、其他 AI、各 TEAM 幾人）改變就重建
  const who = SCENES[T.scene].byTeam ? groups.map(g => g.isHr ? '*hr' : g.ext ? '*ext' : g.teamKey).sort().join() : groups.length;
  const sig = JSON.stringify([who, themeName, SCENES[T.scene].portrait ? aspect < 1 : 0]);
  if (sig !== layoutSig || !floor) {
    layoutSig = sig;
    for (const ag of agents.values()) { scene.remove(ag.p.g); dropTags(ag); }
    closeMenu();
    agents.clear(); deskOf.clear(); held.clear(); firstPlacement = true;
    buildFloor(groups);
  }
  const plan = [...deskOf.entries()].map(([k, a]) => k + a.id).join() ;
  planSeats(groups);
  if (plan && plan !== [...deskOf.entries()].map(([k, a]) => k + a.id).join()) for (const ag of agents.values()) if (!ag.ov && ag.target && /:seat/.test(ag.target.id)) goTo(ag, targetFor(ag));   // seating changed
  assignMeetRooms();
  const keep = new Set(groups.map(g => g.key));
  for (const [k, ag] of agents) if (!keep.has(k)) { scene.remove(ag.p.g); dropTags(ag); dropBoat(ag); release(k); agents.delete(k); }
  for (const scr of floor.screens.values()) scr.agent = null;
  groups.forEach((g, i) => upsert(g, i));
  for (const scr of floor.screens.values()) if (!scr.agent && scr.sig !== 'off') drawOff(scr);
  if (groups.length) firstPlacement = false;
  decorate(); todoDesk(); queueHandoffs(lastOpts.handoffs);
  if (floor.big) floor.big.sig = ''; drawBig(); drawBoards(); renderLegend();
}
// Seat decorations follow who sits there: chair / back panel in the TEAM colour, an「空位」sign on empty cells, the lamp on while working.
const mixHex = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const LIT = new Set(['work', 'call', 'record']);
function decorate() {
  if (!floor) return;
  const who = new Map(); for (const [k, a] of deskOf) { const ag = agents.get(k); if (ag) who.set(a.id, ag); }
  for (const s of floor.desks) {
    const d = s.deco; if (!d) continue; const ag = who.get(s.id), col = ag && colorOf(ag.group), on = !!ag && LIT.has(ag.mode);
    for (const [m, k, base] of d.tint || []) m.color.set(col ? mixHex(col, '#ffffff', k) : base);
    if (d.empty) d.empty.visible = !ag;
    if (d.lamp) { d.lamp.emissive.set(on ? ((T.palette || {}).lampOn || '#ffe39a') : '#000000'); d.lamp.emissiveIntensity = on ? 1 : 0; }
    if (d.glow) d.glow.visible = on;
  }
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
  const ro = document.createElement('button'); ro.type = 'button'; ro.textContent = '旋轉 45°'; ro.title = '從另一個角度看（也可以按住右鍵或用兩指旋轉）';
  ro.onclick = () => { if (floor) { closeMenu(); rotateView(1); } }; legend.append(ro);
  const t = document.createElement('button'); t.type = 'button'; t.textContent = NAME_TEXT[nameMode]; t.title = (HAS_PIC ? '名牌：頭像（插畫，依狀態換圖）→ ' : '名牌：') + '一字（拉近看自動換成全名）→ 全名 → 隱藏';
  t.onclick = () => { nameMode = NAME_MODES[(NAME_MODES.indexOf(nameMode) + 1) % NAME_MODES.length]; showNames = nameMode !== 'off'; try { localStorage.setItem('cloudlog.tags', nameMode); } catch {} renderLegend(); };
  legend.append(t);
  const lt = document.createElement('button'); lt.type = 'button'; lt.textContent = LITE ? '一般畫質' : (slowHint ? '畫面慢？試試輕量模式' : '輕量模式');
  lt.title = '輕量模式：降低解析度與更新頻率、不畫影子，較慢的電腦也順暢'; if (slowHint && !LITE) lt.classList.add('hot');
  lt.onclick = () => { LITE = !LITE; slowHint = false; try { localStorage.setItem('cloudlog.lite', LITE ? '1' : '0'); } catch {}
    renderer.setPixelRatio(pixelRatio()); renderer.shadowMap.enabled = !LITE; floor && floor.env.group.traverse(o => { if (o.material) o.material.needsUpdate = true; }); resize(); renderLegend(); };
  legend.append(lt);
  // 場景（離岸風場、桌上模型）與時間（白天、夜晚）：themes.js 的 family、night。config.js 自己加、標 hidden 的外觀只能用網址 ?theme= 打開，
  // 打開時按「場景」回到第一個場景
  const famOf = k => (THEMES[k] && THEMES[k].family) || k, fams = [...new Set(THEME_LIST.map(famOf))], hiddenNow = !THEME_LIST.includes(themeName);
  if (fams.length > 1 || (fams.length && hiddenNow)) { const sb = document.createElement('button'); sb.type = 'button'; sb.textContent = '場景：' + ((floor && floor.env.title) || T.label || themeName);
    sb.title = '切換辦公室場景（只改畫面，會議、指令等功能不變）';
    sb.onclick = () => { const next = fams[(fams.indexOf(famOf(themeName)) + 1) % fams.length];
      setTheme(THEME_LIST.find(k => famOf(k) === next && !!THEMES[k].night === !!T.night) || THEME_LIST.find(k => famOf(k) === next)); };
    legend.append(sb); }
  const twin = THEME_NAMES.find(k => k !== themeName && famOf(k) === famOf(themeName) && !!THEMES[k].night !== !!T.night && (hiddenNow || THEME_LIST.includes(k)));
  if (twin) { const nb = document.createElement('button'); nb.type = 'button'; nb.textContent = '時間：' + (T.label || (T.night ? '夜晚' : '白天'));
    nb.title = '切換白天／夜晚'; nb.onclick = () => setTheme(twin); legend.append(nb); }
  if (floor && floor.env.ground) {   // 地面：場景原本的（海面、桌面）→ 淺色 → 白色
    const gb = document.createElement('button'); gb.type = 'button'; gb.textContent = '地面：' + (GROUND_TEXT[groundMode] || floor.env.ground.name || '原本');
    gb.title = `地面顏色：${floor.env.ground.name || '原本'} → 淺色 → 白色（每個場景都適用）`;
    gb.onclick = () => { groundMode = GROUND_MODES[(GROUND_MODES.indexOf(groundMode) + 1) % GROUND_MODES.length]; try { localStorage.setItem('cloudlog.ground', groundMode); } catch {} applyGround(); renderLegend(); };
    legend.append(gb); }
  renderRooms();
  if (floor) { const caps = floor.meets.map(r => r.cap).join('／'), narrow = box.clientWidth < 560, title = floor.env.title || T.label;
    const offs = floor.rooms.filter(r => r.kind === 'office'), seats = offs.reduce((s, r) => s + r.anchors.seats.length, 0);
    info.textContent = narrow || !floor.env.summary ? `${title}・${T.label} · ${agents.size} 位代理人`
      : `${title}（${T.label}）：${floor.env.summary({ offices: offs.length, seats, meets: floor.meets.length, caps })} · ${agents.size} 位代理人`;
    if (!userMoved && !fly && overlays().join() !== fitInset) fit();   // 資訊列、按鈕列、圖例的高度變了（換行、多了按鈕）：重新把整個場景放進畫面
  }
}
// ---------- 跳到各區的按鈕列（2026-12-13 老師要的）：全景、各 TEAM 的區、專案・個人、夥伴 AI、會議室、大螢幕、老師、人資・培訓、咖啡角 ----------
const ROOM_ORDER = { office: 0, meet: 1, lobby: 2, boss: 3, train: 4, cafe: 5 };
const ROOM_SHORT = { lobby: '大螢幕', boss: '老師', train: '人資・培訓', cafe: '咖啡角' };
function roomChips() {   // [{ id, text, color, rooms }]：同一區分成兩座平台（id 加 ~2）合成一個按鈕
  const out = [], by = new Map();
  const list = floor.rooms.filter(r => r.area && ROOM_ORDER[r.kind] != null)
    .map((r, i) => ({ r, i })).sort((a, b) => ROOM_ORDER[a.r.kind] - ROOM_ORDER[b.r.kind] || a.i - b.i);
  for (const { r } of list) { const base = r.id.replace(/~\d+$/, '');
    if (by.has(base)) { by.get(base).rooms.push(r); continue; }
    const team = r.who && r.who.teams && r.who.teams.length === 1 ? r.who.teams[0] : null;   // TEAM 的區：按鈕前面一個 TEAM 顏色的點
    const ag = team && [...agents.values()].find(a => a.group.teamKey === team);
    const c = { id: base, text: ROOM_SHORT[r.kind] || r.label || r.id, color: ag ? colorOf(ag.group) : '', rooms: [r] };
    by.set(base, c); out.push(c); }
  return out;
}
function renderRooms() {
  if (!roomBar) return;
  if (!floor) { roomBar.replaceChildren(); roomSig = ''; return; }
  const chips = roomChips(), sig = JSON.stringify(chips.map(c => [c.id, c.text, c.color]));
  if (sig === roomSig) return; roomSig = sig;
  const mk = (id, text, color, run) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.room = id; b.setAttribute('aria-pressed', String(roomOn === id));
    if (color) { const i = document.createElement('i'); i.style.background = color; b.append(i); }
    b.append(text); b.title = id === 'all' ? '回到全景' : '飛到「' + text + '」'; b.onclick = run; return b; };
  roomBar.replaceChildren(mk('all', '全景', '', () => { closeMenu(); viewAz = null; fit(true); markRoom('all'); }),
    ...chips.map(c => mk(c.id, c.text, c.color, () => roomMenu(c.rooms[0], c.rooms))));
}
// 按鈕列比畫面寬（手機）時可以左右滑；右邊還有按鈕就加漸淡提示
const roomMore = () => { if (roomBar) roomBar.classList.toggle('more', roomBar.scrollLeft + roomBar.clientWidth < roomBar.scrollWidth - 4); };
if (roomBar) { roomBar.addEventListener('scroll', roomMore, { passive: true }); new ResizeObserver(roomMore).observe(roomBar); }
function markRoom(id) {
  roomOn = id; if (!roomBar) return;
  for (const b of roomBar.children) b.setAttribute('aria-pressed', String(b.dataset.room === id));
  const on = roomBar.querySelector('[aria-pressed="true"]'); if (on && id !== 'all') on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  roomMore();
}

// ---------- animation ----------
const clock = new THREE.Clock();
function animate(ag, dt, t) {
  const p = ag.p, ph = ag.phase;
  blink(p, t, ph);
  p.doc.visible = ag.carry || ag.docUntil > t;
  if (ag.walking && ag.path.length && !Array.isArray(ag.path[0])) startBoat(ag, ag.path.shift());   // 走到碼頭了：叫交通船
  if (ag.boat) { boatAnim(ag, dt, t); return; }
  if (ag.walking) {
    if (!ag.path.length) { arrive(ag, ag.target); }
    else {
      // 送交辦走快一點；離目的地（或碼頭）還很遠時也加快
      const [tx, tz] = ag.path[0], pos = p.g.position, dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz), end = ag.path.findLast(Array.isArray) || ag.path[0],
        rem = Math.hypot(end[0] - pos.x, end[1] - pos.z), sp = (ag.ov && ag.ov.kind === 'handoff' ? 1.9 : 1.3) * (1 + Math.min(.5, Math.max(0, (rem - 6) / 20))) * dt;
      if (d <= sp) { pos.x = tx; pos.z = tz; ag.path.shift(); } else { pos.x += dx / d * sp; pos.z += dz / d * sp; }
      if (d > 1e-3) p.g.rotation.y = Math.atan2(-dx, -dz);
      const sw = Math.sin(t * 9 + ph), gy = groundAt(pos.x, pos.z, ag.fy); ag.gy += (gy - ag.gy) * Math.min(1, dt * 12);
      p.g.position.y = ag.gy + (p.piece ? PIECE_H : 0) + Math.abs(sw) * .035; p.hips.rotation.x = 0; if (p.piece) p.ring.visible = !p.faded;
      p.armL.rotation.set(sw * .55, 0, 0); p.armR.rotation.set(ag.carry ? 1.0 : -sw * .55, 0, 0); p.head.rotation.set(0, 0, 0); p.torso.scale.y = 1; p.cup.visible = false;
      poseLegs(p, sw * .5, false);
      return;
    }
  }
  ag.gy = groundAt(p.g.position.x, p.g.position.z, ag.fy);
  if (p.piece) p.ring.visible = !p.faded && !ag.seated;   // 棋子底座：坐下時收起來
  p.g.position.y = ag.gy + (ag.seated ? .47 - HIP_Y * (p.height || 1) + (ag.target && ag.target.lift || 0) : p.piece ? PIECE_H : 0);   // 短腿的 Q 版人物坐下時把身體抬到座位高度
  p.hips.rotation.x = ag.seated ? Math.PI / 2 : 0; poseLegs(p, 0, ag.seated);
  p.head.rotation.set(0, 0, 0); p.armL.rotation.set(0, 0, 0); p.armR.rotation.set(0, 0, 0); p.torso.scale.y = 1;
  const m = ag.ov ? ag.ov.steps[ag.ov.i].anim : ag.mode === 'rest' ? (ag.restPhase === 'out' ? (ag.seated ? 'relax' : 'patrol') : 'sip') : ag.mode;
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
    case 'hand': p.armR.rotation.x = 1.45; p.armL.rotation.x = .25; p.head.rotation.x = .1; break;   // 把文件夾遞過去
    case 'train': p.armL.rotation.x = 1.05 + Math.sin(t * 1.1 + ph) * .05; p.armR.rotation.x = 1.12 + Math.max(0, Math.sin(t * .8 + ph)) * .3;   // 讀手冊：低頭看筆電，偶爾捲一下
      p.head.rotation.x = .28 + Math.sin(t * .6 + ph) * .05; p.head.rotation.y = Math.sin(t * .33 + ph) * .12; break;
    default: p.head.rotation.x = .35; p.armL.rotation.x = ag.seated ? .9 : 0; p.armR.rotation.x = ag.seated ? .9 : 0;
  }
  if (ag.wait !== Infinity) { ag.wait -= dt; if (ag.wait <= 0) { if (ag.ov) nextStep(ag); else goTo(ag, targetFor(ag)); } }
}
// 交通船（離岸風場）：每趟一艘小船從這座平台的碼頭開到那一座。下船梯（0.9 秒）→ 沿海上航道開過去 → 爬上碼頭，再找路到目的地
function startBoat(ag, it) {
  const env = floor.env, pts = env.boatPath(it.boat, it.to), obj = env.makeBoat(), pos = ag.p.g.position;
  obj.position.set(pts[0][0], env.seaY, pts[0][1]); obj.rotation.y = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); env.group.add(obj);
  ag.boat = { obj, pts, seg: 0, u: 0, phase: 'down', k: 0, fx: pos.x, fy0: pos.y, fz: pos.z, to: it.to };
}
function dropBoat(ag) { if (!ag.boat) return; const o = ag.boat.obj; if (o.parent) o.parent.remove(o); o.traverse(m => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); }); ag.boat = null; }
function boatAnim(ag, dt, t) {
  const p = ag.p, B = ag.boat, env = floor.env, pos = p.g.position, o = B.obj, bob = Math.sin(t * 2.1 + ag.phase) * .07, deck = env.seaY + (env.boatDeck || .55) + bob;
  p.hips.rotation.x = 0; p.head.rotation.set(0, 0, 0); p.armL.rotation.set(0, 0, 0); p.armR.rotation.set(ag.carry ? 1.0 : 0, 0, 0); p.torso.scale.y = 1; p.cup.visible = false; poseLegs(p, 0, false);
  o.position.y = env.seaY + bob; o.rotation.z = Math.sin(t * 1.6 + ag.phase) * .045;
  if (B.phase !== 'go') {   // 下船（碼頭 → 船）或上岸（船 → 碼頭）：0.9 秒，中間跳一下
    B.k = Math.min(1, B.k + dt / .9); const k = B.k, up = B.phase === 'up';
    const a = up ? [o.position.x, deck, o.position.z] : [B.fx, B.fy0, B.fz], b = up ? [B.dx, B.dy, B.dz] : [o.position.x, deck, o.position.z];
    pos.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(Math.PI * k) * .3, a[2] + (b[2] - a[2]) * k);
    if (Math.hypot(b[0] - a[0], b[2] - a[2]) > .05) p.g.rotation.y = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
    poseLegs(p, Math.sin(k * Math.PI * 3) * .4, false);
    if (k < 1) return;
    if (!up) { B.phase = 'go'; return; }
    dropBoat(ag); ag.fy = 0; ag.gy = pos.y = groundAt(pos.x, pos.z, 0); ag.walking = true;   // 上岸了：從碼頭找路
    const tp = B2T(ag.target.position); ag.path = route(pos.x, pos.z, 0, tp.x, tp.z); return;
  }
  let rem = (env.boatSpeed || 3.6) * dt;   // 沿航道開
  while (rem > 0 && B.seg < B.pts.length - 1) { const a = B.pts[B.seg], b = B.pts[B.seg + 1], L = Math.max(1e-3, Math.hypot(b[0] - a[0], b[1] - a[1])), left = (1 - B.u) * L;
    if (rem < left) { B.u += rem / L; rem = 0; } else { rem -= left; B.seg++; B.u = 0; } }
  const i = Math.min(B.seg, B.pts.length - 2), a = B.pts[i], b = B.pts[i + 1], u = B.seg > i ? 1 : B.u;
  o.position.x = a[0] + (b[0] - a[0]) * u; o.position.z = a[1] + (b[1] - a[1]) * u;
  const want = Math.atan2(b[0] - a[0], b[1] - a[1]); let d = want - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * Math.min(1, dt * 3);
  pos.set(o.position.x, deck, o.position.z); p.g.rotation.y = o.rotation.y + Math.PI;   // 站在船上面向船頭
  if (B.seg >= B.pts.length - 1) { const dk = env.docks[B.to]; Object.assign(B, { phase: 'up', k: 0, dx: dk.x, dz: dk.z, dy: groundAt(dk.x, dk.z, 0) }); }
}

// ---------- 交辦：代理人派給另一個代理人的指令（app.js 的 handoffsOf），派的人拿文件夾走過去（或用場景的 courier 送），對方說「收到！」 ----------
// 每件只播一次（記在瀏覽器）；一次一趟，同一個人派給好幾個人就順路一起送（最多 4 人）；打開看板時最多補播最近 6 件。
const HAND_KEY = 'cloudlog.handoffs', later = [];
let handSeen = new Set(), handQ = [], handAt = 4, lastHand = [];
try { handSeen = new Set(JSON.parse(localStorage.getItem(HAND_KEY) || '[]')); } catch {}
function markSeen(list) { for (const h of list) handSeen.add(h.id); try { localStorage.setItem(HAND_KEY, JSON.stringify([...handSeen].slice(-300))); } catch {} }
function queueHandoffs(list) {
  if (!list) return; lastHand = [...list].sort((a, b) => b.ts - a.ts);
  const fresh = list.filter(h => !handSeen.has(h.id) && !handQ.some(q => q.id === h.id)).sort((a, b) => a.ts - b.ts);
  const skip = fresh.slice(0, Math.max(0, fresh.length - 6)); markSeen(skip); handQ.push(...fresh.slice(skip.length));
}
function stepHandoffs(t) {
  for (let i = later.length - 1; i >= 0; i--) if (t >= later[i].t) { const f = later[i].fn; later.splice(i, 1); f(); }
  if (!handQ.length || t < handAt || !lastOpts.active) return;
  if (courier || [...agents.values()].some(ag => ag.ov && ag.ov.kind === 'handoff')) return;
  const from = handQ[0].from, batch = handQ.filter(q => q.from === from).slice(0, 4);
  handQ = handQ.filter(q => !batch.includes(q)); markSeen(batch); handAt = t + 3;
  const ag = agents.get(from); if (ag) deliver(ag, batch.filter(h => h.to !== from && agents.get(h.to)));
}
function nearSpot(to, key) {   // 收件人旁邊空著的地方（他正在走路就以他要去的地方為準）
  const a = to.target || { position: [to.p.g.position.x, -to.p.g.position.z, 0], fy: to.fy }, fy = a.fy || 0, c = B2T(a.position);
  for (const [dx, dz] of [[.8, .5], [-.8, .5], [0, .95], [.95, 0], [-.95, 0], [1.2, 1], [-1.2, 1], [0, -.95]]) {
    const x = c.x + dx, z = c.z + dz;
    if (nav.free(x, z, fy)) return { id: 'hand~' + key, type: 'STAND', position: [x, -z, 0], yaw_deg: Math.atan2(-(c.x - x), -(c.z - z)) * 180 / Math.PI, fy, shared: true };
  }
  return jitter({ id: 'hand', type: 'STAND', position: a.position, yaw_deg: 0, fy }, key, .9);
}
function deliver(ag, list) {
  if (!ag || !list.length || !floor) return;
  if (floor.env.courier) return sendCourier(ag, list);   // 桌上模型、離岸風場：不用走過去，指令卡（無人機）飛過去
  release(ag.key);
  const steps = list.map((h, i) => { const to = agents.get(h.to);
    return { toFn: () => nearSpot(to, ag.key), anim: 'hand', hold: 3.6, say: '交辦：' + h.title, onArrive: () => {
      const a = to.p.g.position, b = ag.p.g.position; ag.p.g.rotation.y = Math.atan2(-(a.x - b.x), -(a.z - b.z));
      later.push({ t: now() + 1.3, fn: () => { if (agents.get(to.key) !== to) return; say(to, '收到！', 3); to.docUntil = now() + 6; if (i === list.length - 1) ag.carry = false; } }); } }; });
  ag.ov = { kind: 'handoff', steps, i: 0, label: '送交辦給 ' + list.map(h => nickOf(agents.get(h.to).group)).join('、') };
  ag.carry = true; setFaded(ag.p, false); runStep(ag);
}

// 飛過去的交辦（場景的 courier：桌上模型是一張黃色指令卡、離岸風場是載著文件夾的無人機）：派的人伸手遞出，依序飛到每位收件人，到了對方說「收到！」
let courier = null;
function sendCourier(ag, list) {
  const legs = list.map(h => ({ h, to: agents.get(h.to) })).filter(l => l.to); if (!legs.length) return;
  legs.forEach(l => { l.sec = Math.max(1.4, .8 + ag.p.g.position.distanceTo(l.to.p.g.position) / 7); });
  const hold = .6 + legs.reduce((s, l) => s + l.sec + 1.1, 0) + .8;
  ag.ov = { kind: 'handoff', steps: [{ anim: 'hand', hold, say: '交辦：' + legs.map(l => l.h.title).join('、') }], i: 0, label: '送交辦給 ' + legs.map(l => nickOf(l.to.group)).join('、') };
  ag.carry = false; setFaded(ag.p, false); runStep(ag);
  courier = { from: ag, legs, i: 0, t0: now() + .6 };
}
function stepCourier(t) {
  const C = floor && floor.env.courier; if (!C) return;
  const c = courier; if (!c) { C.obj.visible = false; return; }
  if (t < c.t0) return;
  const L = c.legs[c.i], to = L && L.to;
  if (!to || agents.get(to.key) !== to || agents.get(c.from.key) !== c.from) { C.obj.visible = false; courier = null; return; }
  const a = c.from.p.g.position, b = to.p.g.position, k = Math.min(1, (t - c.t0) / L.sec), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  const h = (C.lift || 2) + a.distanceTo(b) * .12;
  C.obj.visible = true;
  C.obj.position.set(a.x + (b.x - a.x) * e, 1.1 + a.y + (b.y - a.y) * e + Math.sin(Math.PI * e) * h, a.z + (b.z - a.z) * e);
  C.obj.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); if (C.spin) C.spin(t);
  if (k < 1) return;
  say(to, '收到！', 3); to.docUntil = t + 6; c.i++; c.t0 = t + 1.1;
  if (c.i >= c.legs.length) { C.obj.visible = false; courier = null; }
}

renderer.setAnimationLoop(() => {
  const nowMs = performance.now(); if (LITE && nowMs - lastFrame < 1000 / 24) return;   // skip before getDelta so no time is lost
  lastFrame = nowMs;
  const dt = Math.min(clock.getDelta(), .1);
  if (document.hidden || box.hidden || !box.clientWidth || !onScreen || !floor) return;
  if (!LITE && !slow.shown) { if (!slow.t0) slow.t0 = nowMs; slow.n++;
    if (nowMs - slow.t0 > 5000) { slow.shown = true; if (slow.n / ((nowMs - slow.t0) / 1000) < 22) { slowHint = true; renderLegend(); } } }
  const t = clock.elapsedTime;
  floor.env.tick(t);
  if (t - (floor.scrT || 0) > (LITE ? 2 : .5)) { floor.scrT = t; for (const scr of floor.screens.values()) if (scr.agent) drawScreen(scr, scr.agent, t); drawBig(); drawBoards(); }
  if (floor.todo) { const s = 62 * pxWorld(); floor.todo.spr.scale.set(s, s / 4, 1); floor.todo.spr.visible = showNames; }
  // 一字名牌拉近看（每公尺超過 48 像素）自動換成全名，拉遠（低於 40）換回來
  const ppm = 1 / pxWorld(), full = nameMode === 'full' || ((nameMode === 'abbr' || nameMode === 'pic') && (nameFull ? ppm > 40 : ppm > 48));
  if (full !== nameFull) { nameFull = full; for (const ag of agents.values()) if (ag.labelData) { ag.label.set({ ...ag.labelData, full }); if (ag.pic) ag.pic.set({ ...ag.labelData, full }); } }
  const picPx = Math.max(aspect < 1 ? 38 : 44, Math.min(aspect < 1 ? 100 : 128, ppm * 1.5)) * pxWorld();   // 頭像名牌的寬度：拉近會跟著變大一點
  for (const ag of agents.values()) {
    animate(ag, dt, t);
    const gp = ag.p.g.position;
    const pic = usePic(ag);
    ag.label.spr.visible = showNames && !pic;
    ag.label.spr.position.set(gp.x, 1.42 * (ag.p.height || 1) + gp.y + (ag.labelDy || 0), gp.z);
    const s = (aspect < 1 ? 84 : 94) * pxWorld(); ag.label.spr.scale.set(s, s / 4, 1);
    if (ag.pic) { ag.pic.spr.visible = showNames && pic; ag.pic.spr.position.copy(ag.label.spr.position); ag.pic.spr.scale.set(picPx, picPx * ag.pic.aspect, 1); }
    const bb = ag.bubble; if (bb.spr.visible && t > bb.until) bb.spr.visible = false;
    if (bb.spr.visible) { bb.spr.position.copy(ag.label.spr.position); bb.spr.center.y = !showNames ? 0 : pic ? -(picPx * ag.pic.aspect * .92) / (s * 2 * 96 / 512) : -.75; bb.spr.scale.set(s * 2, s * 2 * 96 / 512, 1); }
  }
  stepHandoffs(t); stepCourier(t);
  declutter(dt);
  meetingTalk(t);
  stepFly(t);
  if (menu.el && menu.track) placeMenu();
  controls.update(); renderer.render(scene, camera);
});

// 名牌避讓：坐得很近的人名牌會疊在一起。每張畫面把名牌投影到螢幕上，由下往上排，被擋到的就往上推，再慢慢移過去。
const _v = new THREE.Vector3();
function declutter(dt) {
  if (!showNames) return;
  const h = box.clientHeight, w = box.clientWidth, list = [];
  for (const ag of agents.values()) {
    const tg = tagOf(ag), sp = tg.spr; _v.copy(sp.position); _v.y -= ag.labelDy || 0; _v.project(camera);
    list.push({ ag, x: (_v.x + 1) / 2 * w, y: (1 - _v.y) / 2 * h, w: sp.scale.x / pxWorld() * tg.frac + 4, h: sp.scale.y / pxWorld() * tg.hf });
  }
  list.sort((a, b) => b.y - a.y || a.x - b.x);
  const placed = [], k = pxWorld() / Math.max(.2, Math.cos(camAngles().el));
  for (const L of list) {
    let y = L.y;
    // 往上推到擋住的那個名牌上面，多留 1 px：剛好貼齊時浮點誤差會讓同一個名牌一直被判定擋住，第三個名牌就卡在第二個後面
    for (let i = 0; i < 8; i++) { const hit = placed.find(P => Math.abs(P.x - L.x) < (P.w + L.w) / 2 && y - P.y < L.h && P.y - y < P.h); if (!hit) break; y = hit.y - hit.h - 1; }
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
function stateText(ag) { return ag.ov ? '指揮中：' + ag.ov.label : STATES[ag.mode].label + (ag.mode === 'rest' && ag.activity ? '・' + ag.activity : ag.mode === 'train' && ag.group.trainWhat ? '・' + ag.group.trainWhat : ''); }
function personMenu(ag) {
  const items = [{ label: '查看紀錄與指令', cls: 'pri', run: () => { if (window.cloudlogBridge) window.cloudlogBridge.open(ag.key); } }, { sep: '讓他做…' }];
  for (const [k, name] of ACTIONS) items.push({ label: name, run: () => command(ag.key, k) });
  if (floor.train.length && !ag.group.isHr) items.splice(items.length - 1, 0, { label: ACT_NAME.train, run: () => command(ag.key, 'train') });   // 有人資・培訓的場景
  const h = lastHand.find(q => (q.from === ag.key || q.to === ag.key) && agents.get(q.from) && agents.get(q.to));
  if (h) { const other = agents.get(h.from === ag.key ? h.to : h.from);
    items.push({ label: h.from === ag.key ? `重播：交辦給 ${shortName(other)}` : `重播：${shortName(other)} 送來的交辦`, run: () => deliver(agents.get(h.from), [h]) }); }
  if (ag.ov) items.push({ label: '停止，回到自動', cls: 'mut', run: () => endOverride(ag) });
  showMenu(shortName(ag) + (ag.group.team ? ' · ' + ag.group.team.label : ''), stateText(ag), items, () => ag.p.g.position.clone().setY(1.2));
}

renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
// ---------- camera focus: clicking a room, the screen or a person brings the camera to it ----------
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
  const t = p.clone().addScaledVector(viewDir(az, el), -(p.y - .3) / Math.sin(el));
  flyTo(t, az, el, clampZoom(Math.max(camera.zoom, VIEW_H / near)));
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
function focusRoom(r) { focusArea([r]); }   // the whole room, seen from the current side
function focusArea(rs) {   // 好幾間一起（離岸風場分成兩座平台的區）
  const { az, el } = camAngles(), ys = rs.flatMap(r => r.ys || [0]);
  const box4 = [Math.min(...rs.map(r => r.area[0])) - .3, Math.min(...rs.map(r => r.area[1])) - .3, Math.max(...rs.map(r => r.area[2])) + .3, Math.max(...rs.map(r => r.area[3])) + .3];
  const f = frameBox(box4, az, el, 1.12, [Math.min(...ys), Math.max(...ys) + 1.6], overlays());
  flyTo(f.t, az, el, clampZoom(f.zoom));
}
const roomName = r => r.kind === 'meet' ? `${r.label}（${r.cap} 人）` : r.kind === 'office' && !r.who ? '辦公室' : r.label || '辦公室';
const inRoom = (r, v) => v.x >= r.area[0] && v.x <= r.area[2] && v.z >= r.area[1] && v.z <= r.area[3] && (!r.ys || (v.y > r.ys[0] - .4 && v.y < r.ys[r.ys.length - 1] + 2));
const backItem = () => ({ label: '回到全景', cls: 'mut', run: () => fit(true) });
function roomMenu(r, rs = [r]) {   // rs：同一區分成好幾塊（離岸風場的兩座平台）時一起看、一起列人
  focusArea(rs); markRoom(r.id.replace(/~\d+$/, ''));
  const here = [...agents.values()].filter(ag => rs.some(q => inRoom(q, ag.p.g.position)));
  const items = here.map(ag => ({ label: shortName(ag) + '（' + stateText(ag) + '）', dot: colorOf(ag.group),
    run: () => { focusPoint(ag.p.g.position.clone().setY(1), 8); personMenu(ag); return true; } }));
  if (!here.length) items.push({ label: '目前沒有人', disabled: true, run: () => {} });
  const br = window.cloudlogBridge;
  if (r.kind === 'meet' && r.meetingId) items.unshift({ label: '打開這場會議', cls: 'pri', run: () => { if (br) br.meetings(r.meetingId); } });
  if (r.kind === 'boss') items.unshift({ label: '打開老師待辦', cls: 'pri', run: () => { if (br && br.todo) br.todo(); } });   // 老師的桌上：文件夾＝待辦
  if (r.kind === 'train') items.unshift({ label: '打開人資頁', cls: 'pri', run: () => { if (br && br.hr) br.hr(); } });
  if (r.kind === 'lobby') items.unshift({ label: '看大螢幕', run: () => { screenMenu(floor.big.mesh); return true; } });
  items.push(backItem());
  const q = r.meetingId && lastMeetings.find(m => m.id === r.meetingId);
  const ex = Math.max(...rs.map(q => q.area[2])), ez = rs.reduce((s, q) => s + (q.area[1] + q.area[3]) / 2, 0) / rs.length;
  showMenu(roomName(r), q ? '會議中：' + q.title : here.length ? `${here.length} 位代理人在這裡` : '', items, () => new THREE.Vector3(ex, (r.ys ? r.ys[0] : 0) + 1, ez), false);
}
// 牆上的小螢幕（培訓教室、會議室）：轉到正面，選單打開人資頁或這場會議
function boardMenu(b) {
  if (!b) return;
  const f = focusFace(b.mesh, b.w, b.h), br = window.cloudlogBridge, items = [], narrow = aspect < 1;
  const r = floor.rooms.find(x => x.id === b.room), q = b.kind === 'meet' && r && r.meetingId ? lastMeetings.find(m => m.id === r.meetingId) : null;
  if (b.kind === 'train') items.push({ label: '打開人資頁', cls: 'pri', run: () => { if (br && br.hr) br.hr(); } });
  else if (q) items.push({ label: '打開這場會議', cls: 'pri', run: () => { if (br) br.meetings(q.id); } });
  else items.push({ label: '打開會議列表', run: () => { if (br) br.meetings('list'); } });
  if (r) items.push({ label: '看這一區', run: () => { roomMenu(r); return true; } });
  items.push(backItem());
  showMenu((r ? r.label : '會議室') + '的螢幕', b.kind === 'train' ? '手冊、已讀、公告' : q ? '會議中：' + q.title : '空閒', items,
    () => narrow ? f.c.clone().setY(f.c.y - b.h / 2) : f.c.clone().addScaledVector(f.right, b.w / 2 + .15), false, narrow);
}
function todoMenu() {   // 老師桌上的文件夾
  const s = floor.todo, n = lastTodo ? lastTodo.n || 0 : 0, br = window.cloudlogBridge, p = s.g.position.clone();
  focusPoint(p, 5);
  showMenu('老師的桌上', n ? `文件夾 ${n} 份＝老師待辦 ${n} 件` : '沒有待辦', [{ label: '打開老師待辦', cls: 'pri', run: () => { if (br && br.todo) br.todo(); } }, backItem()], () => p.clone().setY(p.y + .3), false);
}
const openPlan = () => { if (window.cloudlogBridge && window.cloudlogBridge.plan) window.cloudlogBridge.plan(); };
// Big screen menu: turn pages, open the meeting, approve a conclusion that awaits the ruling (admin), open the plan.
function bigItems(items, obj, confirm = false, msg = null) {
  const b = floor.big;
  if (slideFreeze == null) { slideFreeze = slideIndex(performance.now() / 1000); b.sig = ''; drawBig(); }
  const page = b.page, br = window.cloudlogBridge;
  const again = (c, m) => () => { const it = []; bigItems(it, obj, c, m); it.push(backItem()); const f = focusFace(obj, b.w, b.h), narrow = aspect < 1, fz = slideFreeze;
    showMenu('大螢幕', pageTitle(b.page), it, () => narrow ? f.c.clone().setY(f.c.y - b.h / 2) : f.c.clone().addScaledVector(f.right, b.w / 2 + .15), false, narrow); slideFreeze = fz; return true; };
  if (msg) items.push({ label: msg.text, cls: msg.bad ? 'mut' : 'pri', disabled: true, run: () => {} });
  if (page && page.kind === 'todo' && br && br.todo) items.push({ label: '打開老師待辦', cls: 'pri', run: () => br.todo() });
  if (page && page.q && page.kind !== 'live') {
    const r = br && br.ruling ? br.ruling(page.q.id) : null;
    if (r && r.awaiting && !msg) {
      if (!r.admin) items.push({ label: '管理登入後可在這裡核准', cls: 'pri', run: () => { if (br.login) br.login(); } });
      else if (!r.n) items.push({ label: '沒有待辦，到會議頁裁示', cls: 'pri', run: () => br.meetings(page.q.id) });
      else if (!confirm) items.push({ label: `核准執行（派出 ${r.n} 條指令）`, cls: 'pri', run: again(true) });
      else items.push({ label: `確定核准，派出 ${r.n} 條指令`, cls: 'pri', run: () => { br.approve(page.q.id).then(m => { b.sig = ''; drawBig(); again(false, m)(); }); return true; } },
        { label: '取消', run: again(false) });
      if (r.admin) items.push({ label: '修正後核准／不通過…', run: () => br.meetings(page.q.id) });
    }
  }
  const turn = d => () => { slideFreeze = slideIndex(performance.now() / 1000) + d; b.sig = ''; drawBig(); return again(false)(); };
  items.push({ label: '下一頁', run: turn(1) }, { label: '上一頁', run: turn(-1) });
  if (page && page.q) items.push({ label: '打開會議紀錄', run: () => { if (br) br.meetings(page.q.id); } });
  else items.push({ label: '打開會議列表', run: () => { if (br) br.meetings('list'); } });
  if (window.AGENT_OFFICE_PLAN) items.push({ label: '打開規劃頁', run: openPlan });
}
const pageTitle = p => !p ? '' : p.kind === 'kanban' ? '研究室看板：狀態與今日排名' : p.kind === 'todo' ? '老師待辦' : p.kind === 'live' ? '會議中：' + p.q.title : '會議簡報：' + p.q.title;
function screenMenu(obj) {
  const b = floor.big, f = focusFace(obj, b.w, b.h), items = [];
  bigItems(items, obj); items.push(backItem());
  const narrow = aspect < 1, fz = slideFreeze;
  showMenu('大螢幕', pageTitle(b.page), items, () => narrow ? f.c.clone().setY(f.c.y - b.h / 2) : f.c.clone().addScaledVector(f.right, b.w / 2 + .15), false, narrow);
  slideFreeze = fz;
}
function deskScreenMenu(seatId) {   // close-up of someone's desk monitor
  const scr = floor.screens.get(seatId); if (!scr) return;
  const f = focusFace(scr.holders[0], .56, .32, .55, 1.9), ag = scr.agent, items = [];
  if (ag) items.push({ label: '查看紀錄與指令', cls: 'pri', run: () => { if (window.cloudlogBridge) window.cloudlogBridge.open(ag.key); } },
    { label: '讓他做…', run: () => { personMenu(ag); return true; } });
  items.push(backItem());
  const narrow = aspect < 1;
  showMenu(ag ? shortName(ag) + ' 的螢幕' : '空座位', ag ? stateText(ag) : '', items, () => narrow ? f.c.clone().setY(f.c.y - .2) : f.c.clone().addScaledVector(f.right, .5), false, narrow);
}
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  if (!floor) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const targets = [...agents.values()].flatMap(ag => [ag.p.g, ...(showNames ? [tagOf(ag).spr] : [])]);
  targets.push(floor.big.mesh);
  for (const scr of floor.screens.values()) targets.push(...scr.holders);
  for (const b of floor.boards) targets.push(b.mesh);
  if (floor.todo) targets.push(floor.todo.g, ...(showNames ? [floor.todo.spr] : []));
  const hit = ray.intersectObjects(targets, true).find(h => h.object.visible);
  const tagged = k => { for (let o = hit && hit.object; o; o = o.parent) if (o.userData[k] != null) return o; return null; };
  if (hit) {
    let o;
    if (tagged('screen')) { screenMenu(floor.big.mesh); return; }
    if ((o = tagged('board'))) { boardMenu(floor.boards.find(b => b.id === o.userData.board)); return; }
    if (tagged('todo')) { todoMenu(); return; }
    o = tagged('key');
    const key = o ? o.userData.key : [...agents.values()].find(ag => ag.label.spr === hit.object || (ag.pic && ag.pic.spr === hit.object))?.key;
    const ag = key && agents.get(key);
    if (ag) { focusPoint(ag.p.g.position.clone().setY(1), 8); personMenu(ag); return; }
    if ((o = tagged('deskScreen'))) { deskScreenMenu(o.userData.deskScreen); return; }
  }
  // nothing clickable under the pointer: fly to the room that was clicked
  let room = null, best = 1e9;   // the nearest floor under the pointer that belongs to a room (each storey is its own plane)
  for (const rm of floor.rooms) for (const y of rm.ys || [0]) {
    const pt = new THREE.Vector3(); FLOOR_PLANE.constant = -y;
    if (ray.ray.intersectPlane(FLOOR_PLANE, pt) && inRoom(rm, pt.setY(y + .1))) { const d = pt.distanceTo(ray.ray.origin); if (d < best) { best = d; room = rm; } }
  }
  FLOOR_PLANE.constant = 0;
  if (room) roomMenu(room); else closeMenu();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.el) closeMenu(); });

// ---------- boot: the scenes are drawn in code, so the office is ready as soon as the data arrives ----------
resize();
window.cloudlogOffice = { update, command: (key, kind) => command(key, kind), handoff: h => deliver(agents.get(h.from), [h]), _debug: () => ({ agents, floor, camera, deskOf, renderer }) };
info.textContent = '等待資料…';
if (window.cloudlogBridge) window.cloudlogBridge.refresh();
