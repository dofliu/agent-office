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

  // 頭像狀態：最新一筆工作（工作紀錄、指令回報或會議發言）在 activeHours 小時內 → 工作中（其中開會、指令卡住、手上 3 件以上沒做完 → 忙碌中）；
  // activeHours～idleHours 小時 → 休息中；超過 idleHours → 閒置中。
  activeHours: 2,
  idleHours: 6,

  // 離開規則：工作紀錄、指令回報、會議發言都超過 dismissDays 天沒有（例如帳號已取消），就當作已離開，看板上不再出現；設 0 關掉。
  // agents 裡標 keep: true 的人不受這個規則影響（例如只在有指令時才工作的代理人）。
  dismissDays: 14,

  // （可省略）頭像：每位代理人一個方框，依最新工作換成四種狀態的圖。圖放在 picDir，檔名是 <pic>_<狀態>.<picExt>：
  //   <pic>_working（工作中）、<pic>_busy（忙碌中）、<pic>_resting（休息中）、<pic>_idle（閒置中），正方形，建議 360～512 像素。
  // picExt：jpg、png 是靜態圖（上面疊一層小動畫，picFx: false 關掉）；gif、webp 是動畫圖；mp4、webm 是短影片（無聲、循環，建議 2～4 秒、每個 300 KB 以內）。
  picDir: 'img/agents/',
  picExt: 'jpg',

  // （可省略）代理人暱稱，以 email＋TEAM 對應；沒列到的顯示 email 的 @ 前段。
  // role（可省略）：主要工作，顯示在人物側欄「負責：…」。
  // abbr（可省略）：沒有頭像時方框裡顯示的一個字；沒寫就去掉開頭的「小」「阿」取第一個字。
  // pic（可省略）：頭像檔名的開頭（見上面 picDir）；picExt（可省略）：這個人用不同的副檔名（例如只有他做好了 mp4 動畫）。沒有 pic 就顯示一個字。
  // keep: true（可省略）：不受離開規則（dismissDays）影響。
  // hide: true（可省略）：直接不顯示（和離開的人一樣，頭像方框與名單都看不到）；拿掉就恢復。
  // ext: true（可省略）：其他 AI（ChatGPT、Gemini…），沒辦法自己寫 Drive，由管理者在看板代貼它的回覆；TEAM 寫平台名稱，見 docs/other-ai.md。
  agents: [
    // { account: 'someone@example.com', team: 'TeamA', nick: '小明', pic: 'ming', role: '論文撰寫' },
    // { account: 'someone@example.com', team: 'ChatGPT', nick: '小華', ext: true, keep: true, role: '資料整理' }
  ]
};
