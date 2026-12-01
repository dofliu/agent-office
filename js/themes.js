// 辦公室風格（2026-12 重新設計）：綠意溫室、積木小島兩個場景，畫法在 js/scenes.js。
// 預設用哪一個由 config.js 的 theme 決定；使用者在辦公室下方按「風格」可以切換（記在瀏覽器），網址加 ?theme=island 也可以。
// 每個風格只寫和 AGENT_OFFICE_THEME_BASE 不同的欄位。顏色一律寫 '#rrggbb'。
//   scene    scenes.js 裡的場景名稱
//   view     預設鏡頭方位角 az（0 = 從南邊看，正值往東轉）、俯角 el（弧度）、全景要放進畫面的高度範圍 hs（公尺）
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

window.AGENT_OFFICE_THEMES = {
  // ---- 綠意溫室：白色鋼構玻璃溫室、赤陶地磚、花圃、圓形涼亭 ----
  greenhouse: {
    label: '綠意溫室', scene: 'greenhouse',
    bg: '#e6efe6', view: { az: .35, el: .74, hs: [0, 2.6] },
    light: { sky: '#ffffff', floor: '#a89b80', ambient: 1.1, sun: '#fffbe8', sunPower: 1.6, sunPos: [-10, 18, 8] },
    palette: {
      tileA: '#c9b39a', tileB: '#c0a68a', steel: '#f3f3f0', glass: '#e3f3ea', wood: '#9c7150', bedWood: '#8a6a4a', soil: '#5d4532', deck: '#d8c7a8',
      desk: '#eadcc4', chairs: ['#6ea85a', '#e7a2b3', '#f2cf5b'], leaf: '#4f8a4a', pot: '#c96f4a', label: '#5f7563',
      flowers: ['#4f8a4a', '#6ea85a', '#3f7346', '#e7a2b3', '#f2cf5b']
    }
  },

  // ---- 積木小島：浮空小島、粉彩小屋、圓頂會議屋、復古大電視、蘑菇椅 ----
  island: {
    label: '積木小島', scene: 'island',
    bg: '#cfe8f7', view: { az: .45, el: .72, hs: [-1.5, 3.6] },
    light: { sky: '#ffffff', floor: '#b7a3c9', ambient: 1.15, sun: '#fff4e0', sunPower: 1.5, sunPos: [-8, 20, 10] },
    bubble: { bg: '#fffaf0', line: 'rgba(74,59,92,.5)', ink: '#3b2f4a' },
    palette: {
      grass: '#9fd48a', dirt: '#b98a6a', cloud: '#ffffff', path: '#f4ead8', wall: '#f6c9c4', cream: '#fff4e2', floor: '#f8e6c8',
      tables: ['#ffe08a', '#b8e0f0', '#c9e7b8', '#e6cdf2'], stools: ['#ff9e9e', '#8fc6ff'], tv: '#f2a65a', tvInk: '#4a3b5c', accent: '#ff8f6b',
      hutA: '#b8e0f0', hutB: '#c9e7b8', trunk: '#a0704a', leaf: '#6fbf73', leaf2: '#86cf7a', label: '#c4706a',
      flowers: ['#ff9e9e', '#ffe08a', '#ffffff', '#e6cdf2']
    },
    ui: {
      paper: '#fffaf0', slide: '#fffdf8', card: '#fdeedd', line: '#f0dcc6',
      ink: '#3b2f4a', inkHi: '#251c30', ink2: '#5a4b6c', mute: '#8a7b9c', mute2: '#b7aac5',
      brand: '#e0735a', brandDark: '#4a3b5c', onBrand: '#ffffff', accent: '#3d8fb8',
      dBg: '#2a2238', dBg2: '#332a44', dCard: '#3a3050', dLine: '#4c4066', dTrack: '#45395c',
      dInk: '#fff6ea', dInk2: '#e4d6ef', dMute: '#b9a8cf', dMute2: '#8f80a6', dAccent: '#ffb38a', gold: '#ffd36b',
      off: '#1f192a',
      saver1: '#ff9e9e', saver2: '#ffd8a8', saverInk: '#ffffff', saverInk2: '#fff3e6', saverInk3: '#fff0dd'
    }
  }
};
