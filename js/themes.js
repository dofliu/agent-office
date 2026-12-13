// 辦公室外觀（2026-12-13 第五版）：老師從六個開放式提案選了 3「離岸風場」（js/wind.js）和 5「桌上模型」（js/table.js），兩個都做、可以切換，
// 各有白天、夜晚。預設用哪一個由 config.js 的 theme 決定（目前 wind）；辦公室下方按「場景」「時間」切換（記在瀏覽器），網址加 ?theme=windNight 也可以。
// 三層樓（tower、towerNight）、格子公寓（cells）、劇場式（theater）標 hidden：按鈕不會切到，只能用網址 ?theme=tower 打開。
// 每個外觀只寫和 AGENT_OFFICE_THEME_BASE 不同的欄位。顏色一律寫 '#rrggbb'。
//   scene    scenes.js 裡的場景名稱
//   family   同一個場景的白天、夜晚寫一樣的名字（「場景」按鈕依這個切換，「時間」按鈕在同一個 family 裡切換）
//   label    這個外觀的名字（白天、夜晚…；資訊列與「時間」按鈕顯示）
//   sky      背景的漸層（由上到下）；沒寫就用 bg 單色
//   night    夜晚：場景開燈、天色變暗
//   view     預設鏡頭方位角 az（0 = 從南邊看，正值往東轉）、俯角 el（弧度）、全景要放進畫面的高度範圍 hs（公尺，場景有給就用場景的）；
//            elP 直式畫面（手機）的俯角（沒寫就至少 0.9）、elMin 使用者最低能壓到的俯角（預設 0.3）
//   palette  場景本身的配色，欄位依場景而不同（預設值在 tower.js 的 DEF、table.js 的 TDEF、wind.js 的 WDEF）
//   ui       螢幕畫面（大螢幕、座位螢幕、牆上的小螢幕）的配色
window.AGENT_OFFICE_THEME_BASE = {
  bg: '#e6efe6',
  light: { sky: '#ffffff', floor: '#a89b80', ambient: 1.1, sun: '#fffbe8', sunPower: 1.6, sunPos: [-10, 18, 8] },
  view: { az: .4, el: .72 },
  frame: '#2a2f36', bezel: '#2a2f36',
  tag: { bg: 'rgba(255,255,255,.94)', line: 'rgba(20,32,43,.35)', ink: '#14202b' },
  bubble: { bg: '#ffffff', line: 'rgba(20,32,43,.45)', ink: '#14202b' },
  ui: {
    // 亮底畫面：會議簡報、座位主螢幕、培訓教室與會議室的螢幕
    paper: '#f6f8f4', slide: '#ffffff', card: '#eef3ea', line: '#d6ded0',
    ink: '#18241b', inkHi: '#0b140e', ink2: '#33433a', mute: '#5d6f63', mute2: '#9aaa9f',
    brand: '#3f7f52', brandDark: '#1f4430', onBrand: '#ffffff', accent: '#b0602f',
    ok: '#2c8547', warn: '#b8700c', bad: '#c0392b',
    // 暗底畫面：大螢幕的看板頁、空閒的會議室螢幕
    dBg: '#101a14', dBg2: '#16231b', dCard: '#17261d', dLine: '#284033', dTrack: '#22382b',
    dInk: '#e6f2e9', dInk2: '#bcd0c2', dMute: '#8fa999', dMute2: '#6c8577', dAccent: '#7fd49a', gold: '#ffd166',
    off: '#0d1410',
    saver1: '#2f6b45', saver2: '#7cb98a', saverInk: '#ffffff', saverInk2: '#e3f2e7', saverInk3: '#c2dccb'
  }
};

// 暖木配色（舊的格子公寓、劇場式共用）
const WARM_WOOD = {
  floor: '#e6d7bd', floor2: '#d8c6a6', line: '#d3c1a2', wall: '#f6f2e8', trim: '#b9a88c', desk: '#f4efe4', leg: '#5d6470', chair: '#8a929c',
  glass: '#bfe6f2', rug: '#efe4cf', plant: '#4f8a4a', pot: '#c96f4a', ground: '#a7d08f', path: '#e9dfcb', slab: '#d9cdb6', frame: '#2a2f36',
  label: '#9a8466', sofa: '#9fb4c8', panel: '#ece5d6', emptyBg: '#e3dccd', emptyInk: '#8a7f6c', sign: '#5d6470', signInk: '#ffffff',
  steel: '#8d96a0', lamp: '#d9d4c8', lampOn: '#ffe39a', carFloor: '#6b7480'
};
// 三層樓的鏡頭：從南南西斜上方看（樓層間距配合這個俯角，北牆的窗與螢幕不會被上一層的樓板擋住）
const TOWER_VIEW = { az: -.26, el: .47, elP: .55, elMin: .2 };
// 桌上模型的鏡頭：從南邊斜上方看整盤（手機直式看得更正上方一點）
const TABLE_VIEW = { az: 0, el: .88, elP: .98, elMin: .35 };
// 離岸風場的鏡頭：從南邊斜上方看整座風場（風機葉片朝東西，從這個方向看是側面，不擋人）
const WIND_VIEW = { az: 0, el: .9, elP: .98, elMin: .35 };
window.AGENT_OFFICE_THEMES = {
  // ---- 離岸風場：研究室是海上的一座風場；白天藍天大海，夜晚平台、變電站與運維母船點燈，風機頂上的紅燈閃 ----
  wind: {
    label: '白天', scene: 'wind', family: 'wind',
    bg: '#8fc3e4', sky: ['#8fc3e4', '#d3eaf6', '#edf6fa'], view: WIND_VIEW,
    light: { sky: '#ffffff', floor: '#3c7fa6', ambient: 1.0, sun: '#fff6e8', sunPower: 1.7, sunPos: [-14, 26, 12] }
  },
  windNight: {
    label: '夜晚', scene: 'wind', family: 'wind', night: true,
    bg: '#0b1630', sky: ['#070f24', '#10213f', '#1b3358'], view: WIND_VIEW,
    light: { sky: '#9fb2dc', floor: '#132a40', ambient: .55, sun: '#c3d0f5', sunPower: .42, sunPos: [-10, 22, 8] },
    palette: { sea: '#14395a', foam: '#cfe3f2', deck: '#9aa4ae', topDeck: '#96a3b0', lampOn: '#ffd88a', glow: '#ffcf7a' },
    ui: { saver1: '#1f3550', saver2: '#3f6a8a', saverInk2: '#dbe8f5', saverInk3: '#b8cbe0' }
  },
  // ---- 桌上模型：研究室是老師桌上的一盤六角格桌遊；白天窗光、夜晚只有檯燈 ----
  table: {
    label: '白天', scene: 'table', family: 'table',
    bg: '#5a3d2a', view: TABLE_VIEW,
    light: { sky: '#fff6ea', floor: '#7a5a40', ambient: 1.0, sun: '#fff0d8', sunPower: 1.7, sunPos: [-10, 22, 12] }
  },
  tableNight: {
    label: '夜晚', scene: 'table', family: 'table', night: true,
    bg: '#1d1510', view: TABLE_VIEW,
    light: { sky: '#8d97b8', floor: '#2e2119', ambient: .5, sun: '#b9c6ee', sunPower: .32, sunPos: [10, 20, -6] },
    palette: { top: '#6e4a31', lampOn: '#ffd88a' },
    ui: { saver1: '#3a2a1d', saver2: '#7a5a3a', saverInk2: '#f1e3d0', saverInk3: '#d8c2a6' }
  },
  // ---- 以下是舊場景，只能用網址 ?theme= 打開。三層樓・晨光：早上的陽光從東南邊照進來，天空淡藍到米色 ----
  tower: {
    label: '晨光', scene: 'tower', family: 'tower', hidden: true,
    bg: '#d5e6ef', sky: ['#9cc8e6', '#d9e8ee', '#fbe9d2'], view: TOWER_VIEW,
    light: { sky: '#ffffff', floor: '#b8a88a', ambient: 1.05, sun: '#fff0d4', sunPower: 1.75, sunPos: [14, 13, 11] },
    palette: { sky: ['#a9cfe8', '#f7e7d3'], lampOn: '#ffe1a0' }
  },
  // ---- 三層樓・夜班：天黑了，室內開燈，窗外是夜景與城市的燈 ----
  towerNight: {
    label: '夜班', scene: 'tower', family: 'tower', night: true, hidden: true,
    bg: '#141c33', sky: ['#0b1430', '#1b2647', '#2a3558'], view: TOWER_VIEW,
    light: { sky: '#aab8e0', floor: '#2b3048', ambient: .62, sun: '#c3cff5', sunPower: .5, sunPos: [-9, 16, 10] },
    palette: { sky: ['#0b1430', '#2a3558'], ground: '#5d8a63', ground2: '#527a58', lampOn: '#ffd88a', glow: '#ffcf7a', led: '#fff0d2' },
    ui: { saver1: '#1f3550', saver2: '#3f6a8a', saverInk2: '#dbe8f5', saverInk3: '#b8cbe0' }
  },
  // ---- 舊配置（2026-12-05）：1 劇場式、7 格子公寓，只能用網址 ?theme= 打開 ----
  theater: {
    label: '劇場式', scene: 'theater', hidden: true,
    bg: '#efe8da', view: { az: 0, el: .92, hs: [0, 4.4] },
    light: { sky: '#ffffff', floor: '#b3a58a', ambient: 1.05, sun: '#fff8ea', sunPower: 1.5, sunPos: [-8, 18, 10] },
    palette: WARM_WOOD
  },
  cells: {
    label: '格子公寓', scene: 'cells', hidden: true,
    bg: '#dcebf2', view: { az: 0, el: .24, elP: .24, elMin: .12 },
    light: { sky: '#ffffff', floor: '#b3a58a', ambient: 1.15, sun: '#fff8ea', sunPower: 1.35, sunPos: [-7, 15, 16] },
    palette: WARM_WOOD
  }
};
