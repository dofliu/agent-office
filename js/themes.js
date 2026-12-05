// 辦公室風格（2026-12-05 第三版）：1 號劇場式、7 號格子公寓兩種配置，畫法在 js/scenes.js。
// 預設用哪一個由 config.js 的 theme 決定；使用者在辦公室下方按「風格」可以切換（記在瀏覽器），網址加 ?theme=cells 也可以。
// 每個風格只寫和 AGENT_OFFICE_THEME_BASE 不同的欄位。顏色一律寫 '#rrggbb'。
//   scene    scenes.js 裡的場景名稱
//   view     預設鏡頭方位角 az（0 = 從南邊看，正值往東轉）、俯角 el（弧度）、全景要放進畫面的高度範圍 hs（公尺）；
//            elP 直式畫面（手機）的俯角（沒寫就至少 0.9）、elMin 使用者最低能壓到的俯角（預設 0.3）
//   palette  場景本身的配色（地板、牆、家具、植物…），欄位依場景而不同
//   ui       螢幕畫面（大螢幕、座位螢幕）的配色
window.AGENT_OFFICE_THEME_BASE = {
  bg: '#e6efe6',
  light: { sky: '#ffffff', floor: '#a89b80', ambient: 1.1, sun: '#fffbe8', sunPower: 1.6, sunPos: [-10, 18, 8] },
  view: { az: .4, el: .72 },
  frame: '#2a2f36', bezel: '#2a2f36',
  tag: { bg: 'rgba(255,255,255,.94)', line: 'rgba(20,32,43,.35)', ink: '#14202b' },
  bubble: { bg: '#ffffff', line: 'rgba(20,32,43,.45)', ink: '#14202b' },
  ui: {
    // 亮底畫面：會議簡報、座位主螢幕
    paper: '#f6f8f4', slide: '#ffffff', card: '#eef3ea', line: '#d6ded0',
    ink: '#18241b', inkHi: '#0b140e', ink2: '#33433a', mute: '#5d6f63', mute2: '#9aaa9f',
    brand: '#3f7f52', brandDark: '#1f4430', onBrand: '#ffffff', accent: '#b0602f',
    ok: '#2c8547', warn: '#b8700c', bad: '#c0392b',
    // 暗底畫面：大螢幕的看板頁
    dBg: '#101a14', dBg2: '#16231b', dCard: '#17261d', dLine: '#284033', dTrack: '#22382b',
    dInk: '#e6f2e9', dInk2: '#bcd0c2', dMute: '#8fa999', dMute2: '#6c8577', dAccent: '#7fd49a', gold: '#ffd166',
    off: '#0d1410',
    saver1: '#2f6b45', saver2: '#7cb98a', saverInk: '#ffffff', saverInk2: '#e3f2e7', saverInk3: '#c2dccb'
  }
};

// 暖木配色（兩種配置共用）
const WARM_WOOD = {
  floor: '#e6d7bd', floor2: '#d8c6a6', line: '#d3c1a2', wall: '#f6f2e8', trim: '#b9a88c', desk: '#f4efe4', leg: '#5d6470', chair: '#8a929c',
  glass: '#bfe6f2', rug: '#efe4cf', plant: '#4f8a4a', pot: '#c96f4a', ground: '#a7d08f', path: '#e9dfcb', slab: '#d9cdb6', frame: '#2a2f36',
  label: '#9a8466', sofa: '#9fb4c8', panel: '#ece5d6', emptyBg: '#e3dccd', emptyInk: '#8a7f6c', sign: '#5d6470', signInk: '#ffffff',
  steel: '#8d96a0', lamp: '#d9d4c8', lampOn: '#ffe39a', carFloor: '#6b7480'
};
window.AGENT_OFFICE_THEMES = {
  // ---- 1 劇場式：三排弧形座位面向北牆大螢幕，兩間玻璃會議室在螢幕兩側 ----
  theater: {
    label: '劇場式', scene: 'theater',
    bg: '#efe8da', view: { az: 0, el: .92, hs: [0, 4.4] },
    light: { sky: '#ffffff', floor: '#b3a58a', ambient: 1.05, sun: '#fff8ea', sunPower: 1.5, sunPos: [-8, 18, 10] },
    palette: WARM_WOOD
  },
  // ---- 7 格子公寓：每人一格、前面是陽台走廊、東側玻璃電梯；頂樓會議樓層，屋頂大螢幕 ----
  cells: {
    label: '格子公寓', scene: 'cells',
    bg: '#dcebf2', view: { az: 0, el: .24, elP: .24, elMin: .12 },
    light: { sky: '#ffffff', floor: '#b3a58a', ambient: 1.15, sun: '#fff8ea', sunPower: 1.35, sunPos: [-7, 15, 16] },
    palette: WARM_WOOD
  }
};
