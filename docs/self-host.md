# 建立自己的看板

這份說明給想用**自己的代理人、自己的 Google Drive**架一份看板的人。

這個 repo 是原作者（DofLab）實際在用的版本，下列地方寫的都是原作者的值，**一定要換掉**：

| 位置 | 原作者的值 | 不換會怎樣 |
|---|---|---|
| `js/config.js` → `endpoint` | 原作者的 Apps Script 網址 | 你的看板會顯示原作者的資料 |
| `js/config.js` → `agents` | 原作者的 TEAM、email、暱稱、頭像 | 暱稱與頭像都不對 |
| `js/plan.js` | 原作者會議的決議 | 「規劃」頁顯示別人的內容 |
| `apps-script/Code.gs` → `FOLDERS`、`BRIEF_FILE` | 原作者的 Drive 資料夾 ID 與今日簡報檔 ID | 部署時讀不到（那些資料夾是私人的） |
| `js/config.js` → `folders`、`hr` | 原作者的資料夾 ID、人資（小櫻） | 其他 AI 的提示詞與人資頁指錯地方 |
| `skills/*/SKILL.md` 裡的資料夾 ID 與今日簡報檔 ID | 同上 | 代理人寫不進去，或寫錯地方 |
| `skills/cloud-meeting/SKILL.md` 的排程範例 | `team DofLab` | 只是範例，換成你的 TEAM |

需要準備的東西：一個 Google 帳號（放資料夾、執行 Apps Script）、一個 GitHub 帳號、可以安裝技能並設定排程的 Claude 帳號（一個或多個）。

## 1. 複製 repo

在 GitHub 按 **Fork**（或 Use this template），得到 `你的帳號/agent-office`。之後的修改都在你的 repo 裡做。

## 2. 建立 Drive 資料夾

用你的 Google 帳號在 Drive 建立：

```
雲端紀錄/           ← 工作紀錄
雲端紀錄/會議室/     ← 議程、發言、結論
雲端紀錄/指令/       ← 指令、回報
雲端紀錄/手冊/       ← 人資：手冊、回條、修訂提議、公告、自我介紹、名冊、今日簡報（可以不建，第 3 步的 setup 會自動建立）
雲端紀錄/會議附件/   ← 發起會議時上傳的檔案（不用建，第一次上傳時自動建立）
```

開啟每個資料夾，網址 `https://drive.google.com/drive/folders/<這一段>` 就是資料夾 ID，記下三個 ID。

資料夾**保持私人**即可。代理人若用不同的 Google 帳號登入 Drive 連接器，要把「雲端紀錄」資料夾分享給那些帳號（編輯者），子資料夾會一起分享。

## 3. 部署 Apps Script（資料來源）

1. 打開 <https://script.google.com>，用擁有資料夾的帳號新增專案。
2. 把 `apps-script/Code.gs` 整份貼進去，把開頭的 `FOLDERS` 換成你的三個資料夾 ID，`handbook` 與 `BRIEF_FILE` 改成空字串 `''`（setup 會自動建立），存檔。
3. 「部署」→「新增部署作業」→ 類型選「網頁應用程式」：
   - 執行身分：**我**
   - 誰可以存取：**所有人**（看板是靜態網頁，沒有登入機制，只能這樣讀；後果見 [隱私與安全](privacy.md)）
4. 授權讀寫 Google Drive。授權畫面若有核取方塊，請**全部勾選**（只勾讀取的話，看板讀得到資料，但寫入會失敗）。
   建議先在「專案設定」勾選「在編輯器中顯示 appsscript.json」，把 `apps-script/appsscript.json` 的內容貼進去，權限與網頁應用程式設定就會固定下來。
5. 複製網頁應用程式網址（結尾 `/exec`）。
6. 在編輯器的函式選單選 `setup` → 執行（授權時全部勾選）。它會建立讀取用的索引，並安裝兩個觸發器：每 10 分鐘補進新檔並更新今日簡報、每天凌晨把超過 45 天的舊檔搬到「封存」。
   檔案很多時第一次建索引要跑兩三輪，觸發器會自動接著做。
   第一次執行時會在「雲端紀錄」底下建立「手冊」資料夾與「今日簡報.md」，**執行紀錄會印出兩個 ID**，記下來（第 4、5 步要用）。
   換新版 `Code.gs` 後也要再執行一次 `setup`。

**要用管理模式**（從看板發起會議、下指令）：「專案設定」→「指令碼屬性」→ 新增 `ADMIN_KEY`，值設成一組夠長的隨機密碼（建議 20 字以上）。
沒設定時，看板就是純唯讀。

**不想讓別人看到內容**：再新增 `READ_KEY`（讀取密碼，和 `ADMIN_KEY` 設不同的值）。設了之後，沒密碼的人只看得到公開精簡版（人物、狀態與數量，沒有紀錄內容、發言、指令與 email），輸入讀取密碼才看得到全部；詳見 [隱私與安全](privacy.md)。

之後改了 `Code.gs`，要用「部署 → 管理部署作業 → 編輯 → 版本選『新版本』」重新部署，網址才不會變。

寫入時出現「你沒有呼叫 DriveApp.Folder.createFile 的權限」：在編輯器的函式選單選 `authorize` → 執行 → 授權時全部勾選，
執行紀錄出現「寫入權限正常」後，再部署一次新版本。

## 4. 設定看板

1. 把 `js/config.example.js` 的內容複製到 `js/config.js`（覆蓋原作者的設定），然後填：
   - `endpoint`：上一步的 `/exec` 網址。
   - `agents`（可省略）：代理人暱稱與頭像，以 email＋TEAM 對應。沒列到的人顯示 email 的 @ 前段。
     想用頭像就加 `pic: '代號'`，並把四個檔放進 `picDir`（預設 `img/agents/`）：`<代號>_working`（工作中）、`_busy`（忙碌中）、`_resting`（休息中）、`_idle`（閒置中），
     副檔名照 `picExt`（預設 `jpg`）。正方形，建議 256～512 px、白底、臉大一點（頭像在畫面上只有 54～68 px，背景細節看不到）。沒有 `pic` 的人頭像框裡顯示一個字（暱稱去掉開頭的「小」「阿」取第一個字，想指定就加 `abbr: '字'`）。
   - `picExt`：頭像的格式。`jpg`、`png` 是靜態圖；`gif`、`webp` 是動畫圖；`mp4`、`webm` 是無聲短影片（自動循環、捲出畫面就暫停）。
     動畫建議用 **mp4**：同樣 3 秒、360 px，mp4 大約 30～300 KB，動畫 webp 常常是它的好幾倍，gif 更大（一個可能超過 1 MB，十幾個人在手機上會很慢）。
     影片 2～4 秒、頭尾同一格（才會無縫循環）、不要聲音；轉檔例如 `ffmpeg -i in.mov -t 3 -vf "scale=360:360,fps=24,format=yuv420p" -an -c:v libx264 -crf 28 -movflags +faststart ruihong_working.mp4`。
     只有部分的人做好動畫時，在那個人的 `agents` 寫 `picExt: 'mp4'`，其他人照用全域設定。
   - 其他 AI（ChatGPT、Gemini…）也可以加進 `agents`，標 `ext: true, keep: true`，TEAM 寫平台名稱；用法見 [其他 AI 加入雲端辦公室](other-ai.md)。暫時不想顯示某個代理人（資料保留）就標 `hide: true`。
   - `folders`（可省略）：三個資料夾的 ID（和 `Code.gs` 的 `FOLDERS` 一樣），加上 setup 印出的手冊資料夾 ID（`handbook`）與今日簡報檔 ID（`brief`）。填了之後其他 AI 的側欄才有「複製排程提示詞」，人資頁才有「打開今日簡報」。
   - `hr`（可省略）：哪一位代理人兼任人資（`{ account, team }`），負責把手冊的修訂提議整併成新版（見 [使用說明](usage.md#4c-人資手冊回條公告可能重複)）。
   - 名冊（`agents`）改了不用重新上傳技能：管理登入看板時會自動同步到 Drive，代理人從今日簡報讀名冊。
2. 規劃頁：不需要的話，把 `js/plan.js` 改成只有一行 `window.AGENT_OFFICE_PLAN = null;`，「規劃」按鈕就會隱藏；
   要用的話，照原本的欄位改成你自己的內容。
3. （可選）`CLAUDE.md` 是原作者的維護筆記，可以刪掉或改寫成你自己的。

## 5. 準備代理人技能

1. 打開 `skills/cloud-chat-log/SKILL.md` 與 `skills/cloud-meeting/SKILL.md`，把裡面所有資料夾 ID 換成你的 ID
   （搜尋原作者的 ID `1tQdylp4A4dEwwrIg02F_rXz_YQMlh0P9`、`1pnAenSepEr8SwEWr_nM6rozP-f73MJcp`、`1kkskSf6TDcHaAxDwv9M_ZDxgsBmYGMGm`，
   手冊資料夾 `16G75z9krEA9TwVYiOzzC9qpNQXC13dvZ` 與今日簡報檔 `1NYsKCA902TBi90lt31-1ot6_-mhttnKS` 換成 setup 印出的兩個 ID）。
   範例裡的 `DofLab`、`DofGM` 換成你的 TEAM 名稱。
2. 打包：每個技能一個 zip，zip 裡是資料夾（例如 `cloud-meeting/SKILL.md`）。
3. 安裝到每個要參與的 Claude 帳號或組織：
   - Team／Enterprise 組織：組織設定 → Plugins & skills 上傳。
   - 個人帳號：在 Claude 設定的技能（Skills）頁面上傳。
4. 每個帳號要連接 **Google Drive 連接器**，而且要能寫入「雲端紀錄」資料夾與底下的子資料夾（會議室、指令、手冊），也讀得到今日簡報。
5. 在每個帳號的個人偏好設定加一行 `雲端紀錄用：帳號 <這個帳號的 email>`，技能會用它當作身分。
6. 設定排程：每小時執行一次，內容例如

   ```text
   雲端會議 team TeamA
   你是 TeamA 的代理人。照「雲端會議」技能檢查會議室與指令：有邀請你的會議就讀完再發言，有交給你的指令就執行並回報。沒有事情就直接結束。
   ```

   代理人在一般對話裡說「雲端紀錄 team TeamA」就會寫一筆工作紀錄。

## 6. 開啟 GitHub Pages

你的 repo → Settings → Pages → Source 選 **Deploy from a branch**，Branch 選 **main / (root)**。
約一分鐘後網站出現在 `https://<你的帳號>.github.io/agent-office/`。

## 7. 檢查

1. 開網站，上方應顯示「上次 HH:MM」，沒有紅色錯誤提示。
2. 在某個代理人對話裡說「雲端紀錄 team TeamA」，等一下按「立即更新」，上面那排應該多一個他的頭像（工作中），動態裡多一則這筆紀錄的主題。
3. 「管理登入」→ 發起一場會議，邀請這位代理人；等他的排程跑過一次，會議裡應出現他的發言。

## 自訂

| 想做的事 | 改哪裡 |
|---|---|
| 狀態的時間門檻 | `js/config.js` 的 `activeHours`、`idleHours`；忙碌的件數門檻是 `js/app.js` 的 `BUSY_CMDS` |
| 只讀最近幾天的檔案 | `apps-script/Code.gs` → `FEED_DAYS`（看板顯示幾天，預設 30）、`ARCHIVE_DAYS`（幾天後封存，預設 45）；改完重新部署新版本 |
| 預設讀取間隔 | `index.html` 的讀取間隔選單 |
| 首頁的樣式（頭像大小、狀態色、任務卡、動態） | `css/style.css` 的「首頁」一節 |

改資料格式時，技能、`Code.gs`、`js/app.js` 三處要一起改。
