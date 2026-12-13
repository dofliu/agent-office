// 辦公室場景。2026-12-13 起是開放式的兩個場景，可以切換：離岸風場（js/wind.js）與桌上模型（js/table.js），共用的家具在 js/kit.js。
// 舊的三層樓、格子公寓、劇場式（以及更早的綠意溫室、積木小島）2026-12-13 已刪除，需要時從 Git 找回。全部用程式畫。
// 每個場景函式收 { count 代理人數, P 風格的 palette, portrait 直式畫面, people 每個人的 { key, team, label, ext, hr, color },
//   teamOrder（config.js 的 officeTeams）, night 夜晚 }，回傳 group 與位置資訊；人物、螢幕畫面、互動由 office.js 處理：
//   desks  座位 [{x, z, rot, fy, desk, room, deco}]（three 座標，x 東、z 南；rot = 人面向 -z 時為 0；fy 地板高度（目前都是 0）；
//          desk: true 辦公桌、room 在哪一區；deco 跟著座位主人變的裝飾：tint [[材質, 和白色混合比例, 沒人時的顏色]]、
//          empty 沒人時才顯示的「空位」牌、lamp 主人工作中才亮的燈、glow 燈下的光暈）
//   rooms  [{ id, kind, label, cap, who, seats, door:{x,z,fy}, area:[x0,z0,x1,z1], ys:[地板高度] }]
//          kind：office（TEAM 的區 o:<teamKey>、專案・個人 o:share、夥伴 AI o:partner；一區太大分成兩塊時 id 加 ~2）、meet（cap 幾人）、
//          lobby（大螢幕前的報告台）、boss（老師的桌子）、train（人資・培訓）、cafe（咖啡角）；
//          who 誰坐這區：{teams:[…]}、{rest:true}（專案・個人）、{ext:true}（其他 AI）、{hr:true}（人資）
//          （office.js 的「跳到」按鈕列依 kind 排：TEAM 的區、會議、大螢幕、老師、人資・培訓、咖啡角）
//   screen 大螢幕畫面的位置 {x, y, z, rot, w, h, tilt}（tilt 往後仰）；stands 站在螢幕前報告的位置；boards 小螢幕 [{id, x, y, z, rot, w, h}]
//   train  人資・培訓的培訓座位；todo 老師待辦的位置 {x, y, z, rot, cards}（cards: true 畫成桌上的指令卡）；entry 新來的人從哪裡走進來
//   rest   休息去處 [{x, z, rot, sit, y, fy, use}]；patrol 巡一圈的路線點
//   可走範圍 walk(x, z) 與 blocks（走不過去的長方形）；heightAt(x, z) 站的地面高度（離岸風場的甲板）
//   bounds／outline 全景範圍、hs 全景要放進畫面的高度範圍；tick(t) 每張畫面呼叫
//   title 場景名稱、summary(n) 資訊列的說明（n = { offices, seats, meets, caps }）、
//   ground { name, set(mode) } 地面（「地面」按鈕：mode = 'scene' 原本的、'light' 淺色、'white' 白色）、
//   piece 人物底下加棋子底座、courier { obj, spin(t), lift } 交辦時飛過去的東西（沒有就是人拿文件夾走過去）；
//   有好幾座島（離岸風場）時：islandAt(x, z) 在哪一座、docks 每座的碼頭、boatPath(a, b) 航道、makeBoat() 交通船（船頭朝 +z）、seaY、boatDeck、boatSpeed
// 場景函式可以標 portrait = true（直式、橫式畫面的配置不同，轉手機會重建）、byTeam = true（TEAM 組成改變才重建，不是看人數）。
import { table } from './table.js';
import { wind } from './wind.js';

export const SCENES = { wind, table };
