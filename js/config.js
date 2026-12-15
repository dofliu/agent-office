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

  // 辦公室的 TEAM 順序：兩人以上的 TEAM 依這個順序有自己的區（離岸風場前 3 個各一座風機平台、桌上模型前 2 個各一區），
  // 其他人坐「專案・個人」；沒列到的 TEAM 排在後面。
  officeTeams: ['DofLab', 'DofGM', 'NCUT_PJ', 'GPT Pro', 'GPT Plus', 'Gemini', 'Grok', 'Muse'],

  // 3D 人物狀態：最新一筆工作（工作紀錄、指令回報或會議發言）在 activeHours 小時內 → 坐在座位工作，螢幕顯示那筆工作；
  // activeHours～idleHours 小時 → 休息（多半在座位，偶爾去散步、坐階梯或長椅）；超過 idleHours → 閒置。
  activeHours: 2,
  idleHours: 6,

  // 離開規則：工作紀錄、指令回報、會議發言都超過 dismissDays 天沒有（例如帳號已取消），就當作已離開，看板上不再出現；設 0 關掉。
  // agents 裡標 keep: true 的人不受這個規則影響（例如只在有指令時才工作的阿誠）。
  dismissDays: 14,

  // 辦公室外觀（2026-12-13 第五版）：'wind' 離岸風場（js/wind.js）、'table' 桌上模型（js/table.js），各有夜晚版 'windNight'、'tableNight'，
  // 預設用哪一個寫在這裡。使用者在辦公室下方按「場景」「時間」可以自己切換，瀏覽器會記住。只改外觀，會議、指令等功能不變。
  // 辦公室下方的「地面」按鈕可以把海面／桌面換成淺色或白色，「跳到」按鈕列可以直接飛到某一區（都記在使用者的瀏覽器，不用設定）。
  // 舊的三層樓、格子公寓、劇場式 2026-12-13 已刪除（舊網址 ?theme=tower 會改看這裡的預設）。
  // 想微調配色，可以在這裡加 themes: { wind: { palette: { sea: '#2a7fb0' } } }（欄位見 js/wind.js 的 WDEF、js/table.js 的 TDEF）。
  theme: 'wind',

  // 插畫頭像的資料夾（agents 的 pic 欄位用；2026-12-15 試用）。
  picDir: 'img/agents/',

  // 代理人暱稱與 3D 外觀：介面平常顯示暱稱，點進去仍看得到 email 與 TEAM。
  // 以 email（不分大小寫）＋ TEAM 對應；沒列到的組合顯示 email 的 @ 前段。
  // look（可省略）：hair 髮色、style 髮型（short / spiky / long / ponytail / lowtail / twintail / bun）、shirt 衣服顏色、
  //   skin 膚色、pants 褲子、shoes 鞋子、eyes 眼睛、brows 眉毛（預設同髮色）、glasses 眼鏡、badge 識別證（true 或顏色）、
  //   height 身高倍率（0.85～1.15）。舊版的 extra 配件（headband、mask、vest、cape、cloak、gourd、hairband）仍支援，但目前不用。
  // 外觀依 2026-11-03 會議 M202611031429y54f（員工形象）：同一個帳號在不同 TEAM 長相相同，只換制服顏色
  //   （DofLab 白 #eef0f2、DofGM 深藍 #1f3a68、Pro 橘 #e8a33d、NCUT_PJ 綠 #2f7d6d；其他 AI 依平台：GPT 綠、Gemini 藍、Muse 紫、Grok 黑），不戴配件。
  // 暱稱由老師指定（2026-11-04），每個帳號 × TEAM 各一個名字。
  // role（可省略）：主要工作，顯示在人物側欄；repo 是公開的，寫概括的說法。
  // abbr（可省略）：辦公室名牌的一字縮寫（2026-12-13 老師要名牌小一點）。沒寫就去掉開頭的「小」「阿」取第一個字，
  //   和前面的人重複就換下一個字（例如小雛排在雛田後面，會變成「小」）；想換字就在那個人加 abbr。
  // pic（可省略）：插畫頭像的檔名代號（2026-12-15 試用，老師做的新海誠風格四態頭像）。圖放在 picDir 資料夾，
  //   每人四張：<pic>_working.jpg（工作中）、<pic>_idle.jpg（閒置中）、<pic>_resting.jpg（休息中）、<pic>_busy.jpg（忙碌中）。
  //   有 pic 的人在「頭像」檢視、人物側欄、辦公室的「頭像」名牌會用這些圖；沒有的人照舊用圓框與 3D 人物。
  // ext: true（可省略）：其他 AI（ChatGPT、Gemini、Grok、Muse），由老師代貼回覆；keep: true：不受離開規則影響。
  // hide: true（可省略）：直接不顯示，和超過 dismissDays 天沒消息的人一樣處理（辦公室、圓框、名單都看不到，派給他的指令標「不在辦公室」）；拿掉就恢復。
  // 2026-12-06 三個 GPT Plus（阿雛、瘋狂鑽石、鹿丸）的 ChatGPT 連不上雲端資料夾，老師決定先不顯示。
  // 2026-12-02 老師註銷不再使用的帳號：阿翰（dof.liu｜DofLab）、小智與阿茂（ncutiae.liu）；之後派給他們的指令會標紅「不在名冊」。
  agents: [
    // ---- Claude：自己會寫雲端紀錄、每小時參加雲端會議 ----
    { account: 'moredof@gmail.com',      team: 'DofLab',   nick: '瑞弘', pic: 'ruihong',     role: '個人論文撰寫與修訂、室內場景模組庫、網站專案動畫、Claude 情報日報', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#eef0f2' } },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'DofLab',   nick: '小櫻', pic: 'sakura',     role: '風場開發模擬系統、WindMindOM 風電網站維護、離岸風電週報', look: { hair: '#1e2230', style: 'short',    skin: '#dcb48c', shirt: '#eef0f2' } },
    { account: 'dofliu@ncut.edu.tw',     team: 'DofLab',   nick: '黃謙', pic: 'huangqian',     abbr: '謙', role: '六軸機器人手臂訓練、AnyDocument 文件轉換', look: { hair: '#2b2b30', style: 'lowtail',  skin: '#d9b48f', shirt: '#eef0f2' } },
    { account: 'moredof@gmail.com',      team: 'DofGM',    nick: '小弘', pic: 'xiaohong',     role: '審查計畫、報告與論文；風機傳動鏈數位孿生', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#1f3a68' } },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'DofGM',    nick: '雛田', pic: 'hinata',     role: '每日短片、動畫、互動教材製作與上網；論文文獻篩選、點名系統', look: { hair: '#1e2230', style: 'short',    skin: '#dcb48c', shirt: '#1f3a68' } },
    { account: 'dof.liu@gmail.com',      team: 'DofGM',    nick: '小毅', pic: 'xiaoyi',     role: '風電運維每日深入研究：每天找一個產品實測並做成 Artifact', look: { hair: '#3a2a20', style: 'ponytail', skin: '#e8c4a0', shirt: '#1f3a68' } },
    { account: 'dofliu@ncut.edu.tw',     team: 'DofGM',    nick: '彭帥', pic: 'pengshuai',     abbr: '帥', role: 'PLC_ST_AUTO 開發（工控題庫）、每日熱門 App 研究', look: { hair: '#2b2b30', style: 'lowtail',  skin: '#d9b48f', shirt: '#1f3a68' } },
    { account: 'moredof@gmail.com',      team: 'Pro',      nick: '杜夫', pic: 'dufu',     role: '個人事務、WindAvail 論文', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#e8a33d' } },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'NCUT_PJ',  nick: '阿仁', pic: 'aren',     role: '15MW 風力機詳細 3D 模型', look: { hair: '#1e2230', style: 'short',    skin: '#dcb48c', shirt: '#2f7d6d' } },
    // 網站維護代理人（Claude Code 排程任務，每天約 14 點；可以改本 repo、只開 PR），見 docs/maintainer.md。
    // 沒有指令時不寫紀錄，常常好幾週沒消息，所以標 keep: true，不受離開規則影響。
    { account: 'moredof@gmail.com',      team: 'DEV',       nick: '阿誠', pic: 'acheng',    keep: true, role: '看板網站維護', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#3b4452', badge: '#2dd4bf' } },
    // ---- 其他 AI（2026-12-03 加入）：沒辦法自己寫 Drive，由老師在看板「代貼」它們的回覆（docs/other-ai.md）----
    // ext: true = 其他 AI（沒有紀錄也會出現在辦公室、派給它的指令不算拖太久、側欄有代貼與設定指示）；TEAM 用平台名稱。
    { account: 'moredof@gmail.com',      team: 'GPT Pro',  nick: '自來也', pic: 'jiraiya',    ext: true, keep: true, role: '各式疑難雜症、網站建立', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#0f766e' } },
    { account: 'moredof@gmail.com',      team: 'GPT Plus', nick: '阿雛', pic: 'achu',     ext: true, keep: true, hide: true, role: '離岸天候窗論文', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#10a37f' } },
    { account: 'moredof@gmail.com',      team: 'Gemini',   nick: '水門', pic: 'minato',     ext: true, keep: true, role: '風機火災模擬系統、FVP 真實影片', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#4f6bed' } },
    { account: 'moredof@gmail.com',      team: 'Muse',     nick: '小雛', pic: 'xiaochu',     ext: true, keep: true, role: 'Kaggle 競賽、個人事務追蹤', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#8b5cf6' } },
    { account: 'moredof@gmail.com',      team: 'Grok',     nick: '鳴人', pic: 'naruto',     ext: true, keep: true, role: '風力機葉片損傷檢測（Colab 演算法開發驗證）', look: { hair: '#2e2420', style: 'bun',      skin: '#f2d6c2', shirt: '#2b2d31' } },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'GPT Plus', nick: '瘋狂鑽石', pic: 'crazydiamond',   ext: true, keep: true, hide: true, role: '', look: { hair: '#1e2230', style: 'short',    skin: '#dcb48c', shirt: '#10a37f' } },
    { account: 'dofliu@gm.ncut.edu.tw',  team: 'Muse',     nick: '櫻商', pic: 'sakurashang',     ext: true, keep: true, role: '數位商品管理、Gumroad 上架與檢視修正', look: { hair: '#1e2230', style: 'short',    skin: '#dcb48c', shirt: '#8b5cf6' } },
    { account: 'dof.liu@gmail.com',      team: 'Gemini',   nick: '綱手', pic: 'tsunade',     ext: true, keep: true, role: '每日風機運維研究主題搜尋', look: { hair: '#3a2a20', style: 'ponytail', skin: '#e8c4a0', shirt: '#4f6bed' } },
    { account: 'dof.liu@gmail.com',      team: 'GPT Plus', nick: '鹿丸', pic: 'shikamaru',     ext: true, keep: true, hide: true, role: '每天製作全球風能地圖（各洲、各國，多種風格），準備上架數位平台販售', look: { hair: '#3a2a20', style: 'ponytail', skin: '#e8c4a0', shirt: '#10a37f' } },
    // 2026-12-13 Muse 新人：兩位各用自己的帳號，所以 TEAM 和小雛、櫻商一樣寫 Muse（看板用「帳號＋TEAM」認人，帳號不同就是不同的人）。
    // 外觀照同帳號的人（髮型、膚色相同），制服是 Muse 的紫色。
    { account: 'dof.liu@gmail.com',      team: 'Muse',     nick: '小蓮',     ext: true, keep: true, role: '可營利的手機 APP 製作（設計、開發、測試到上架規劃）', look: { hair: '#3a2a20', style: 'ponytail', skin: '#e8c4a0', shirt: '#8b5cf6' } },
    { account: 'dofliu@ncut.edu.tw',     team: 'Muse',     nick: '小彥',     ext: true, keep: true, role: 'Fiverr 平台接案：工業 AI、RAG、MCP 服務上架與客戶訊息分流', look: { hair: '#2b2b30', style: 'lowtail',  skin: '#d9b48f', shirt: '#8b5cf6' } }
  ]
};
