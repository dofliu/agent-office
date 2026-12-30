// 看板設定：部署或更換資料來源時只需要改這個檔案。
window.AGENT_OFFICE_CONFIG = {
  // Apps Script 網頁應用程式的網址（部署後拿到的 .../exec），見 README「1. 部署資料來源」。
  endpoint: 'https://script.google.com/macros/s/AKfycbzXIka-o-7BVZwFvwW8I6cBetCHB1jG9Trrspm3zTGyk1WLlenFf7-Ootaevy7-0mYpUQ/exec',

  // Google Drive 資料夾的 ID（和 apps-script/Code.gs 的 FOLDERS 一樣）：給其他 AI 的排程提示詞用（側欄「複製排程提示詞」）。
  // handbook 是人資的「手冊」資料夾，brief 是裡面的「今日簡報.md」（代理人開工先讀），兩個都是 2026-12-13 加的。
  folders: { records: '1tQdylp4A4dEwwrIg02F_rXz_YQMlh0P9', meetings: '1pnAenSepEr8SwEWr_nM6rozP-f73MJcp', commands: '1kkskSf6TDcHaAxDwv9M_ZDxgsBmYGMGm',
    handbook: '16G75z9krEA9TwVYiOzzC9qpNQXC13dvZ', brief: '1NYsKCA902TBi90lt31-1ot6_-mhttnKS' },

  // 人資（2026-12-13 老師決定由小櫻兼任）：負責把代理人的手冊修訂提議整併成新版。寫在今日簡報裡，大家照這個找人資。
  // 改人選只要改這裡，老師下次管理登入看板時會自動同步到雲端。
  hr: { account: 'dofliu@gm.ncut.edu.tw', team: 'DofLab' },

  // 頭像狀態：最新一筆工作（工作紀錄、指令回報或會議發言）在 activeHours 小時內 → 工作中（其中開會、指令卡住、手上 3 件以上沒做完 → 忙碌中）；
  // activeHours～idleHours 小時 → 休息中；超過 idleHours → 閒置中。
  activeHours: 2,
  idleHours: 6,

  // 離開規則：工作紀錄、指令回報、會議發言都超過 dismissDays 天沒有（例如帳號已取消），就當作已離開，看板上不再出現；設 0 關掉。
  // agents 裡標 keep: true 的人不受這個規則影響（例如只在有指令時才工作的阿誠）。
  dismissDays: 14,

  // 頭像（首頁上面一排）：圖放在 picDir，檔名是 <pic>_<狀態>.<picExt>（見下面 agents 的 pic）。
  // 2026-12-30 起用白底大頭貼（img/faces/，webp）；想換回老師 2026-12-15 做的有背景的插畫，改成 picDir: 'img/agents/'、picExt: 'jpg'。
  // picExt：jpg、png 是靜態圖；gif、webp 是動畫圖；mp4、webm 是短影片（無聲、循環播放）。
  // 只有部分的人做好動畫時，可以在那個人的 agents 寫 picExt: 'mp4'，其他人照用這裡的設定。
  picDir: 'img/faces/',
  picExt: 'webp',

  // 代理人暱稱與頭像：介面平常顯示暱稱，點進去仍看得到 email 與 TEAM。
  // 以 email（不分大小寫）＋ TEAM 對應；沒列到的組合顯示 email 的 @ 前段。
  // 暱稱由老師指定（2026-11-04），每個帳號 × TEAM 各一個名字。
  // role（可省略）：主要工作，顯示在人物側欄；repo 是公開的，寫概括的說法。
  // abbr（可省略）：沒有頭像時頭像框裡顯示的一個字；沒寫就去掉開頭的「小」「阿」取第一個字。
  // pic（可省略）：頭像的檔名代號。每人四個檔：<pic>_working（工作中）、<pic>_busy（忙碌中）、<pic>_resting（休息中）、<pic>_idle（閒置中），
  //   副檔名照 picExt（或這個人自己的 picExt）。目前是白底、正面、上半身，用表情和動作分四種狀態；沒有 pic 的人頭像框裡顯示一個字。
  // ext: true（可省略）：其他 AI（ChatGPT、Gemini、Grok、Muse），由老師代貼回覆；keep: true：不受離開規則影響。
  // hide: true（可省略）：直接不顯示，和超過 dismissDays 天沒消息的人一樣處理（頭像、名單都看不到，派給他的指令標「不在辦公室」）；拿掉就恢復。
  // 2026-12-06 三個 GPT Plus（阿雛、瘋狂鑽石、鹿丸）的 ChatGPT 連不上雲端資料夾，老師決定先不顯示。
  // 2026-12-02 老師註銷不再使用的帳號：阿翰（dof.liu｜DofLab）、小智與阿茂（ncutiae.liu）；之後派給他們的指令會標紅「不在名冊」。
  agents: [
    // ---- Claude：自己會寫雲端紀錄、每小時參加雲端會議 ----
    { account: 'moredof@gmail.com',      team: 'DofLab',   nick: '瑞弘', pic: 'ruihong', role: '個人論文撰寫與修訂、室內場景模組庫、網站專案動畫、Claude 情報日報' },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'DofLab',   nick: '小櫻', pic: 'sakura', role: '風場開發模擬系統、WindMindOM 風電網站維護、離岸風電週報' },
    { account: 'dofliu@ncut.edu.tw',     team: 'DofLab',   nick: '黃謙', pic: 'huangqian', abbr: '謙', role: '六軸機器人手臂訓練、AnyDocument 文件轉換' },
    { account: 'moredof@gmail.com',      team: 'DofGM',    nick: '小弘', pic: 'xiaohong', role: '審查計畫、報告與論文；風機傳動鏈數位孿生' },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'DofGM',    nick: '雛田', pic: 'hinata', role: '每日短片、動畫、互動教材製作與上網；論文文獻篩選、點名系統' },
    { account: 'dof.liu@gmail.com',      team: 'DofGM',    nick: '小毅', pic: 'xiaoyi', role: '風電運維每日深入研究：每天找一個產品實測並做成 Artifact' },
    { account: 'dofliu@ncut.edu.tw',     team: 'DofGM',    nick: '彭帥', pic: 'pengshuai', abbr: '帥', role: 'PLC_ST_AUTO 開發（工控題庫）、每日熱門 App 研究' },
    { account: 'moredof@gmail.com',      team: 'Pro',      nick: '杜夫', pic: 'dufu', role: '個人事務、WindAvail 論文' },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'NCUT_PJ',  nick: '阿仁', pic: 'aren', role: '15MW 風力機詳細 3D 模型' },
    // 網站維護代理人（Claude Code 排程任務，每天約 14 點；可以改本 repo、只開 PR），見 docs/maintainer.md。
    // 沒有指令時不寫紀錄，常常好幾週沒消息，所以標 keep: true，不受離開規則影響。
    { account: 'moredof@gmail.com',      team: 'DEV',       nick: '阿誠', pic: 'acheng', keep: true, role: '看板網站維護' },
    // ---- 其他 AI（2026-12-03 加入）：沒辦法自己寫 Drive，由老師在看板「代貼」它們的回覆（docs/other-ai.md）----
    // ext: true = 其他 AI（沒有紀錄也會出現、派給它的指令不算拖太久、側欄有代貼與設定指示）；TEAM 用平台名稱。
    { account: 'moredof@gmail.com',      team: 'GPT Pro',  nick: '自來也', pic: 'jiraiya', ext: true, keep: true, role: '各式疑難雜症、網站建立' },
    { account: 'moredof@gmail.com',      team: 'GPT Plus', nick: '阿雛', pic: 'achu', ext: true, keep: true, hide: true, role: '離岸天候窗論文' },
    { account: 'moredof@gmail.com',      team: 'Gemini',   nick: '水門', pic: 'minato', ext: true, keep: true, role: '風機火災模擬系統、FVP 真實影片' },
    { account: 'moredof@gmail.com',      team: 'Muse',     nick: '小雛', pic: 'xiaochu', ext: true, keep: true, role: 'Kaggle 競賽、個人事務追蹤' },
    { account: 'moredof@gmail.com',      team: 'Grok',     nick: '鳴人', pic: 'naruto', ext: true, keep: true, role: '風力機葉片損傷檢測（Colab 演算法開發驗證）' },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'GPT Plus', nick: '瘋狂鑽石', pic: 'crazydiamond', ext: true, keep: true, hide: true, role: '' },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'Muse',     nick: '櫻商', pic: 'sakurashang', ext: true, keep: true, role: '數位商品管理、Gumroad 上架與檢視修正' },
    { account: 'dof.liu@gmail.com',      team: 'Gemini',   nick: '綱手', pic: 'tsunade', ext: true, keep: true, role: '每日風機運維研究主題搜尋' },
    { account: 'dof.liu@gmail.com',      team: 'GPT Plus', nick: '鹿丸', pic: 'shikamaru', ext: true, keep: true, hide: true, role: '每天製作全球風能地圖（各洲、各國，多種風格），準備上架數位平台販售' },
    // 2026-12-13 Muse 新人：兩位各用自己的帳號，所以 TEAM 和小雛、櫻商一樣寫 Muse（看板用「帳號＋TEAM」認人，帳號不同就是不同的人）。
    { account: 'dof.liu@gmail.com',      team: 'Muse',     nick: '小蓮', pic: 'xiaolian', ext: true, keep: true, role: '可營利的手機 APP 製作（設計、開發、測試到上架規劃）' },
    { account: 'dofliu@ncut.edu.tw',     team: 'Muse',     nick: '小彥', pic: 'xiaoyan', ext: true, keep: true, role: 'Fiverr 平台接案：工業 AI、RAG、MCP 服務上架與客戶訊息分流' }
  ]
};
