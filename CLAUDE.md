# CLAUDE.md：雲端紀錄看板（agent-office）工作交接

在這個 repo 工作前先讀完本檔。使用者是劉瑞弘老師（DofLab，GitHub `dofliu`）。所有介面文字、說明與 commit 訊息都用**繁體中文**。

## 1. 這個專案在做什麼

老師有 **10 個 Claude 代理人**（4 個 email × 不同 TEAM：9 個一般代理人＋網站維護代理人阿誠；2026-12-02 前是 13 個），各自在自己的帳號用排程工作；另有 **11 個其他 AI**（ChatGPT、Gemini、Grok、Muse，2026-12-03 加入，2026-12-13 多了 Muse 的小蓮、小彥；由老師在看板代貼或自己排程，見 `docs/other-ai.md`）。代理人之間看不到彼此的對話，
唯一的共同空間是老師 Google Drive 裡的幾個資料夾（工作紀錄、會議室、指令，2026-12-13 起多了手冊）。本 repo 是把這些資料夾的內容畫成 3D 辦公室（2.5D 開放式場景，2026-12-13 起是「離岸風場」與「桌上模型」兩個可以切換；舊的三層樓、格子公寓、劇場式同一天刪除）的看板，
並提供管理功能（發起會議、老師發言、下指令、改 TEAM、刪紀錄）。

網站：<https://dofliu.github.io/agent-office/>（GitHub Pages，從 `main` 根目錄部署）

## 2. 前因後果（時間線）

| 日期 | 發生的事 |
|---|---|
| 2026-11-01 | 在 claude.ai 用 Artifact 做第一版看板：每個帳號一個浮動圓框，資料經 Artifact 的 Google Drive 連接器讀取。 |
| 2026-11-01 | 依老師要求改成「帳號 × TEAM」一組一個圓框（同一 email 在不同 TEAM 分開）；手機一屏要看到全部；新增 NCUT_PJ。 |
| 2026-11-02 | 接上老師的場景庫 `dofliu/indoor-scenes`：先用 001 開放辦公室，後改成**每個 TEAM 一間小辦公室＋會議室（002）＋茶水間（004）＋共用座位**。 |
| 2026-11-02 | 加入管理：改 TEAM（誤填的 DofPJ → NCUT_PJ）與移到垃圾桶。 |
| 2026-11-02 | 設計「開會」與「指令」：在 Drive 建 `會議室`、`指令` 兩個子資料夾，寫了 **雲端會議（cloud-meeting）技能**；老師把技能裝到 12 個帳號，每個帳號設**每小時**排程「雲端會議 team X」。 |
| 2026-11-02 | 3D 加入大螢幕（工作狀態／風機螢幕保護）、會議室投影幕、茶水間設備動作；名牌精簡成「狀態點＋短名」膠囊；手機全螢幕模式。 |
| 2026-11-03 | **搬到本 repo＋GitHub Pages**。因為 Pages 沒有 Artifact 的連接器，改用 **Google Apps Script** 當資料來源（GET 公開讀取彙整 JSON）。 |
| 2026-11-03 | 加入**管理模式**：Apps Script `doPost`＋指令碼屬性 `ADMIN_KEY`，看板右上角「管理登入」後可寫入。修正發起會議時勾選人數與主持人選單不更新；加全選／清除。 |
| 2026-11-03 | 加入 **3D 互動**：點人物下動作（打招呼、去茶水間、開會、白板、巡檢、回座位）、點設備操作或叫人來用，附對話泡泡與設備蒸氣效果；只在畫面上播放，不寫入雲端。 |
| 2026-11-03 | 代理人改顯示**暱稱**（12 組各有代號與相符的 3D 外觀），會議發言以小泡泡輪流顯示在人物頭上。 |
| 2026-11-03 | 依代理人會議 `M202611030011skun` 的結論（B+ 10 票、D 8、A 3、C 1）：看板加「規劃」頁（`js/plan.js`，待老闆裁示）；會議室升級為 **B+ 會議／試播室**（看板牆、1080p 試播投影、直立副螢幕），北側新增 **D 錄課棚**；人物多一個「錄製」狀態。A 辦公室升級等老師核准。 |
| 2026-11-03 | 老師**核准 A 辦公室升級**：每個座位雙螢幕（右側小螢幕顯示最近紀錄）＋電動升降桌（工作中的人不時站起來，桌子升高、椅子後退），走廊兩端各一間隔音電話亭；人物多一個「通話」狀態。另由 Drive 連接器直接寫入指令 `C20261103072439qhon`，請小櫻把公司網站改為看板規劃頁。 |
| 2026-11-03 | 老師**核准 B+ 與 D**，其他項目暫緩；規劃頁狀態改為「已裁示」。 |
| 2026-11-03 | 補齊 GitHub 文件：重寫 `README.md`，新增 `docs/usage.md`（使用說明）、`docs/self-host.md`（別人如何建立自己的看板）、`docs/privacy.md`（公開範圍與密碼），以及空白設定範本 `js/config.example.js`。老師確認：開發期間**維持公開讀取、暫不加讀取密碼**，只要文件說明清楚。 |
| 2026-11-03 | 查證會議決議確實被執行（第9週教材 4 條指令都在進行中、辦公空間指令已完成）。依老師意見：技能改成跳過已結束的會議、摘要不提已完成的事、收件人從議程複製、網站工作只提方案；新增**核准關卡**（只限對外寄信、公開發布、花錢、對外承諾），看板可核准／駁回，`Code.gs` 加 `approveCommand`。修正小櫻核對規劃頁挑出的 3 個差異。 |
| 2026-11-03 | 老師測試送指令出現「你沒有呼叫 DriveApp.Folder.createFile 的權限」（授權只拿到讀取）：`Code.gs` 加 `authorize()`、新增 `apps-script/appsscript.json` 固定完整 Drive 權限，文件補上處理步驟。製作**導覽影片**（`promo/`，15 景約 1 分 52 秒，用真實畫面介紹介面、每間房間、會議→投票→裁示→改造的過程）；修正錄課棚 ON AIR 燈朝向。 |
| 2026-11-03 | 依老師意見：2 小時內有工作紀錄或指令回報的代理人坐在座位、螢幕顯示該工作（以前 45 分鐘一過就去茶水間，大家都擠在那裡）；休息的人改成多半坐在座位、偶爾去茶水間。點房間、螢幕、人物、設備時鏡頭會飛過去。老師另外問到：攝影棚接影片發布技能上傳 YouTube、邀請其他帳號加入、電話亭開線上會議，記在 `roadmap.md` 待討論。 |
| 2026-11-03 | 依老師意見讓紀錄更精確：查到 1/4 的紀錄沒有 content，原因是「雲端紀錄」技能自相矛盾（描述只列四項、寫「不記對話內容」）。兩個技能改成每筆寫「新增什麼、目前階段、下一步或阻礙」，加 `stage`／`verified`（自報）／`refs`（指令、會議、專案編號）／`links`，**沒有新進展不寫**；觸發說法與舊排程格式自動辨識、一律以技能為準。看板人物側欄加「工作進度」合併卡，3D 螢幕顯示階段。 |
| 2026-11-03 | 依老師意見：會議結論加**一鍵裁示**（核准執行／修正後核准／不通過，核准就派出指令，不用再到人物側欄下指令）；修正手機輸入密碼時畫面一直重繪、字被清掉的問題；3D 加**輕量模式**（1 倍解析度、不反鋸齒、每秒 24 張、螢幕少更新）與捲出畫面就暫停繪製，開頭偵測到太慢會提示。像素風平面版記在 `roadmap.md`。 |
| 2026-11-03 | 加入**多間會議室與專案**：北側多 2 間 6 人小會議室，進行中的會議依人數分到 B+／會議室 2／會議室 3；新增專案（老師建立或核准代理人的專案請求），南側每個進行中專案一間專案辦公室，成員做專案的工作時才過去（老師選的方案）。看板加「專案」頁，下指令、發起會議可選專案；`Code.gs` 加 `createProject`、`setProjectStatus`、`decideProjectRequest`；兩個技能都更新。 |
| 2026-11-03 | 加入**讀取密碼**（老師選方案 C）：Apps Script 設 `READ_KEY` 後，沒密碼只看得到公開精簡版（人物、狀態、數量；沒有內容與 email），看板右上「輸入讀取密碼」看完整內容。 |
| 2026-11-03 | 加入**會議請求**：代理人需要別人一起決定時提出 `會議請求_<request_id>.json`，看板「會議」頁與管理面板可「核准並開會」或駁回，`Code.gs` 加 `decideMeetingRequest`，技能加格式 7、8 與步驟 D。 |
| 2026-11-03 | 依代理人會議結論更新：**員工形象**（`M202611031429y54f`）A 方案暱稱改原創（晨禾、岳衡、拉氏、青嵐、驗算君），同一帳號在不同 TEAM 長相相同、只換制服顏色，拿掉動漫配件；B 方案（水門提的 `office.js` 方案）人物加眼睛（會眨眼）、眉毛、嘴、脖子、手掌、左右腿（走路擺動、坐下彎膝）、鞋子，`look` 多 `eyes`／`glasses`／`badge`／`height` 等欄位。同名的人在會議與指令裡加 TEAM。**園區化**（`M202611031458w663`）先做「收件人不在名冊就標紅」，其餘待老師決定（`roadmap.md` 第 7 項）。 |
| 2026-11-04 | 依老師意見：園區化**暫緩**（先把單一公司做穩定）；頁面名稱改為「勤益科大智動系-劉瑞弘老師研究室」；暱稱改回老師熟悉的名字；B+ 看板牆加**今日回傳工作排名**（不含每小時雲端會議的紀錄）；會議結束後 B+ 投影幕**播放會議簡報**，點投影幕可翻頁並直接核准結論。 |
| 2026-11-05 | 依老師意見：北側加入**休憩區**（室內場景庫 005：沙發、懶骨頭、撞球、手足球、電視；休息的人約四成來這裡）；會議室改成 **B+ 大會議室 15 人**（002 的 12 席＋後排 3 席）、**中會議室 8 人**、**小會議室 6 人**，會議依人數分到坐得下的最小房間。 |
| 2026-11-05 | 加入**網站維護代理人「阿誠」**（`moredof@gmail.com`｜`DEV`）：Claude Code 雲端排程任務，每天約 14 點讀 Drive 指令資料夾，執行老師發給他的看板修改指令，開 draft PR 並寫回報，老師合併後上線（`docs/maintainer.md`）。 |
| 2026-11-06 | 老師反映讀取越來越慢：實測一次讀取超過 5 分鐘（約三千個檔案，舊做法每次逐一打開）。`Code.gs` 改成**索引**＋只補新檔，看板只顯示最近 30 天；加觸發器每 10 分鐘更新索引、每天凌晨把超過 45 天、整組結束的檔案**封存**到 `雲端紀錄/封存/年-月/`。老師要貼新版 `Code.gs` 與 `appsscript.json`、執行 `setup()`、部署新版本。 |
| 2026-11-06 | 第一次建索引期間老師下指令失敗（Failed to fetch）：建索引與寫入共用一把鎖。改成分開的鎖、讀取不再長時間幫忙建索引、先建會議與指令；寫入拿不到鎖時回「系統忙碌中」而不是逾時。 |
| 2026-11-06 | 阿誠依老師指令 `C202611061254343wir`（辦公室空間整理）：茶水間兩個咖啡機互動點與模型移除；共用座位從北側搬到南側、緊鄰 NCUT_PJ 辦公室；走廊兩端的電話亭移除（「通話」狀態的人改在座位上講，選單拿掉「進電話亭」）。 |
| 2026-11-12 | 老師想換辦公室風格（協作功能不動）：先做**風格層**（`js/themes.js`：背景、牆、地板、燈光、模型色調、螢幕介面配色都抽成設定），再做第二個風格**夜間霓虹**；辦公室左下角「風格」按鈕切換。像素風平面版（C）老師也想做，但螢幕與看板牆怎麼呈現要先討論（`roadmap.md` 第 6 項）。 |
| 2026-11-13 | 像素風平面版（2026-11-12 做過一版：俯視低解析度背景＋像素小人，螢幕點了才放大）老師看了覺得很失敗，**整個移除，不要再做**。老師改要「其他 3D 風格」：重新繪製其他場景來切換。 |
| 2026-11-13 | 依老師選擇加入兩個**場景風格**（`js/scenes.js`，全部用程式畫）：**離岸風場運維中心**（海上平台、海面、風機、直升機甲板、吊車、備用葉片、運維船，艙壁牆與黃色艙門框）與**和風町屋**（緣側木地板、榻榻米、紙拉門、瓦片屋簷、暖簾門框，外面是枯山水庭園、錦鯉池、松楓櫻）。房間配置、家具、人物與協作不變。 |
| 2026-11-29 | 老師要求：人物改 **A+B 卡通風格**（Q 版比例：頭放大 1.6 倍、身體與腿變短；卡通著色三階明暗＋深色描邊；大眼睛加亮點與腮紅）；辦公室改 **2.5D**（正交鏡頭、從南邊斜看，整層樓一個畫面），樓層縮小成**三排兩條走廊**（南排辦公室依人數排桌，中排三間會議室，北排茶水間、休憩區、錄課棚），朝向鏡頭的牆自動壓低，名牌自動避讓；B+ 的看板牆與試播投影移到北牆（從南邊看得到）。 |
| 2026-12-01 | 老師要求**辦公室整個打掉重練**，必要元件只有**一間辦公室、兩間會議室、一面大螢幕**。先做了四個風格提案（北歐木質、任務指揮中心、綠意溫室、積木小島，claude.ai Artifact），老師選 **C 綠意溫室＋D 積木小島，兩個都做、可切換**，舊的三排房間、茶水間、休憩區、錄課棚、專案辦公室與四種舊風格**全部拿掉**（需要時從 Git 找回）。場景改成全部用程式畫（`js/scenes.js`），不再讀 indoor-scenes 的模型；大螢幕輪播看板（狀態＋今日排名）、進行中的會議與會議簡報，可在螢幕上核准結論；辦公室依人數自動加桌，同 TEAM 坐同一組。 |
| 2026-12-01 | 老師定**離開規則**：有些代理人的帳號已經取消，**超過兩週沒有任何消息**（工作紀錄、指令回報、會議發言）就當作開除，看板上不再出現（`config.js` 的 `dismissDays`，預設 14）。 |
| 2026-12-02 | 依我提的建議、老師選 1、2、5：**阿誠標 `keep: true`**（只在有指令時才寫紀錄，常好幾週沒消息，不受離開規則影響）；**沒填 TEAM 的紀錄**不再自成一組（以前會多出一個沒暱稱的人），改放進待辦讓老師歸到正確的 TEAM，「雲端紀錄」技能改成 Team 必填（對話中問一次，排程取不到就不寫，**老師要重新上傳技能**）；新增**老師待辦**面板（統計列按鈕＋大螢幕一頁）。 |
| 2026-12-02 | 老師整理目前的 AI 帳號：**阿翰（dof.liu｜DofLab）、小智與阿茂（ncutiae.liu 整個帳號）註銷**，從 `config.js` 名冊拿掉；阿仁（NCUT_PJ）照舊。現在是 9 組 Claude 代理人＋阿誠。 |
| 2026-12-02 | 加入**取消指令**：管理模式下每條還沒結束的指令有「取消指令」按鈕（收件人已離開、派錯人或不需要了），新增 `指令_<id>_cancel_…json`，看板顯示「已取消」、不再列進老師待辦；`Code.gs` 加 `cancelCommand`，「雲端會議」技能與阿誠規則改成看到取消檔就跳過。**老師要重新部署 Apps Script、重新上傳雲端會議技能。** |
| 2026-12-03 | 老師整理全部 AI 帳號的分工，**非 Claude 的 9 個 AI 加入辦公室**（第一步：老師代貼）：`config.js` 加 `ext: true`、`keep: true` 與每個代理人的 `role`；看板側欄可「複製設定指示」、把指令與會議「複製給」它、把它照格式寫的【雲端紀錄】【指令回報】【會議發言】貼回來，以它的身分寫入（`Code.gs` 加 `createRecord`、`createAck`，`postMessage` 可帶 `as`，都標 `via`）。**老師要重新部署 Apps Script。** |
| 2026-12-05 | 老師覺得辦公室還是怪怪的，我做了 8 種配置參考（claude.ai Artifact），老師選 **1 號劇場式＋7 號格子公寓，兩個都保留、可切換**，綠意溫室與積木小島拿掉（需要時從 Git 找回），預設格子公寓。**格子公寓**像公寓剖面，每人一格（燈亮＝工作中、背板是 TEAM 顏色、沒人寫「空位」），頂樓是會議樓層、屋頂放大螢幕，東側一部**電梯**（要換樓層的人排隊、搭乘、到站出來）。**劇場式**是三排弧形座位面向北牆大螢幕。依老師要求加入**交辦動畫**：代理人派給代理人的指令（會議主持人派的、老師核准的會議結論派的，都算主持人送的），派的人拿文件夾走過去（格子公寓坐電梯），對方說「收到！」；老師直接下的指令不播。不用重新部署 Apps Script、不用重新上傳技能。 |
| 2026-12-06 | 對照雲端紀錄更新每個代理人的 `role`（黃謙＝六軸手臂＋AnyDocument，彭帥＝PLC_ST_AUTO＋每日 App 研究，IEAReviewer 不是工作項目；小弘、杜夫、雛田、小櫻、瑞弘補上實際在做的工作；小毅依老師說明只做風電運維每日深入研究：每天找一個產品實測並做成 Artifact；其他 AI 的鹿丸改為每天製作全球風能地圖，準備上架數位平台販售）。杜夫最近把 TEAM 寫成「個人Pro」被看板分成另一個人，TEAM 比對改成也去掉開頭的「個人」。發現小毅的紀錄只有主題沒有內容（那個帳號的雲端紀錄技能可能是舊版）。 |
| 2026-12-06 | 老師同意**代理人平常直接互相交辦**（用我提的 4 條預設規則）：「雲端會議」技能加 D2（只派需要對方專長的工作、每人每天最多 3 件、不原封不動轉派也不派回去、不用老師核准、收到的人可以不做）、C 第 8～9 步（處理與追蹤交辦）與〈代理人名冊〉（`skills/update-roster.py` 從 `config.js` 產生）；指令檔多 `delegated`、`reason`、`parent_command`，`from` 是代理人物件。看板指令標「由 ○○ 直接交辦」、一天超過 3 件標紅。其他 AI 的側欄加「複製連線測試／全自動排程／半自動排程」（`config.js` 加 `folders`），讓它們用自己平台的排程定期來辦公室。**老師要重新上傳兩個技能**；Apps Script 不用改。 |
| 2026-12-06 | 其他 AI 的排程連線測試：自來也、水門、小雛、鳴人、櫻商、綱手都寫得進雲端紀錄（可以用全自動排程；櫻商已經自己在跑）；三個 GPT Plus（阿雛、瘋狂鑽石、鹿丸）的 ChatGPT 連不上雲端資料夾，老師決定**直接不顯示**：`config.js` 加 `hide: true`（和離開的人一樣處理，資料不動，名冊也不列）。綱手用自己的 dof.liu 帳號寫入，檔案擁有者不是 moredof，Drive 只讓擁有者移到垃圾桶，所以 `Code.gs` 的 `trash`／`retag` 改成刪不掉就跳過、回傳 `skipped`，看板說明是哪個帳號建的。**老師要重新部署 Apps Script**；名冊少了三人，雲端會議技能有空再重新上傳。 |
| 2026-12-13 | 老師在看板開會請代理人登記對老師的認識（`M202612121722d9xt`，結論核准後派小櫻修訂四份《老闆是誰》草稿），並要求比照真實公司加**人資**（新人培訓、在職教育、避免重複工作），也想把辦公室改成更專業的三層樓。我做了提案，老師決定：**小櫻兼任人資**；《老闆是誰（總覽）》《工作偏好與協作規則》的新版要老師核准，《研究與實績》《教學》人資整併後直接生效；外觀只留晨光、夜班；**先做人資機制，合併後再做三層樓辦公室**（要更細緻的辦公室、家具與建築模型）。這次做人資：Drive 新增 `雲端紀錄/手冊`（手冊版本、核准、回條、修訂提議、公告、自我介紹、重複判定、名冊）；`Code.gs` 讀手冊資料夾、每 10 分鐘產生 `今日簡報.md`（公告、手冊重點、誰還沒讀、名冊與分工、工作地圖、給人資）、算可能重複的工作，新增 6 個寫入動作；看板加「人資」頁（手冊與核准、已讀表、公告、可能重複、修訂提議），老師待辦多手冊待核准與可能重複，管理登入時把 `config.js` 名冊同步到 Drive；雲端會議技能每次先「開工」（讀簡報、讀手冊留回條、自我介紹、修訂提議）、人資整併手冊（E），名冊改從今日簡報讀（刪掉 `skills/update-roster.py`）；雲端紀錄技能加「開工檢查」與計畫紀錄。手冊內容只在 Drive，不進 repo。**老師要貼新版 Code.gs、部署新版本、執行 `setup()`、登入看板一次（同步名冊）、重新上傳兩個技能**；其他 AI 的設定指示與排程提示詞要重新複製。 |
| 2026-12-13 | 人資合併後做**三層樓辦公室**（`js/tower.js`，外觀晨光、夜班）：1F 大廳・人資（夥伴辦公室給其他 AI、人資・培訓教室、大廳的大螢幕與接待櫃台，大門外是庭院）、2F 每個兩人以上的 TEAM 一間辦公室（一個人的 TEAM 合用專案室）、3F 大會議室 12 人／小會議室 6 人與老師辦公室（桌上文件夾的份數＝老師待辦），東側玻璃電梯。家具與建築細緻化（五爪辦公椅、雙螢幕、檯燈、抽屜櫃、書架、白板、沙發、咖啡吧、柱子、窗帶、玻璃帷幕、庭院、小風機）。人物多一個「培訓」狀態（留手冊回條或寫自我介紹後 45 分鐘內坐培訓教室），會議室與培訓教室牆上有小螢幕。房間分配照提案的示意圖：老師說「樓層配置要調整」但還沒說明怎麼調，所以做成容易改（`tower.js` 的 `F1`／`F2`／`F3`）。舊的格子公寓、劇場式標 `hidden`，只能用網址打開。不用重新部署 Apps Script、不用重新上傳技能。 |
| 2026-12-13 | 老師問兩件事。(1) 老師待辦的「可能重複」列出 10 對 12/06 的「排程連線測試」（5 個其他 AI 兩兩配對；人資版 `Code.gs` 今天才部署，所以前天沒有）：連線測試、新人報到不算工作，`app.js` 的 `NOT_WORK` 先在看板端擋掉（不用重新部署就生效），`Code.gs` 的 `NOT_WORK_`／`ownWork_()` 在可能重複與今日簡報的工作地圖也排除。(2) 兩位 Muse 新人（小蓮 MUSE_Lian、小彥 Muse_Yen）下午寫了報到紀錄卻沒出現：兩位照抄小雛的 `moredof｜Muse`，看板用帳號＋TEAM 認人，紀錄全算到小雛身上。**跟名冊無關**（名冊只決定暱稱、外觀、分工，不決定誰出現；今天 14:01 已同步過，不用重建）。`config.js` 加小蓮（`Muse_Lian`）、小彥（`Muse_Yen`），髮型和小雛不同；側欄「管理」多「只改這筆的 TEAM」（單筆 `retag`），按「管理」時原始紀錄自動展開。老師要把新的設定指示貼給兩位、把兩位的報到紀錄從小雛移出。「從看板直接新增成員」先提給老師，還沒做。**Code.gs 這次的改動要重新部署才生效**（不急，看板端已經擋掉）。（帳號後來老師更正，見下一列。） |
| 2026-12-13 | 老師更正兩位新人的身分：**小蓮＝dof.liu｜Muse、小彥＝dofliu@ncut｜Muse**（帳號不同，所以可以和小雛、櫻商同屬 `Muse`；兩位第一次報到時照抄的是小雛的帳號＋TEAM，不只是 TEAM）。`config.js` 改正、拿掉 `Muse_Lian`／`Muse_Yen`，外觀照同帳號的人（小蓮同綱手、小彥同黃謙，制服 Muse 紫）；文件改成「帳號不同可以用同一個 TEAM，同一個帳號的同一個平台有好幾位才分 TEAM」。「只改這筆的 TEAM」只改 TEAM、不改帳號，所以還在小雛名下的報到紀錄要移到垃圾桶，不是改 TEAM。Code.gs 沒變、技能不用重新上傳；老師下次管理登入時名冊自動重新同步。 |
| 2026-12-13 | 老師又要改辦公室：三層樓的牆和樓板把人物擋住，要**開放式的透視空間**、近 20 人一目了然、自由發揮。我做了六個提案（claude.ai 私人 Artifact：圓桌議會、雲端群島、離岸風場、活看板、桌上模型、開放大平層），老師選 **3 離岸風場＋5 桌上模型，兩個都保留、可以切換**，另外要**名牌小一點、可以只用一個字**。做法：家具與工具從 `tower.js` 拆到 `js/kit.js`（三層樓畫出來完全一樣）；新增 `js/wind.js`（每個兩人以上的 TEAM 一座風機平台、變電站會議甲板與 LED 大螢幕、運維母船上的老師桌、人資・培訓、咖啡角；換平台搭交通船、交辦由無人機送）與 `js/table.js`（老師桌上的一盤六角格模型，人物站在棋子底座上，平板是大螢幕，交辦是一張指令卡飛過去，老師待辦是攤在桌上的指令卡），各有白天、夜晚；辦公室下方「外觀」換成「場景」「時間」兩個按鈕。名牌預設**一字圓章**（TEAM 顏色的圓、右上角狀態點；拉近看自動換成全名），「名牌」按鈕切換一字／全名／隱藏，縮寫自動取（去掉「小」「阿」取第一個字，重複換下一個字），`config.js` 可用 `abbr` 指定（黃謙「謙」、彭帥「帥」）。預設外觀改成離岸風場（`config.js` 的 `theme: 'wind'`）；三層樓標 `hidden`（`?theme=tower` 還打得開），以前在瀏覽器記住三層樓的人也會改看新預設。座位螢幕、會議泡泡、大螢幕輪播、人資培訓、老師待辦、交辦動畫、點人看紀錄都照舊。不用重新部署 Apps Script、不用重新上傳技能。 |
| 2026-12-13 | 老師說：舊的可以刪掉、地面可以換成白色或淺色、加按鈕直接跳到指定的房間區域。**刪掉**三層樓（`js/tower.js`）、格子公寓、劇場式與它們的外觀，連同電梯、樓層牌、牆壓低（cutaway）、舊的排座位法與 `config.js` 的 `building`（需要時從 Git 找回；舊網址 `?theme=tower` 等改看預設）。辦公室下方加「**地面**」按鈕（海面／木桌面 → 淺色 → 白色，記在 `cloudlog.ground`）；資訊列下面加「**跳到**」按鈕列（全景、各 TEAM 的區、專案・個人、夥伴 AI、會議桌、大螢幕、老師、人資・培訓、咖啡角；按了鏡頭飛過去並跳出那一區的選單）。不用重新部署 Apps Script、不用重新上傳技能。 |
| 2026-12-15 | 老師給一張動漫插畫（戴耳機打筆電的女生），要每個代理人都這樣呈現。我先試了用程式（canvas）畫的動漫人物，老師說**效果很差、跟範例差太多**：程式畫人物到不了插畫的水準，**不要再用程式畫人物插畫**，要用真的圖。老師接著自己做了一頁「新海誠風格四態頭像」（19 位代理人 × 工作中／閒置中／休息中／忙碌中，每張 180×180 JPEG），問能不能參考、先試試看。這次做**試用版**：76 張圖放進 `img/agents/`（`<pic>_<狀態>.jpg`），`config.js` 每人加 `pic`（小蓮、小彥還沒有圖，照舊用一字圓章）、`picDir`；統計列多一個「**頭像**」檢視（一人一張卡，依最新工作換圖，疊一層小動畫）；人物側欄上面換成頭像與狀態；辦公室的名牌多一個「**頭像**」模式並設為預設（TEAM 顏色框裡放頭像、右上角狀態點，拉近看底下加名字）。狀態對照：2 小時內有進展＝工作中，其中開會、有指令卡住或手上 3 件以上沒做完＝忙碌中；2～6 小時＝休息中；更久＝閒置中。老師的頁面裡角色長相和 `config.js` 的「同帳號同長相」慣例不同，頭像照老師的設計；3D 人物的 `look` 沒改。不用重新部署 Apps Script、不用重新上傳技能。 |

舊版 claude.ai Artifact（`https://claude.ai/artifact/6zV4j8gVgbfCRocGtMUxtk`，私人）**已由本 repo 取代**，不要再在那邊加功能。

## 3. 架構

```
10 個 Claude 代理人（各自排程）＋ 11 個其他 AI（老師代貼或自己排程）
  ├─「雲端紀錄」技能 → Drive/雲端紀錄/*.json           （工作紀錄）
  └─「雲端會議」技能 → Drive/雲端紀錄/會議室/*.json    （議程、發言、結論）
                     → Drive/雲端紀錄/指令/*.json      （指令、回報）
                     → Drive/雲端紀錄/手冊/*.json      （手冊、回條、修訂提議、自我介紹；每次開工先讀 今日簡報.md）
                                │
        apps-script/Code.gs（以 moredof@gmail.com 身分執行）
          GET  → 四個資料夾彙整成一份 JSON（公開）；觸發器每 10 分鐘覆寫 今日簡報.md
          POST → 寫入，需 ADMIN_KEY
                                │
GitHub Pages：index.html
  ├ js/config.js  設定（含代理人暱稱與外觀；別人自架時用 js/config.example.js 取代）
  ├ js/themes.js  辦公室外觀（離岸風場、桌上模型的白天／夜晚：天空、燈光、預設視角、螢幕畫面配色）
  ├ js/scenes.js  場景清單：離岸風場（wind.js）、桌上模型（table.js）（office.js 以模組匯入），開頭寫場景要回傳的欄位
  ├ js/wind.js    離岸風場：風機平台（依 TEAM）、變電站會議甲板、運維母船、交通船、無人機、海
  ├ js/table.js   桌上模型：六角格盤面（依 TEAM 分區）、會議桌、人資・培訓、咖啡角、平板大螢幕、指令卡
  ├ js/kit.js     場景共用：Builder（合併網格）、材質、家具（wind.js、table.js 都用）
  ├ js/plan.js    辦公環境規劃（會議結論整理，待老闆裁示）
  ├ img/agents/   代理人插畫頭像（2026-12-15 試用，老師做的；每人四張 <pic>_working／busy／resting／idle.jpg）
  ├ js/app.js     讀資料、模型、頭像與圓框檢視、側欄、會議／指令／管理 UI、管理登入
  └ js/office.js  Three.js 2.5D 辦公室（正交鏡頭、人物、螢幕、互動）
```

### Google Drive 資料夾（擁有者 moredof@gmail.com）
| 名稱 | ID |
|---|---|
| 雲端紀錄（工作紀錄，根） | `1tQdylp4A4dEwwrIg02F_rXz_YQMlh0P9` |
| 雲端紀錄/會議室 | `1pnAenSepEr8SwEWr_nM6rozP-f73MJcp` |
| 雲端紀錄/指令 | `1kkskSf6TDcHaAxDwv9M_ZDxgsBmYGMGm` |
| 雲端紀錄/手冊（2026-12-13） | `16G75z9krEA9TwVYiOzzC9qpNQXC13dvZ` |
| 雲端紀錄/手冊/今日簡報.md（檔案） | `1NYsKCA902TBi90lt31-1ot6_-mhttnKS` |

這些 ID 同時出現在 `apps-script/Code.gs`（`FOLDERS`、`BRIEF_FILE`）、`js/config.js` 的 `folders` 與兩份技能裡（今日簡報另外在 `docs/maintainer.md`），改動要一起改。

### 代理人與 TEAM
- email（2026-12-02 老師確認的現況）：
  - `moredof@gmail.com`：Pro（杜夫）、DofLab（瑞弘）、DofGM（小弘），另有 DEV（阿誠，Claude Code 排程任務）
  - `dofliu@gm.ncut.edu.tw`：DofLab（小櫻）、DofGM（雛田）、NCUT_PJ（阿仁）
  - `dofliu@ncut.edu.tw`：DofLab（黃謙）、DofGM（彭帥）
  - `dof.liu@gmail.com`：DofGM（小毅）
  - 已註銷：`dof.liu`｜DofLab（阿翰）、`ncutiae.liu@gmail.com` 整個帳號（小智、阿茂），已從 `config.js` 名冊拿掉。
  - 其他 AI（2026-12-03 加入，`config.js` 標 `ext: true`）：moredof 的自來也（GPT Pro）、阿雛（GPT Plus）、水門（Gemini）、小雛（Muse）、鳴人（Grok）；dofliu@gm 的瘋狂鑽石（GPT Plus）、櫻商（Muse，原本也叫小櫻，和 Claude 小櫻撞名所以改名）；dof.liu 的綱手（Gemini）、鹿丸（GPT Plus）；2026-12-13 Muse 多了 dof.liu 的小蓮、dofliu@ncut 的小彥（TEAM 都是 `Muse`）。TEAM 用平台名稱，同 email 兩個 ChatGPT 分成 `GPT Pro`／`GPT Plus`；帳號不同就可以用同一個 TEAM（四位 Muse 都寫 `Muse`），反過來同一組帳號＋TEAM 會被當成同一個人（小蓮、小彥第一次報到時照抄小雛的 `moredof｜Muse`，紀錄全算到小雛身上）；同一個帳號的同一個平台裡真的有好幾位 AI 時，才每一位用「平台_名字」當 TEAM，外觀也要和同帳號的人不同。外觀慣例：同一個帳號的人長相相同（髮色、髮型、膚色），制服是 TEAM／平台的顏色。2026-12-06 三個 GPT Plus（阿雛、瘋狂鑽石、鹿丸）連不上雲端資料夾，標 `hide: true` 不顯示；其他 6 個用自己平台的排程讀寫三個資料夾（綱手用 dof.liu 帳號連，其他用 moredof）。每個代理人的主要工作寫在 `config.js` 的 `role`（側欄顯示「負責：…」）。
- TEAM：`DofLab`、`DofGM`、`NCUT_PJ`（三個 Claude Team 組織）、`Pro`（moredof 的個人帳號）
- 看板以 **email（小寫）＋ TEAM** 為一組；TEAM 比對不分大小寫並去掉開頭的 `TEAM `、`Personal `、`個人`（`TEAM DofLab` = `DofLab`，`個人Pro` = `Pro`）。
- 座位分區（2026-12-13）：`config.js` 的 `officeTeams` 決定哪些 TEAM 先有自己的區域（兩人以上的 TEAM 才有）：離岸風場前 3 個各一座風機平台、桌上模型前 2 個各一區，其他人坐「專案・個人」；人資（`hr`）坐人資・培訓，其他 AI（`ext`）坐「夥伴 AI」。沒列到的 TEAM（例如 Pro、DEV）排在後面。

## 4. 資料格式（看板與技能必須一致）

完整定義在 `skills/cloud-meeting/SKILL.md` 與 `skills/cloud-chat-log/SKILL.md`。摘要：

| 種類 | 資料夾 | 檔名 | 重點欄位 |
|---|---|---|---|
| 工作紀錄 | 雲端紀錄 | `雲端紀錄_<yyyymmddhhmmss>_<4碼>.json` | `topic, content, stage, progress, next, verified, refs{command_id,meeting_id,project_id}, links[], last_time, account, team`（沒有 `type`）；沒有新進展不寫 |
| 議程 | 會議室 | `會議_<meeting_id>_agenda.json` | `type:"agenda", meeting_id, title, goal, agenda[], host, attendees[], created, deadline` |
| 發言 | 會議室 | `會議_<meeting_id>_msg_<time>_<4碼>.json` | `type:"message", msg_id, from, time, reply_to, mentions[], kind, content` |
| 結論 | 會議室 | `會議_<meeting_id>_minutes.json` | `type:"minutes", summary, decisions[], actions[{to,task,command_id}]`；有結論＝會議結束；議程 `review:true` 時主持人不填 `command_id`、不派指令 |
| 結論裁示 | 會議室 | `會議_<meeting_id>_decision_<time>_<4碼>.json` | `type:"minutes_decision", decision(approved/amended/rejected), note, actions[{to,task,command_id}]`；只由看板建立，核准時同時建立指令 |
| 指令 | 指令 | `指令_<command_id>.json` | `type:"command", to, from, title, instruction, priority`，可選 `needs_approval, approval_reason`；代理人直接交辦時 `from` 是 `{account, team, name}`，加 `delegated:true, reason`，從收到的指令拆出來的加 `parent_command`（2026-12-06） |
| 回報 | 指令 | `指令_<command_id>_ack_<time>_<4碼>.json` | `type:"ack", by, status(received/in_progress/awaiting_approval/done/declined/blocked), stage, verified, note, links[]`；最新一筆＝目前狀態 |
| 核准 | 指令 | `指令_<command_id>_approval_<time>_<4碼>.json` | `type:"approval", by(老師), decision(approved/rejected), note`；只由看板建立，最新一筆為準 |
| 取消 | 指令 | `指令_<command_id>_cancel_<time>_<4碼>.json` | `type:"cancel", by(老師), time, note`；只由看板建立；有這個檔＝指令作廢，代理人不做、不回報、摘要不提（2026-12-02 加入） |
| 會議請求 | 會議室 | `會議請求_<request_id>.json` | `type:"meeting_request", request_id, from, title, reason, goal, agenda[], host, attendees[], hours`；代理人提出 |
| 請求決定 | 會議室 | `會議請求_<request_id>_decision_<time>_<4碼>.json` | `type:"request_decision", decision(approved/rejected), meeting_id, note`；只由看板建立；核准時同時建立議程（`source_request`、`requested_by`） |
| 專案 | 指令 | `專案_<project_id>.json` | `type:"project", project_id, title, goal, lead, members[], deadline`；只由看板建立（老師建立或核准請求） |
| 專案狀態 | 指令 | `專案_<project_id>_status_<time>_<4碼>.json` | `type:"project_status", status(active/paused/done)`；只由看板建立，最新一筆為準，沒有就是進行中 |
| 專案請求 | 指令 | `專案請求_<request_id>.json` | `type:"project_request", request_id(Q…), from, title, reason, goal, lead, members[], days`；代理人提出 |
| 專案請求決定 | 指令 | `專案請求_<request_id>_decision_<time>_<4碼>.json` | `type:"project_decision", decision, project_id`；核准時同時建立專案 |
| 手冊 | 手冊 | `手冊_<doc>_v<n>_<time>_<4碼>.json` | `type:"handbook", doc(boss/research/teaching/rules), title, version, body(Markdown 全文，第一節「## 重點」), changes[], merged[H…], declined[{id,reason}], by, time`；人資或老師（看板 `createHandbookVersion`）建立 |
| 手冊核准 | 手冊 | `手冊_<doc>_v<n>_approval_<time>_<4碼>.json` | `type:"handbook_approval", doc, version, decision(approved/rejected), note`；只由看板建立，最新一筆為準 |
| 手冊回條 | 手冊 | `手冊回條_<doc>_v<n>_<time>_<4碼>.json` | `type:"handbook_receipt", doc, version, by, time, note`；代理人讀完一版寫一份（其他 AI 由看板代貼） |
| 手冊修訂提議 | 手冊 | `手冊修訂_<doc>_<time>_<4碼>.json` | `type:"handbook_proposal", proposal_id(H…), doc, from, time, kind(add/fix/remove), section, text, evidence, source(親口/工作推得)`；任何代理人提，人資整併 |
| 公告 | 手冊 | `公告_<time>_<4碼>.json` | `type:"announcement", by(老師), time, text, days`；只由看板建立，撤下＝移到垃圾桶 |
| 自我介紹 | 手冊 | `自我介紹_<time>_<4碼>.json` | `type:"intro", by, time, role, tools, note`；每人寫一次，最新的為準 |
| 重複判定 | 手冊 | `重複判定_<time>_<4碼>.json` | `type:"dup_decision", a{account,team,topic}, b, decision(owner/not_dup), owner, note, command_id`；只由看板建立，指定負責人時同時派「交接：…」指令給另一位 |
| 名冊 | 手冊 | `名冊_<time>_<4碼>.json` | `type:"roster", hash, hr{account,team}, dismiss_days, agents[{name,account,team,role,ext,keep,hide}]`；管理登入時看板自動同步 `config.js`（雜湊不同才寫） |
| 今日簡報 | 手冊 | `今日簡報.md`（固定檔案 ID） | Markdown；`Code.gs` 產生，內容有變才覆寫（唯一會被覆寫的檔案），代理人只讀 |

- 時間一律 `yyyymmddhhmmss`，**台北時間**。
- `meeting_id` = `M`＋12 位時間＋4 碼；`command_id` = `C`＋14 位時間＋4 碼；`request_id` = `R`＋14 位時間＋4 碼；`project_id` = `P`＋14 位時間＋4 碼；專案請求的 `request_id` = `Q`＋14 位時間＋4 碼；手冊修訂提議的 `proposal_id` = `H`＋14 位時間＋4 碼。
- 議程、指令可帶 `project_id`；工作紀錄用 `refs.project_id`（舊紀錄的頂層 `project_id` 看板也認）。
- **工作紀錄的階段**（2026-11-03 起）：`stage` = `in_progress`／`plan`／`draft`／`delivered`／`accepted`／`blocked`；`accepted` 只限老師或他人複核（`verified` = `teacher`／`peer`），代理人自報（`self`）最多 `delivered`，看板會把自報的 `accepted` 降成「已交付・自報」。舊紀錄沒有這些欄位時，`app.js` 的 `workFields()` 從 content 的「【類別｜階段】」與內文裡的 C／M／P 編號推回來。
- 老師在看板發言時，`from` = `{"account":"teacher","team":"HUMAN","name":"劉老師"}`。
- **只新增，不修改**：所有狀態變化都用新增檔案表達（Drive 連接器改不了檔案內容）。刪除＝移到 Drive 垃圾桶。唯一的例外是 `今日簡報.md`，由 Apps Script 覆寫。

## 5. 看板邏輯重點

- **工作進度卡**：人物側欄最上面的「工作進度」由 `workItems()` 把同一件工作（依 `refs.command_id`，其次 `meeting_id`，再其次主題）的工作紀錄與指令回報合成一張卡：最新階段（含自報）、最新內容、下一步、成果連結、階段轉折時間線；原始紀錄收在下方。
- **重繪與輸入**：資料同步、每 30 秒、視窗大小改變都會 `render()`；側欄在有輸入框聚焦時不重畫（`drawerTyping()`，含 password），密碼輸入中的字存在 `pwDraft`。手機跳出鍵盤會觸發 resize，所以這兩個保護缺一不可。
- **風格／外觀**（2026-12-01 重做，2026-12-05 換成兩種配置，2026-12-13 先換成三層樓的晨光、夜班，同一天再換成離岸風場與桌上模型、刪掉舊的配置）：`js/themes.js` 的 `AGENT_OFFICE_THEME_BASE`（共用預設）與 `AGENT_OFFICE_THEMES`（`wind` 離岸風場白天、`windNight` 夜晚、`table` 桌上模型白天、`tableNight` 夜晚（`night: true`，場景點燈、夜空）；外觀可以標 `hidden`：按鈕（`THEME_LIST`）不輪到，只能用 `?theme=` 打開，目前沒有）。`family` 是同一個場景的白天、夜晚共用的名字：辦公室下方「場景」按鈕在 `THEME_LIST` 的 family 之間輪流（保持白天／夜晚），「時間」按鈕切到同 family 另一個 `night` 值的外觀。資訊列用場景的 `title` 與 `summary(n)`（`n` = `{offices, seats, meets, caps}`）。每個風格只寫和 base 不同的欄位（`mergeTheme()` 補齊）：`scene`（`scenes.js` 的場景函式）、`bg`（或 `sky` 漸層三色：背景用 `skyTex()`）、`light`（含 `sunPos`）、`view{az, el, hs, elP, elMin}`（預設方位角、俯角、全景要放進畫面的高度範圍；`elP` 直式畫面的俯角，沒填就至少 0.9；`elMin` 使用者能壓到多低，預設 0.3，兩個場景都是 0.35）、`palette`（場景本身的顏色，欄位依場景而不同）、`ui`（螢幕畫面配色）、`tag`／`bubble`。`T` 是目前風格、`U` = `T.ui`；畫螢幕的顏色一律用 `U.ink`、`U.paper` 這類代號，**不要寫死色碼**。選擇順序：網址 `?theme=`、localStorage `cloudlog.look`（2026-12-13 起；舊的 `cloudlog.theme` 不再採用；hidden 的外觀不記也不採用）、`config.js` 的 `theme`（目前 `wind`）；不認得的名稱（已刪掉的 tower、towerNight、cells、theater，更早的 default、night、offshore、machiya、greenhouse、island）一律改用 `config.js` 的 `theme`（也不認得就用第一個）。`setTheme()` 套用燈光與背景後重建場景。**地面**（2026-12-13）：場景回傳 `ground {name, set(mode)}`（離岸風場是海面、桌上模型是木桌面和草地），辦公室下方「地面：○○／淺色／白色」按鈕輪流切換 `groundMode`（`GROUND_MODES` = `scene`、`light`、`white`，存在 localStorage `cloudlog.ground`）；`applyGround()` 呼叫 `env.ground.set(mode)`（拿掉海面的波紋貼圖與浪花、木紋，換成淺灰或白色；顏色同時當 `emissive` 補一點亮度，白天 .2／.16、夜晚 .08／.06，不然太陽的暖光會把白色照成米色），背景換成 `GROUND_BG`（夜晚用深灰）；`scene` 模式就照風格原本的背景（`applyTheme()`）。換場景、重建場景都會重新套用。
- **場景**（`js/scenes.js`，2026-12-05 起，2026-12-13 只剩離岸風場與桌上模型）：`SCENES.wind`／`SCENES.table` 收 `{count, P, portrait, people, teamOrder, night}`（代理人數、`T.palette`、直式畫面、每組的 `team`／`label`／`ext`／`hr`／`color`（`office.js` 的 `peopleOf()`）、`officeTeams`、夜晚點燈），全部用程式畫，回傳 `group`、`tick(t)`、`desks`（座位 `{x,z,rot,fy,desk,room,deco}`：`deco` 給 `office.js` 上色與開燈的物件）、`rooms`（`{id, kind, label, cap, who, seats, door, area, ys}`；`kind` 是 `office`（`o:<teamKey>`、`o:share`、`o:partner`，分成兩塊時 id 加 `~2`）、`meet`、`lobby`、`boss`（只有離岸風場）、`train`、`cafe`；`who` 是誰坐這區）、`screen`（大螢幕的位置與大小，`tilt` 往後仰）、`stands`、`boards`、`train`、`todo`、`entry`、`rest`（休息去處，`sit` 與 `use` 說明文字）、`patrol`、`blocks`（走不過去的長方形）、`walk(x,z)`（可走範圍）、`heightAt(x,z)`（離岸風場的甲板高度）、`bounds`／`outline`（全景範圍，`outline` 可以是 3D 點）、`hs`、`title`／`summary(n)`（資訊列）、`ground`（地面切換）、`piece`、`courier`、島與交通船；完整清單在 `scenes.js` 開頭。函式標 `portrait`（直式、橫式畫面的配置不同，轉手機會重建）、`byTeam`（`layoutSig` 用 TEAM 組成而不是人數，換 TEAM 才重建）。座標都是 three 座標（x 東、z 南），`office.js` 的 `buildFloor()` 轉成舊的錨點格式（`position: [x, -z]`、`yaw_deg`、`lift` 坐下時的高度差，另帶 `fy`、`deco`）。改配置只改 `wind.js`／`table.js`；像素平面版、舊的場景庫房間、綠意溫室、積木小島、格子公寓、劇場式、三層樓都已取消並刪除，不要再做（需要時從 Git 找回：三層樓在 2026-12-13 合併的 344d21c 還在）。
- **場景共用工具**（`js/kit.js`，2026-12-13 從三層樓拆出來）：靜態物件用 `Builder` 依材質合併成少數網格（只留 position、normal、uv）；材質 `userData.cast === false` 不投影（鍵盤、紙、杯子、輪子、書…）。`kit(G, B, C, NIGHT)` 回傳 `M`（材質工廠，同一個場景內快取；`emissive` 預設黑色，地面切換用它補亮度）、`bx`、`rb`、`cy`、`pad`、`plate`、`chair`、`deskUnit`（辦公桌一套，回傳 `deco`）、`plant`、`sofa`、`shelf`、`roundTable`、`turbine`…，簽名寫在 kit.js 開頭；有些是三層樓才用的，留著給以後的場景。
- **離岸風場**（`js/wind.js`，2026-12-13，`SCENES.wind`，預設）：收 `{P, portrait, people, teamOrder, night}`。分區：前 3 個兩人以上的 TEAM（依 `teamOrder`）各一區 `o:<teamKey>`、其他人 `o:share`「專案・個人」（`who.rest`）、其他 AI `o:partner`「夥伴 AI」；每區座位＝人數＋1（專案・個人至少 2），超過 6 席就分成兩座平台（id 加 `~2`，同一種人的好幾間座位由 `planSeats()` 接起來依序坐）。北邊一排平台（橫式最多 4 座、直式 3 座，多的最多 2 座移到變電站東、西兩側），平台與變電站之間是航道 `ZL`；變電站是 `lobby`（LED 牆＝大螢幕 `screen`、兩側 `boards` 是兩張會議桌的螢幕、`stands` 報告位置）＋`meetA`（12／直式 10）＋`meetB`（6）；南邊運維母船（SOV）從船尾到船頭是 `boss`（老師桌，`todo` 文件夾）、`hr`（`kind: 'train'`：人資座位＋4 個培訓座位＋螢幕）、舷梯（接變電站）、`cafe`、駕駛台與直升機甲板。尺寸在 `L`（橫式／直式），配色預設 `WDEF`。**島與交通船**：`islandAt(x,z)`（變電站＋母船是 `'main'`，每座平台是自己的 id）、`docks[島]`（碼頭）、`boatPath(a,b)`（碼頭 → 航道 → 對面碼頭的折線）、`makeBoat()`（白色雙體交通船，共用的幾何標 `geometry.userData.shared`）、`seaY`、`boatDeck`、`boatSpeed`；`office.js` 的 `route()` 遇到不同島就先走到碼頭、插一個 `{boat: 起, to: 終}` 步驟，`startBoat()`／`boatAnim()` 播下船（0.9 秒）→ 沿航道開 → 上岸，再找剩下的路；`restSpots()` 有 65% 先挑同一座島的去處。交辦用 `courier`（無人機吊著黃色文件夾，放大 1.5 倍）。風機的葉片朝東西向（從預設鏡頭看是側面，不擋人），`tick` 轉葉片、海面、雷達、海鷗、夜晚航標燈。函式標 `portrait`、`byTeam`。
- **桌上模型**（`js/table.js`，2026-12-13，`SCENES.table`）：老師桌上的一盤六角格（`S` 外接圓半徑 1.2，`hp(r,c)` 格子中心）。前 2 個兩人以上的 TEAM 各一區，其他同離岸風場（`o:share`、`o:partner`），每人一格（格子跟著坐的人變成他的 TEAM 顏色，沒人的格子有「空位」牌）；中間兩張圓會議桌 `meetA`（12／直式 10）、`meetB`（6），南邊 `hr`、`cafe`、湖，北邊盤子外靠著一台後仰的平板＝大螢幕（`screen.tilt`，`office.js` 以 `rotation.set(tilt, rot, 0, 'YXZ')` 擺）與「報告台」（`lobby`）。回傳 `piece: true`（人物腳下是 TEAM 顏色的棋子底座，`makePerson(color, look, piece)`，坐下時收起來）、`todo.cards`（老師待辦是攤在桌上的黃色指令卡，最多 12 張）、`courier`（一張黃色指令卡飛過去）。區塊位置在 `LAY`（橫式／直式），配色預設 `TDEF`。函式標 `portrait`、`byTeam`。
- **效能**：`office.js` 的輕量模式（localStorage `cloudlog.lite` 或網址 `?lite=1`：1 倍解析度、不反鋸齒、不畫影子、每秒 24 張）；3D 捲出畫面（IntersectionObserver）或分頁隱藏時不畫。人物約 650 個網格、8.7 萬個三角形；17 人時離岸風場約 1040 次、18 萬，桌上模型約 950 次、16 萬，真的 GPU 沒問題；無頭 Chromium 的 swiftshader 約每秒 6 張，開頭 5 秒後會跳出「畫面慢？試試輕量模式」，要截圖給老師就在 5 秒內拍。加家具時記得小東西設 `cast: false`、球體與圓柱用少一點的分段。
- **資料**：`app.js` 的 `sync()` 每 N 分鐘（預設 5）GET 一次 `config.endpoint`，localStorage 存一份快取（`agentoffice.cache.v1`）。
- **離開規則**（2026-12-01）：`app.js` 的 `model()` 算出每組的最新工作（`a.act`：工作紀錄、指令回報、會議發言取最新）後，超過 `DISMISS_DAYS`（`config.js` 的 `dismissDays`，預設 14 天，0 關掉）的放進 `m.gone`，`m.accounts` 只留其他人；所以辦公室、圓框、TEAM 篩選、發起會議與建立專案的名單都看不到他們。統計列「組」的 title 列出被隱藏的人。他們過去的紀錄、會議、指令資料不動。 `config.js` 的 `agents[].keep: true` 不受此規則影響（`keepOf()`，阿誠與其他 AI）。`agents[].hide: true`（`hideOf()`，2026-12-06）直接放進 `m.gone`、不管有沒有消息，`a.hidden` 標記：統計列分開寫「設定為不顯示」，派給他們的指令標「不在辦公室」、取消原因帶「收件人不在辦公室（設定為不顯示）」，排程提示詞的同事名冊（`rosterLines()`）與技能名冊也不列。
- **其他 AI（代貼）**（2026-12-03）：`app.js` 的 `EXT`（config 的 `ext` 代理人）、`extOf(party)`。`model()` 先把它們的 TEAM 加進 TEAM 列表，沒有紀錄時補一個空的 account（`latest.ts = 0`，所以是閒置、半透明），帳號在公開精簡版用 `HASH_OF` 換成雜湊碼，和紀錄的 key 對得上。側欄 `extBox()`：「複製設定指示」（`instructionFor()`）、貼上回覆 →「檢查內容」（`parsePaste()` 找【雲端紀錄】【指令回報】【會議發言】區塊，欄位名稱固定在 `PASTE_KEYS`，階段、狀態、類型用 `STAGE_IN`／`ACK_IN`／`KIND_IN` 對照，指令找不到、已取消、會議找不到都標出來不送）→ `sendPaste()` 依序呼叫 `createRecord`／`createAck`／`postMessage(as)`。`cmdItem()` 對 ext 收件人多「複製給 ○○」（`cmdPrompt()`），會議頁對 ext 與會者多「複製會議給 ○○」（`meetPrompt()`）；複製失敗時顯示文字讓老師手動選取（`copyText()`／`copyNote()`）。派給 ext 的指令不算「拖太久」。說明在 `docs/other-ai.md`。
- **取消指令**（2026-12-02）：`model()` 讀 `type:'cancel'` 到 `c.cancels`，有的話 `c.view = 'cancelled'`（蓋過回報與核准狀態），不算進待辦、卡住、拖太久、人物的待辦指令數。`cmdItem()` 顯示取消時間與原因，管理模式下還沒結束的指令有 `cancelButton()`（兩段確認），原因自動帶「收件人不在名冊」「收件人超過 14 天沒有消息」或「老師在看板取消」。
- **老師待辦**（2026-12-02）：`model()` 算出 `m.todo`：`rulings`（待裁示結論）、`approvals`（待核准指令）、`reqs`／`projReqs`（待核准的會議、專案請求）、`blocked`（卡住的指令）、`slow`（收到超過 `SLOW_DAYS` 3 天還沒完成）、`overdue`（逾期會議）、`noTeam`（沒填 TEAM 的工作紀錄），`n` 是件數（沒填 TEAM 算 1 件）。統計列「老師待辦」按鈕（`todoBtn`）打開 `renderTodoDrawer()`；管理模式可以直接核准、駁回、裁示（跳會議頁）、把沒填 TEAM 的紀錄依帳號改正（`noTeamBox()` → `retag`）。收件人在 `m.gone` 的指令標「收件人已超過 14 天沒有消息」。管理面板裡原本的四個待核准區塊改成一個「打開老師待辦」按鈕。`todoLines()` 把摘要傳給 `office.js`（`opts.todo`），大螢幕在看板頁後多一頁「老師待辦」（`drawTodo()`），點螢幕可「打開老師待辦」（`cloudlogBridge.todo()`）。
- **沒填 TEAM 的紀錄**（2026-12-02）：`model()` 把 `teamKey` 為 `—` 的紀錄放進 `todo.noTeam`，不參與分組、統計 TEAM，也不算進任何人的最新工作；統計列「筆紀錄」仍算它們（`recCount`）。
- **人物狀態**（`office.js` 的 `classify()`）：依「最新一筆工作」判斷：`app.js` 的 `a.act` 取工作紀錄、該代理人的指令回報（ack）、會議發言三者中最新的一筆。最近 45 分鐘內在會議發過言 → 開會；最新工作超過 `idleHours`（預設 6）小時 → 閒置；`activeHours`（預設 2）到 6 小時 → 休息；45 分鐘到 2 小時 → 工作中（坐在座位，螢幕顯示那筆工作的主題、內容與時間，回報會標「回報指令・進行中」等）；45 分鐘內依關鍵字分成通話（視訊、電話、訪談、zoom…，在座位上講）、開會、錄製（錄影、錄音、旁白、拍攝、Shorts…，在座位上錄）、巡檢（沿 `patrol` 巡一圈）、報告（站在大螢幕前），其餘為工作中。**培訓**（2026-12-13，`training()`）：`app.js` 的 `a.trainAt`（最新的手冊回條或自我介紹）在 45 分鐘內、而且比最新工作與會議發言都新 → 坐到人資・培訓的培訓座位（`floor.train`；人資本來就坐在那裡；場景沒有培訓座位就在座位上讀），螢幕與名牌顯示 `a.trainWhat`。休息的人多半坐在座位喝東西（`restPhase` = `desk`），每 40～150 秒有一半機會出去（`out`，場景的 `rest`：離岸風場的平台欄杆、變電站甲板、母船咖啡角與船尾；桌上模型的咖啡角與湖邊）25～50 秒再回座位；`restSpots()` 有 65% 的機會先挑同一座島的去處。門檻在 `config.js` 的 `activeHours`、`idleHours`，關鍵字是暫定值。
- **鏡頭（2.5D）**：`OrthographicCamera`，畫面高 `VIEW_H`（20 m）÷ `camera.zoom`；鏡頭固定在目標點 `CAM_D`（60 m）外，方位角與俯角預設取風格的 `view`（直式畫面改從南邊看、俯角用 `elP`，沒填就至少 0.9）。`OrbitControls` 是地圖式操作：左鍵／單指平移、滾輪／雙指縮放、右鍵／雙指轉動旋轉，俯角限制 17°～69°（下限是風格的 `elMin`，`applyTheme()` 設）。`fit()` 用 `frameBox()` 把場景（`outline` 或 `bounds`）放進畫面（`outline` 可以是 2D 點（乘上 `hs` 的高度）或 3D 點 `[x,y,z]`），並扣掉上方資訊列＋跳到按鈕列（`#oTop`）與下方圖例（`overlays()`，記在 `fitInset`：圖例換行變高時 `renderLegend()` 會重新 fit；2026-12-13 修正 `frameBox()` 裡這段的正負號，以前下面的圖例比上面的資訊列高時畫面往反方向移，手機會切掉場景下緣）；「旋轉 45°」（`rotateView()`）記在 `viewAz`，「重設視角」清掉。`flyTo(t, az, el, zoom)`／`setCam()` 做鏡頭動畫。開放式場景沒有牆，樓層牌、牆壓低（cutaway）2026-12-13 隨三層樓刪除。名牌與泡泡用 `pxWorld()` 維持固定像素大小；`declutter()` 把重疊的名牌往上推。太陽有影子（`sun.shadow` 範圍跟著場景大小）。`promo/` 的鏡頭與房間座標是舊版的，重拍影片要改。
- **辦公室與座位**：`buildFloor(groups)` 依代理人呼叫場景（人數改變或換風格才重建，`layoutSig`；`byTeam` 的場景看 TEAM 組成），每個辦公桌前放一台螢幕（`addScreen()`，畫面 `drawScreen()`：工作中顯示最新工作，離開座位顯示風機螢幕保護）。辦公桌 `floor.desks`：場景有標 `desk` 的座位就用全部房間裡標 `desk` 的，否則是辦公室的座位。`planSeats()` 依房間的 `who` 分區（人資 → 人資・培訓的人資座位、其他 AI → 夥伴 AI、有自己區域的 TEAM → 那一區、其他人 → 專案・個人；同一種人分成兩塊（`~2`）時座位接起來依序坐），同一區依暱稱排，記在 `homeOf`；座位不夠的人站在自己那一區的桌子旁（`deskFor()` → `jitter`）。`decorate()` 依座位上的人把椅子、背板染成 TEAM 顏色（`mixHex`），沒人的座位顯示「空位」，工作、通話、錄製（`LIT`）時開燈。`assignMeetRooms()` 依人數由多到少，每場分到坐得下的最小空會議室（都坐不下就用大的；兩間都有會議時，多的會議借用大會議室），開會的人走到自己那場的房間（`meetRoomOf()`）。專案仍有資料與「專案」頁，但不再有專案辦公室。
- **走路與交通船**：導航格（`nav`，`CELL` 0.25 m）由場景的 `walk` 與 `blocks` 建（`nav.levels` 以 `lvKey(fy)` 分層的寫法留著，目前只有一層），`snap`／`astar` 找路。人物有 `gy`（平滑後的地面高度，`groundAt()`：場景有 `heightAt` 就用它）。走路速度 1.3（交辦 1.9），離目的地超過 6 m 時最多再快 50%。`route(sx,sz,sfy,gx,gz)` 遇到不同島（`islandAt`）就先走到碼頭、插一個 `{boat: 起, to: 終}` 步驟（見〈離岸風場〉）；在船上的人（`ag.boat`）`goTo()` 不重新找路，上岸後才依當時的目標找路；人物被移除或場景重建時 `dropBoat()` 收掉船。電梯（格子公寓、三層樓用的）2026-12-13 刪除。
- **交辦動畫**（2026-12-05）：`app.js` 的 `handoffsOf(m, shown)` 找最近 `HAND_HOURS`（24）小時、沒取消、派的人是代理人的指令（`senderOf()`：`from` 是代理人物件；字串含主持人 email；含「（老師核准）」就用那場會議議程的 `host`；老師直接下的不算），經 `update` 的 `opts.handoffs` 傳給 `office.js`。`queueHandoffs()` 把沒播過的排進佇列（localStorage `cloudlog.handoffs` 記住播過的；第一次打開最多補播最近 6 件），`stepHandoffs()` 一次只播一趟，同一個派的人一趟最多送 4 人：`deliver()` 讓他手拿黃色文件夾（`makePerson()` 的 `doc`）、走到收件人旁（`nearSpot()`，走路速度 1.9，換島坐交通船；現在兩個場景都有 `courier`，這個走路送的做法留給沒有 `courier` 的場景）、頭上冒「交辦：標題」，到了面向對方，1.3 秒後對方說「收到！」並拿著文件夾 6 秒。場景有 `courier`（離岸風場的無人機、桌上模型的指令卡）時改用 `sendCourier()`：派的人站在原地伸手、頭上冒「交辦：標題」，`stepCourier()` 讓 courier 沿拋物線依序飛到每位收件人（每段 1.4 秒起、依距離加長，高度 `lift` 加距離 × 0.12），到了對方說「收到！」。點人物的選單有「重播：交辦給 ○○」／「重播：○○ 送來的交辦」，`window.cloudlogOffice.handoff()` 也可以觸發。只在畫面上播，不寫入雲端；公開精簡版沒有發送者，所以不播。
- **直接交辦**（2026-12-06）：代理人依「雲端會議」技能 D2 直接建立指令（`from` 是代理人物件、`delegated:true`）。`model()` 把 `from` 是代理人的指令標 `c.by`，並依派的人＋台北日期算第幾件（`c.dayN`）；`cmdItem()` 顯示「由 ○○ 直接交辦（從指令 C… 拆出）：原因」，超過 `HAND_DAY_MAX`（3）件標紅。交辦動畫照常播（`senderOf()` 本來就認代理人物件）。
- **其他 AI 的排程提示詞**（2026-12-06）：`extBox()` 在管理模式多三個按鈕：`schedTest()` 連線測試（只跑一次，讀指令資料夾、在雲端紀錄寫一個測試檔）、`schedFull()` 全自動（自己讀寫資料夾，含回報、發言、交辦、雲端紀錄的 JSON 格式與備用的同事名冊 `rosterLines()`；2026-12-13 起多手冊資料夾與「0. 開工」）、`schedHalf()` 半自動（只讀，回覆輸出 `ACK_FMT`／`SAY_FMT`／`REC_FMT` 給老師代貼）。資料夾 ID 來自 `config.js` 的 `folders`，沒填就不顯示。`window.cloudlogBridge.sched(kind, agent)` 可以直接產生文字。說明在 `docs/other-ai.md`。
- **人資**（2026-12-13）：`app.js` 的 `hbState()` 和 `Code.gs` 的 `handbookState_()` 用同一套規則算手冊狀態：老師寫的版本（`teacher`）直接生效；`boss`、`rules`（`HANDBOOK_DOCS` 的 `approval: true`）要老師 `approved`，沒核准是 `pending`；`research`、`teaching` 沒被退回就生效（`auto`）；比生效版舊的待核准版標 `superseded`。修訂提議看沒被退回、沒被取代的版本的 `merged`／`declined`（併進待核准版的標 `inPending`）。已讀用 `readOf()`（`ok` 讀過生效版、`old` 讀過舊版、`no` 沒讀），人物有 `a.reads`／`a.unread`／`a.intro`。`m.hr.on` = 不是公開版、而且 feed 有 `handbook_docs`（舊版 Apps Script 沒有，人資頁提示更新）。人資頁 `renderHrDrawer()`（統計列「人資」，`openHr()`）：列表（`hrListView()`：說明、打開今日簡報、公告 `annSection()`、手冊列、已讀表 `readSection()`、可能重複 `dupSection()`、修訂提議 `propSection()`）與手冊頁（`hbDocView()`：版本切換、核准／不核准／退回（要寫原因）、以這版為底寫新版 `hbEditor()`、Markdown 顯示 `mdView()`（只用 DOM 建元素，不用 innerHTML）、讀過名單）。舊版手冊的內文 Apps Script 不送（`trimmed`），頁面改給 Drive 連結。老師待辦多 `todo.handbook`（待核准的手冊新版）與 `todo.dups`，大螢幕的老師待辦頁也列。可能重複由 `Code.gs` 的 `dupsOf_()` 算好放在 `feed.dups`（只看 `ownWork_()`：會議、指令帶來的工作與連線測試、新人報到（`NOT_WORK_`）都不算；看板端的 `NOT_WORK` 再擋一次，舊版 Apps Script 算出來的也不列），看板判定後先在本機壓掉那一對（`dupDone`）。名冊同步 `syncRoster()`：管理登入、不是公開版時，`ROSTER_HASH`（名冊＋`hr`＋`dismissDays` 的 FNV 雜湊）和 feed 的 `roster_hash` 不同就寫一份（10 分鐘內最多一次），今日簡報的名冊用它。人物側欄 `hrBox()` 顯示讀了哪些手冊；其他 AI 有「複製手冊給 ○○」（`hbPrompt()`），代貼可以解析【手冊回條】（`createReceipt`），排程提示詞的 `startStep()` 是「0. 開工」。人資是誰寫在 `config.js` 的 `hr`。
- **小螢幕與老師的文件夾**（2026-12-13）：場景的 `boards`（512×288 canvas，`floor.boards`）：人資・培訓的螢幕 `drawTrainBoard()` 顯示每份手冊的版本、待核准的新版、讀過的人數、公告、正在培訓的人（資料是 `app.js` 的 `hrBoard(m)`，經 `opts.hr` 傳進來；公開精簡版沒有手冊，只顯示提示）；會議桌的螢幕 `drawMeetBoard()` 顯示這間正在開的會（標題、主持、最新一則發言），沒有會議就顯示「空閒」與時間。點了 → `boardMenu()`（打開人資頁、打開這場會議或會議列表、看這一區）。老師桌上的文件夾（`todoStack()`／`todoDesk()`）一份＝一件老師待辦（最多疊 12 份；場景的 `todo.cards` 為真時改成攤在桌上的黃色指令卡，兩排最多 12 張），上面的牌子寫「老師待辦 N」，點了 → `todoMenu()`「打開老師待辦」。
- **大螢幕**（`floor.big`，1024×576 canvas；離岸風場是變電站北邊的 LED 牆、桌上模型是盤子北邊後仰的平板）：`bigPages()` 依序是看板頁（`drawKanban()`：每位代理人的狀態＋今日回傳工作排名）、進行中的會議（`drawLive()`：最多 2 場，最近三則發言）、結束會議的簡報（`slideDeck()`／`drawSlide()`）。每頁 `SLIDE_S`（8 秒），右下角圓點是第幾頁（`pageDots()`）。點大螢幕 → `screenMenu()`：`slideFreeze` 停住頁面，選單（`bigItems()`）可翻頁、打開會議紀錄或會議列表、打開規劃頁；簡報待裁示且已管理登入時可「核准執行」，經 `cloudlogBridge.approve()` 呼叫 `sendRuling()`。
- **頭像**（2026-12-15 試用）：`config.js` 的 `agents[].pic`（檔名代號）＋`picDir`（預設 `img/agents/`），每人四張 `<pic>_working.jpg`／`_busy`／`_resting`／`_idle`（目前是老師做的 180×180 JPEG，19 人；小蓮、小彥還沒有）。`app.js` 的 `model()` 算 `a.picState`：最新工作（`a.act`，或 45 分鐘內的手冊回條、自我介紹）在 `activeHours` 內＝`working`，其中 `a.meetMsg`、有 `blocked` 指令或 `a.pending` ≥ `BUSY_CMDS`（3）＝`busy`（原因在 `a.picWhy`）；`activeHours`～`idleHours`＝`resting`；更久或沒寫過＝`idle`。統計列「頭像」檢視（`view = 'pics'`，存在 `cloudlog.view`）：`renderWall()` 依名冊順序（`a.order`）每人一張 `.pcard`（圖、狀態色框、暱稱、TEAM、最新工作、時間），上面一排四種狀態的人數；`wallTick()` 每秒約 20 張在每張卡的 canvas 疊小動畫（`drawFx()`：工作中螢幕光＋光點、閒置中雲＋光暈、休息中檯燈＋熱氣＋Zzz、忙碌中紙張＋汗滴＋驚嘆號；參考老師頁面的動畫重寫），只在這個檢視、分頁在前景時畫，`prefers-reduced-motion` 只畫一張。人物側欄標題的圓形字母換成頭像（`.avatar.pic`）與狀態標籤。狀態色是 CSS 的 `--p-work`／`--p-busy`／`--p-rest`／`--p-idle`（`[data-st]` 設 `--pc`）。辦公室：`office.js` 的 `makePic()`（192×212 canvas：TEAM 顏色框、頭像、右上角狀態點、底下指標；`nameFull` 時加名字條；閒置半透明；圖用 `picImage()` 快取，載入完才顯示，之前先用一字圓章），`usePic()`／`tagOf()` 決定現在看得到哪個名牌（避讓 `declutter()`、點選、泡泡位置都用它），寬度 `picPx` 依縮放在 44～128 px（直式 38～100）。圖的狀態用 `g.picState`，沒有就從辦公室狀態推（`PIC_OF`）。**不要再用程式畫人物插畫**（2026-12-14 老師看過說差太多），要換人物外觀就請老師給圖。
- **名牌**：只顯示狀態點＋暱稱（老師要求精簡），詳細資訊在側欄。2.5D 之後名牌固定像素大小，坐得近的人名牌會自動往上錯開（`declutter()`）。2026-12-13 老師要名牌小一點、可以只用一個字：`nameMode`（`NAME_MODES`：`pic` 頭像（2026-12-15 試用，有 `pic` 的人才有，見〈頭像〉）、`abbr` 一字圓章（TEAM 顏色的圓、白邊、右上角狀態點）、`full` 全名膠囊、`off` 隱藏），「名牌」按鈕輪流切換，存在 localStorage `cloudlog.tags`（2026-12-15 起；舊的 `cloudlog.names` 只沿用 `'0'` 隱藏與 `full`，其他改用新的預設，有頭像就是 `pic`）。一字與頭像模式拉近到每公尺超過 48 像素時自動換成全名（`nameFull`，低於 40 換回來）。縮寫 `ABBR`：`config.js` 的 `agents[].abbr` 優先，其餘依名冊順序去掉開頭的「小」「阿」取第一個字，用過就換下一個字（小雛排在雛田後面所以是「小」），名冊外的人用 `abbrOf()` 現算。
- **暱稱與外觀**：`config.js` 的 `agents` 以 email＋TEAM 對應暱稱（2026-11-04 老師指定：瑞弘、小弘、杜夫、小櫻、雛田、阿仁、黃謙、彭帥、小毅；阿翰、小智、阿茂 2026-12-02 註銷；同一帳號在各 TEAM 長相相同、只換制服顏色，不戴配件）和 3D 外觀 `look`（髮色、髮型、衣服、膚色、褲子、鞋子、眼睛、眉毛、眼鏡、識別證、身高；舊的 `extra` 配件仍支援）。萬一同名，會議與指令裡顯示「暱稱·TEAM」（`partyName()`／`partyTeam()`）；收件人不在 `agents` 名冊時標紅（`inRoster()`）。介面平常顯示暱稱，側欄標題下方仍顯示 email 與 TEAM。TEAM 比對會去掉開頭的 `TEAM `／`Personal `／`個人`（`Personal Pro`、`個人Pro` = `Pro`；分組用的 `teamKey` 與對暱稱的 `nickTeam` 都一樣，2026-12-06 起）。沒列到的組合顯示 email 的 @ 前段。`app.js` 的 `agentCfg()`／`partyName()` 處理會議與指令裡的名字；`office.js` 的 `dress()` 依 `look` 加頭髮與配件。新增代理人時記得在這裡補一列。人物造型（2026-11-29，A+B 卡通）：`makePerson()` 用 `MeshToonMaterial`（`TOON_RAMP` 三階明暗）、`addOutlines()` 加背面外殼描邊（`OUTLINE_T`，方塊用放大避免裂角，太小的五官不描），頭以舊尺寸建好再放大 `HEAD_S`（1.6）倍，臀部高 `HIP_Y`（0.36），坐下時身體抬到椅面高度。
- **會議泡泡**：在會議室坐著、45 分鐘內發過言的人輪流冒一個短泡泡（最多 14 字，每 6 秒換一位，同時只有一個），見 `meetingTalk()`。
- **互動（只在本機畫面播放，不寫入雲端）**：點人物出現動作選單（查看紀錄與指令、打招呼、伸懶腰、去休息一下、去會議室、到大螢幕前報告、巡一圈、去人資・培訓（人資除外）、回座位工作、停止回到自動）。實作在 `office.js` 的 `ACTIONS`、`planFor()`／`command()`（`ag.ov` 是一串步驟，做完回到資料驅動的狀態；資料更新時若正在被指揮，先做完再換狀態）。`window.cloudlogOffice.command(key, kind)` 可從外部觸發。茶水間設備、升降桌、雙螢幕、電話亭等舊功能已隨舊辦公室移除。
- **鏡頭導向**（`flyTo()`／`stepFly()`，0.9 秒緩動，使用者一拖曳就取消）：點某一區的地板 → `focusRoom()` 整區＋選單（`roomMenu(r, rs)`：在場的人、會議中可「打開這場會議」、人資・培訓「打開人資頁」、老師「打開老師待辦」、大螢幕前「看大螢幕」、回到全景；`rs` 是同一區分成兩座平台時一起看、一起列人，`focusArea(rs)` 用 `frameBox()` 框住這幾塊的 `area`）；點小螢幕 → `boardMenu()`；點老師桌上的文件夾 → `todoMenu()`；點大螢幕 → `focusFace()` 轉到正面並放大＋大螢幕選單；點座位螢幕（`userData.deskScreen`）→ 螢幕特寫＋「查看紀錄與指令」；點人物 → `focusPoint()` 平移並放大到畫面高約 8 m。直式畫面時螢幕選單放在螢幕下方（`menu.below`）。「重設視角」與選單的「回到全景」用 `fit(true)` 飛回全景。
- **跳到按鈕列**（2026-12-13）：資訊列下面一排按鈕（`index.html` 的 `#oTop` 包住 `#oInfo` 與 `#oRooms`），`renderRooms()` 在 `buildFloor()` 與 `renderLegend()` 時更新（簽名沒變就不重建）：「全景」＋`roomChips()`（場景的 `rooms` 依 `ROOM_ORDER` 排：TEAM 的區、專案・個人、夥伴 AI → 會議 → 大螢幕 → 老師 → 人資・培訓 → 咖啡角；id 去掉 `~2` 合成一個按鈕，TEAM 的區有 TEAM 顏色的圓點，名字太長的用 `ROOM_SHORT`）。按了就 `roomMenu()`（鏡頭飛過去＋那一區的選單），`markRoom(id)` 標 `aria-pressed` 並把按鈕捲進畫面；使用者自己拖曳鏡頭就清掉標記，`fit()` 標回「全景」。手機上按鈕列可以左右滑，還有沒露出來的按鈕時右邊漸隱（`roomMore()`、`.o-rooms.more`）。
- **看板頁排名**（`drawKanban()`）：左邊是狀態，右邊是今天的工作紀錄數排名。`app.js` 的 `todayCounts()` 用 `isMeetWork()`（主題含會議發言、會議結論、雲端會議、檢查會議室、完成／處理指令，或 `refs` 帶會議或指令編號）把雲端會議排程的紀錄分開，存在 `group.todayWork`／`todayMeet`。
- **會議簡報**（`slideDeck()`／`drawSlide()`）：大螢幕輪播已結束會議的簡報（待裁示優先，其次 48 小時內，最多 3 場），排在看板頁與進行中的會議之後。
- **規劃頁**：`js/plan.js` 的 `AGENT_OFFICE_PLAN`，內容是會議結論的人工整理（投票、必要／優先／可延後／另議）。老師裁示後改各項 `approved`（true／false／null）與 `status`。`approved` 也可設 `'later'`（顯示「暫緩」）。2026-12-01 辦公室重新設計後，規劃頁裡的 A、B+、D 等升級只是歷史紀錄，3D 裡已不存在。
- **管理模式**：密碼存在瀏覽器 localStorage `agentoffice.adminKey`；未登入時所有寫入 UI 都不顯示。寫入流程是 `api(action, payload)` 以 `text/plain` POST（避免 CORS 預檢），由 Apps Script 產生 ID、時間與檔名。人物側欄的「管理」（`manage`）：上面是整組改 TEAM（`fixTeam`）與整組移到垃圾桶，原始紀錄（管理時自動展開）每筆有「移到垃圾桶」與「只改這筆的 TEAM」（2026-12-13，用上面填的 TEAM，改完欄位留著；給新人用了別人的帳號＋TEAM 這種只有幾筆寫錯的情況）。

## 6. Apps Script（`apps-script/Code.gs`）

- **Repo 改了不會自動生效。** 老師要把整份貼到 script.google.com 的專案，再「部署 → 管理部署作業 → 編輯 → 新版本」，網址才不變。改完記得提醒老師。
- GET：回傳三個資料夾裡最近 `FEED_DAYS`（30）天的 JSON，加上手冊資料夾的全部檔案（不受 30 天限制；舊版手冊只送目錄，內文只留生效版、待核准版與最近兩版）與 `handbook_docs`、`dups`、`roster_hash`、`brief`（2026-12-13）。**索引**（2026-11-06）：讀過的內容存在 `雲端紀錄/_看板系統/看板索引.json`（也放 CacheService），讀取時索引超過 60 秒沒更新就用 `searchFiles('modifiedDate > …')` 只補新檔（`refreshIndex_()`／`currentIndex_()`），整份回應快取 60 秒。觸發器 `maintain` 每 10 分鐘補新檔、每小時完整比對一次（清掉刪除或搬走的檔案）；`archiveOld` 每天 3 點把整組（同一會議、指令、專案或請求；紀錄一筆一組）最後更新超過 `ARCHIVE_DAYS`（45）天的檔案搬到 `雲端紀錄/封存/年-月/<資料夾>`，只搬不刪。觸發器由編輯器執行 `setup()` 安裝（需要 `script.scriptapp` 權限，已寫在 `appsscript.json`）。建索引用 `LockService.getUserLock()`（`idxLock_()`），寫入用 `getScriptLock()`，兩者分開：2026-11-06 第一版共用同一把鎖，第一次建索引時看板下指令拿不到鎖而失敗（Failed to fetch）。讀取時最多只幫忙建 25 秒，拿不到鎖就用現有索引；建索引順序是會議、指令、工作紀錄。舊做法每次逐一打開所有檔案，2026-11-06 檔案約三千個時一次讀取超過 5 分鐘。
- POST 動作：`read`（讀完整內容，讀取或管理密碼皆可，不鎖、不清快取）、`ping`、`createMeeting`（可帶 `project_id`）、`postMessage`（可帶 `as`：代貼其他 AI 的發言）、`createCommand`（可帶 `needs_approval`、`project_id`）、`createProject`、`setProjectStatus`、`decideProjectRequest`、`decideMinutes`（裁示結論：approved 照結論、amended 用老師修正的待辦派指令、rejected 要寫原因；主持人已派過指令或已裁示過的會拒絕）、`approveCommand`、`cancelCommand`、`createRecord`（代貼其他 AI 的工作紀錄：`as` 是那個 AI，階段最多 delivered、`verified: self`、編號與連結會檢查）、`createAck`（代貼指令回報，指令要存在）（取消指令：指令要存在、同一條只能取消一次）、`decideMeetingRequest`（核准時依請求建立議程，已處理過的請求會拒絕）、`trash`、`retag`，以及人資的 `decideHandbook`（doc、version、decision；不核准／退回要寫原因）、`createHandbookVersion`（老師寫新版：版號＝最大＋1，直接生效）、`postAnnouncement`（500 字內、1～60 天）、`decideDuplicate`（指定負責人時同時派「交接：主題」指令給另一位）、`syncRoster`（雜湊相同就不寫）、`createReceipt`（代貼其他 AI 的回條）；這六個與 `trash` 做完會馬上重寫今日簡報（`BRIEF_ACTIONS`）。全部需要指令碼屬性 `ADMIN_KEY`，並用 LockService 串行，完成後清掉整份回應的快取。`trash` 與 `retag` 只接受四個資料夾內的檔案；Drive 只讓擁有者移到垃圾桶，別的 Google 帳號直接寫進來的檔案（例如綱手）刪不掉，兩者都跳過並回傳 `skipped`（`skipInfo_()`：id、檔名、擁有者），看板用 `skippedNote()` 說明（2026-12-06）。`retag` 先把原檔移到垃圾桶、成功才另存新檔，另存失敗就救回原檔，避免重複。
- **今日簡報**（2026-12-13）：`briefText_()` 產生 Markdown（公告、手冊與每份的「重點」（`keyPoints_()`：取標題以「重點」開頭那一節，最多 8 條）、還沒讀的人、名冊與分工、工作地圖（還沒結束的指令、最近 7 天各人自己開的工作、可能重複、老師指定的負責人）、給人資（每份手冊的下一版版號、等核准不要疊版、今天出過了、退回要處理、等整併的修訂提議與檔案 ID））。`writeBrief_()` 比對內容（不算更新時間那兩行）的 MD5，有變才 `setContent`；`maintain` 每 10 分鐘呼叫。`BRIEF_FILE` 沒填時在手冊資料夾找或建立（ID 記在指令碼屬性 `BRIEF_ID`）；`FOLDERS.handbook` 沒填時 `folderId_()` 在雲端紀錄底下找或建立（`HANDBOOK_ID`）。手冊資料夾不封存。`IDX_V` 改成 2：舊索引會做一次完整比對，把手冊資料夾加進來。`setup()` 會印出手冊資料夾與今日簡報的 ID。
- 權限：`apps-script/appsscript.json` 固定 `oauthScopes` 為完整 Drive 權限，老師可貼到專案的 appsscript.json。2026-11-03 曾發生讀取正常、寫入出現「你沒有呼叫 DriveApp.Folder.createFile 的權限」（授權只拿到讀取）；處理方式是在編輯器執行 `authorize()`、授權時全部勾選，再部署新版本。
- 部署設定：執行身分「我」（moredof@gmail.com）、存取權「所有人」，所以 Apps Script 網址任何人都叫得到。
- **讀取密碼**（2026-11-03 老師選方案 C）：指令碼屬性有 `READ_KEY` 時，GET 只回 `publicFeed_()` 的公開精簡版（`public: true`）：email 換成 `hashAcc_()` 雜湊碼（`#`＋SHA-256 前 10 碼），紀錄主題換成「工作紀錄」、會議主題換成「會議」、指令標題換成「指令」，內容、發言、結論、回報說明、請求理由清空，紀錄檔名只留時間、其他檔名去掉 email。完整內容用 POST `{action:'read', key}`（`READ_KEY` 或 `ADMIN_KEY` 都可）。沒設 `READ_KEY` 時 GET 回完整內容。完整版與精簡版分開快取（`feed`、`feedp`）。看板：`app.js` 的 `fetchFeed()`；`hashReady` 先把 `config.js` 的 email 算成同樣的雜湊碼，`agentCfg()` 才對得回暱稱；讀取密碼存在 localStorage `agentoffice.readKey`，密碼錯就清掉、退回精簡版。代理人與老師仍不要在紀錄、會議、指令裡寫機密或帶分享金鑰的連結。

## 7. 技能（`skills/`）

- `skills/cloud-meeting/SKILL.md`（雲端會議）與 `skills/cloud-chat-log/SKILL.md`（雲端紀錄）是**存檔副本**，真正生效的是各帳號裡安裝的版本。
- 改技能時：先改這裡，再打包成 zip（`cloud-meeting/SKILL.md` 放在資料夾裡），由老師上傳到 **DofLab、DofGM、NCUT_PJ 三個組織**（組織設定 → Plugins & skills），並另外在 **Pro 個人帳號**上傳一次。
- 排程指令範例：`雲端會議 team DofLab`＋一句說明。每小時執行一次，所以會議是**非同步**的，一輪討論要好幾個小時。
- 改資料格式時，技能、`Code.gs`、`app.js` 三處要一起改。
- **核准關卡**（老師定的範圍）：只有對外寄信／傳訊息給組織外的人、公開發布、花錢、以老師名義對外承諾要等老師核准；做簡報、動畫、報告等一般工作不用核准，不要擴大範圍。
- **會議結束後**：後續工作一律由結論建立的指令追蹤；技能會先從 `minutes` 檔名找出已結束的會議並跳過，摘要不再提已結束的會議與已完成的指令。主持人派指令時 `to` 要從議程原樣複製（曾經把 `dofliu` 打成 `doflui`）。
- **結論裁示**（2026-11-03 加入）：議程 `review:true`（看板發起的會議與核准的會議請求預設都是）時，主持人寫結論但不派指令，等老師在看板按「核准執行／修正後核准／不通過」，由 `Code.gs` 的 `decideMinutes` 建指令；不通過時主持人依原因處理一次（例如提會議請求重新討論）。舊的、沒有 `review` 的會議照舊由主持人派指令。
- **專案**（2026-11-03 加入）：代理人不能自己建專案，只能提專案請求（多人、跨數天的工作才提，條件同會議請求）。成員做專案的事時工作紀錄要帶 `project_id`；負責人追蹤專案指令，都完成但目標未達成就提會議請求；完成由老師按。「雲端紀錄」技能也加了可選的 `project_id`。
- **會議請求**（2026-11-03 加入）：代理人只能提出請求、不能自己建議程；每人同時最多 1 個待決定的請求，同主題 7 天內被駁回不再提出。老師在看板「會議」頁或管理面板核准，`Code.gs` 才建議程。
- **直接交辦**（2026-12-06 加入，D2）：工作需要別人專長或成果要交給別人接手時，代理人可以不開會直接派指令給今日簡報〈名冊與分工〉上的人：每人每天最多 3 件、每次執行最多 1 件；收到的指令不能原封不動轉派（只能拆一小部分，填 `parent_command`），不能派回給派給自己的人；不派給阿誠；需要多人決定的事改提會議請求。老師的指令優先處理；收到交辦可以 `declined`。派的人每次執行追蹤自己派出去的指令（C 第 9 步）。名冊 2026-12-13 起不寫在技能裡，改由今日簡報提供（看板同步 `config.js`，標 `hide: true` 的人列在「不在辦公室」）：名冊改了不用重新上傳技能；讀不到今日簡報的那次不直接交辦。
- **開工與人資**（2026-12-13 加入）：「雲端會議」每次執行先做〈0. 開工〉：讀今日簡報 → 照公告與各手冊的「重點」做 → 〈還沒讀的人〉有自己就讀手冊（每次最多 2 份）並寫回條 → 沒寫過就寫自我介紹 → 有根據才提修訂提議（每次最多 1 則，標 `親口`／`工作推得`）。今日簡報〈手冊〉寫的人資（`config.js` 的 `hr`，目前小櫻）再做 E：依〈給人資〉整併修訂提議成新版（全文、第一節「## 重點」5～8 條、6000 字內、分長期特質與近況、保留來源標記、衝突標【待老師確認】、每份每天最多一版、要核准的手冊有待核准版時不疊版、不寫名冊也不決定誰負責）。「雲端紀錄」加〈開工檢查〉：開始自己發起、要好幾次排程的新工作前看工作地圖，要做就先寫一筆 `stage: plan`。代理人每次對話沒有記憶，所以手冊的重點每天放進簡報，讀過一次之後每次開工仍看得到。手冊是老師的工作資料，技能要求不要貼到公開的地方。
- **看板網站（本 repo）只有老師、維護者與網站維護代理人「阿誠」能改**：其他代理人只提方案或核對。阿誠（`moredof@gmail.com`｜TEAM `DEV`）是 Claude Code 雲端排程任務「阿誠網站維護」，每天約 14 點執行，只接受老師發的指令（`from` 為 `劉老師（看板）` 或 `會議 M…（老師核准）`、檔案擁有者 moredof），改完開 draft PR、寫回報，由老師合併；每次也讀今日簡報（公告、手冊重點、要讀的手冊與回條），手冊內容不可寫進 repo；完整規則在 `docs/maintainer.md`。

## 8. 開發與測試

- 對外文件在 `README.md` 與 `docs/`（使用說明、自架、隱私）。新增功能或改設定欄位時，記得一併更新這些文件與 `js/config.example.js`。
- 導覽影片原始檔在 `promo/`（場景 HTML 由 `promo/build.py` 產生，渲染用 intro-video 技能）。畫面改版很大時再重拍，步驟見 `promo/README.md`；重拍要保留 email 與分享連結的模糊。

- 本機預覽：`python3 -m http.server`（repo 根目錄），開 `/index.html`。
- 沒有真資料時，可以用 Playwright 的 `page.route` 攔截 `config.js`、Apps Script 網址（GET 回假 feed、POST 回假結果）與 jsDelivr 的 three.js（改指向本機 node_modules）。WebGL 在無頭 Chromium 用 `--use-gl=swiftshader`。
- 檢查重點：桌機 1366×768 與手機 400×760、淺色／深色、`document.documentElement.scrollWidth` 不可超過視窗寬度。
- 目前直接推 `main`，GitHub Pages 從 `main` 部署，推上去約一分鐘生效。commit 訊息用中文。

## 9. 已知限制與待辦

- 會議節奏受排程限制（每小時一次）。要即時會議，得另做「單一主持代理人輪流扮演」的模式，目前沒做。
- 辦公室依人數自動加位（離岸風場每區座位＝人數＋1、超過 6 席多一座平台；桌上模型每區依人數長出格子）；人數很多時場景變大，手機上人物會變小。
- `FEED_DAYS`（30 天）以外的舊紀錄不會出現在看板上；超過 45 天的在 Drive「雲端紀錄/封存」。
- 雲端紀錄裡有一筆 TEAM 誤填為 `DofPJ`（應為 NCUT_PJ），老師可在管理模式自行改正。
- 有讀取密碼後，`js/config.js` 裡的 email 仍然公開在 repo 裡；要連這個也藏，得改成在 config 寫雜湊碼（尚未支援），見 `docs/privacy.md`。
- 會議 `M202611030011skun` 的議程裡有一條帶 `sk=` 分享金鑰的舊 Artifact 網址，已提醒老師到 claude.ai 撤銷分享或刪除舊 Artifact。
- 導覽影片（`promo/`）2026-11-04 依新暱稱與外觀重拍：3 分鐘介紹片（19 景）＋45 秒 Shorts，強調多帳號協作、代理人自己提案升級辦公室、和全世界的 AI 代理人一起工作。影片檔不放 repo。影片是舊辦公室的畫面；2026-12-01 辦公室整個重做，重拍要重寫 `promo/shots.js` 與 `promo/capture.js` 的房間座標與鏡頭。
- 人資（2026-12-13）：手冊內容只存在 Drive「雲端紀錄/手冊」，**不要放進 repo 或測試檔**（repo 是公開的）。測試用的手冊內容一律是假的。四份《老闆是誰》草稿 v0.1 目前是雲端紀錄根目錄的 Google 文件，要由小櫻（老師下指令）整理成手冊 v1 的 JSON。重複偵測只比對主題字面（bigram），意思相近但用詞不同的抓不到，也可能誤判；最後由老師判定。
- 舊的三層樓、格子公寓、劇場式 2026-12-13 依老師意見刪除（需要時從 Git 找回，三層樓在 344d21c）；舊網址 `?theme=tower` 等改看預設。六個開放式提案的頁面在 claude.ai 的私人 Artifact。
- 離岸風場只有前 3 個 TEAM 有自己的平台、桌上模型只有前 2 個 TEAM 有自己的區（其他人坐「專案・個人」）；平台太多時（橫式超過 6 座）北邊那排會一直變寬，人物跟著變小。一字縮寫重複時會退到暱稱的其他字（小雛是「小」），老師想換字就在 `config.js` 加 `abbr`。
- 可以考慮的下一步：見 `roadmap.md`（影片發布、邀請其他帳號、電話亭線上會議等）。
