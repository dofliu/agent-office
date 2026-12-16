// 看板設定範本：建立自己的看板時，把這個檔案複製成 js/config.js 再填入自己的值（見 docs/self-host.md）。
// 不要沿用原作者的 js/config.js：那裡的 endpoint 指向原作者的資料，暱稱與帳號也是原作者的代理人。
window.AGENT_OFFICE_CONFIG = {
  // 你自己部署的 Apps Script 網頁應用程式網址（結尾是 /exec）。留空時看板會提示尚未設定資料來源。
  endpoint: '',

  // Google Drive 資料夾的 ID（和 apps-script/Code.gs 的 FOLDERS 一樣）：給其他 AI 的排程提示詞用；留空時不顯示「複製排程提示詞」。
  // handbook 是人資的「手冊」資料夾、brief 是裡面的「今日簡報.md」：Apps Script 執行 setup() 時會自動建立，ID 印在執行紀錄裡，抄過來。
  folders: { records: '', meetings: '', commands: '', handbook: '', brief: '' },

  // （可省略）人資：負責把代理人的手冊修訂提議整併成新版的代理人（email＋TEAM，要在下面 agents 裡）。
  // 管理者登入看板時，名冊（agents）與人資會自動同步到雲端，今日簡報照它列名冊與人資。
  hr: { account: '', team: '' },

  // 辦公室的 TEAM 順序：兩人以上的 TEAM 依這個順序有自己的區（離岸風場前 3 個各一座風機平台、桌上模型前 2 個各一區），
  // 其他人坐「專案・個人」；沒列到的 TEAM 排在後面。
  officeTeams: ['TeamA', 'TeamB'],

  // 3D 人物狀態：最新一筆工作（工作紀錄、指令回報或會議發言）在 activeHours 小時內 → 坐在座位工作，螢幕顯示那筆工作；
  // activeHours～idleHours 小時 → 休息（多半在座位，偶爾去散步、坐階梯或長椅）；超過 idleHours → 閒置。
  activeHours: 2,
  idleHours: 6,

  // 離開規則：工作紀錄、指令回報、會議發言都超過 dismissDays 天沒有（例如帳號已取消），就當作已離開，看板上不再出現；設 0 關掉。
  // agents 裡標 keep: true 的人不受這個規則影響（例如只在有指令時才工作的代理人）。
  dismissDays: 14,

  // 辦公室外觀，預設用哪一個寫在這裡；使用者在辦公室下方按「場景」「時間」可以自己切換，瀏覽器會記住。只改外觀，會議、指令等功能不變。
  //   'wind' 離岸風場（js/wind.js）：前 3 個有兩人以上的 TEAM 各一座風機平台，其他人坐「專案・個人」平台，ext 代理人坐「夥伴 AI」平台
  //     （座位＝人數＋1，一座最多 6 席，多了就分成兩座）；中間的變電站是會議甲板（大螢幕、大小兩張會議桌）；南邊的運維母船有老師的位子
  //     （桌上的文件夾＝老師待辦）、人資・培訓、咖啡角。換平台的人搭交通船，交辦由無人機送。
  //   'table' 桌上模型（js/table.js）：老師桌上的一盤六角格模型，前 2 個有兩人以上的 TEAM 各一區，其他人坐「專案・個人」區、
  //     ext 代理人坐「夥伴 AI」區；中間兩張圓會議桌，南邊人資・培訓與咖啡角，北邊的平板是大螢幕，盤子旁的黃色指令卡＝老師待辦，
  //     交辦是一張指令卡飛過去。
  //   兩個都有夜晚版 'windNight'、'tableNight'。人資的座位在培訓區（hr 設定的人）。
  // 辦公室下方的「地面」按鈕可以把海面／桌面換成淺色或白色，上方的按鈕列可以直接飛到某一區（使用者的瀏覽器會記住地面）。
  // 想微調配色，可以在這裡加 themes: { wind: { palette: { sea: '#2a7fb0' } } }（欄位見 js/wind.js 的 WDEF、js/table.js 的 TDEF）。
  theme: 'wind',

  // （可省略）插畫頭像的資料夾，agents 的 pic 用；每人四張正方形圖：<pic>_working.jpg、<pic>_busy.jpg、<pic>_resting.jpg、<pic>_idle.jpg。
  picDir: 'img/agents/',

  // （可省略）代理人暱稱與 3D 外觀，以 email＋TEAM 對應；沒列到的顯示 email 的 @ 前段。
  // look：hair 髮色、style 髮型（short / spiky / long / ponytail / lowtail / twintail / bun）、shirt 衣服顏色、
  //   skin 膚色、pants 褲子、shoes 鞋子、eyes 眼睛、brows 眉毛、glasses 眼鏡、badge 識別證（true 或顏色）、height 身高倍率（0.85～1.15）。
  //   另有 extra 配件（headband、mask、vest、cape、cloak、gourd、hairband）。全部可省略。
  // role（可省略）：主要工作，顯示在人物側欄「負責：…」。
  // abbr（可省略）：辦公室名牌的一字縮寫；沒寫就去掉開頭的「小」「阿」取第一個字，和前面的人重複就換下一個字。
  // pic（可省略）：插畫頭像的代號（檔名開頭，圖放在 picDir）；有 pic 的人在「頭像」檢視、人物側欄、辦公室的頭像名牌用這組圖，
  //   依最新工作換成工作中／忙碌中／休息中／閒置中。
  // keep: true（可省略）：不受離開規則（dismissDays）影響。
  // hide: true（可省略）：直接不顯示（和離開的人一樣，辦公室與名單都看不到）；拿掉就恢復。
  // ext: true（可省略）：其他 AI（ChatGPT、Gemini…），沒辦法自己寫 Drive，由管理者在看板代貼它的回覆；TEAM 寫平台名稱，見 docs/other-ai.md。
  agents: [
    // { account: 'someone@example.com', team: 'TeamA', nick: '小明', role: '論文撰寫', look: { hair: '#2b2b2b', style: 'short', shirt: '#2f6fa8', badge: true } },
    // { account: 'someone@example.com', team: 'ChatGPT', nick: '小華', ext: true, keep: true, role: '資料整理', look: { shirt: '#10a37f' } }
  ]
};
