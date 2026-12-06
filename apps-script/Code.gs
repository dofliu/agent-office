/**
 * 雲端紀錄看板的資料來源（Google Apps Script 網頁應用程式）。
 *
 * GET  ：以部署者本人的身分讀取三個 Drive 資料夾中的 JSON 檔（最近 FEED_DAYS 天），合併成一份 JSON 給看板。
 *        讀過的內容存在索引檔，之後只讀新增或改過的檔案；觸發器定時補新檔、每天封存舊檔（第一次部署後在編輯器執行 setup）。
 *        指令碼屬性有設 READ_KEY 時，GET 只回「公開精簡版」：沒有紀錄內容、會議發言、指令內文，email 換成雜湊碼。
 *        完整內容要用 POST {action:'read', key:READ_KEY（或 ADMIN_KEY）} 取得。沒設 READ_KEY 時 GET 回完整內容（舊行為）。
 * POST ：read 以外都是管理模式的寫入（發起會議、老師發言、下指令、核准指令、改 TEAM、移到垃圾桶），需要管理密碼。
 *        密碼放在「專案設定 → 指令碼屬性」的 ADMIN_KEY；沒設定時一律拒絕寫入。
 *
 * 部署：script.google.com 新專案貼上本檔 → 部署 → 新增部署作業 → 「網頁應用程式」
 *       → 執行身分「我」、存取權「所有人」。修改後用「管理部署作業 → 編輯 → 新版本」，網址不變。
 */
const FOLDERS = {
  records:  '1tQdylp4A4dEwwrIg02F_rXz_YQMlh0P9', // 雲端紀錄
  meetings: '1pnAenSepEr8SwEWr_nM6rozP-f73MJcp', // 雲端紀錄/會議室
  commands: '1kkskSf6TDcHaAxDwv9M_ZDxgsBmYGMGm'  // 雲端紀錄/指令
};
const FEED_DAYS = 30;      // 看板只顯示最近 N 天內更新過的檔案
const ARCHIVE_DAYS = 45;   // 超過 N 天沒有更新、整組都結束的檔案，每天凌晨搬到「雲端紀錄/封存/年-月/」（不刪除）
const FEED_TTL = 60;       // 整份回應快取秒數；索引超過這個秒數沒更新，下一次讀取會先補新檔
const SYS_FOLDER = '_看板系統', INDEX_NAME = '看板索引.json', ARCHIVE_FOLDER = '封存';
const DIR_ZH = { records: '雲端紀錄', meetings: '會議室', commands: '指令' };
// 2026-11-06：資料夾檔案變多後，舊做法每次都逐一打開所有檔案，讀一次要 5 分鐘以上。
// 改成「索引」：讀過的檔案內容存在 雲端紀錄/_看板系統/看板索引.json，之後只讀新增或改過的檔案；
// 觸發器每 10 分鐘補新檔、每小時完整比對一次（清掉刪除或搬走的檔案），每天凌晨封存舊檔。安裝方式見 setup()。

function doGet() {
  const locked = !!PropertiesService.getScriptProperties().getProperty('READ_KEY');
  return ContentService.createTextOutput(feedText_(locked)).setMimeType(ContentService.MimeType.JSON);
}
// 完整版或公開精簡版的整份 JSON（各自快取 FEED_TTL 秒）
function feedText_(publicOnly) {
  const cache = CacheService.getScriptCache(), key = publicOnly ? 'feedp' : 'feed';
  let body = getChunked_(cache, key);
  if (body) return body;
  let full = getChunked_(cache, 'feed');
  if (!full) { full = JSON.stringify(feedFromIndex_(currentIndex_(cache))); putChunked_(cache, 'feed', full, FEED_TTL); }
  if (!publicOnly) return full;
  body = JSON.stringify(publicFeed_(JSON.parse(full)));
  putChunked_(cache, 'feedp', body, FEED_TTL);
  return body;
}

// ---------------------------------------------------------------- 公開精簡版
// 只留 3D 辦公室需要的骨架：誰（email 換成雜湊碼）、哪個 TEAM、什麼時間、會議與指令的狀態。
// 紀錄主題與內容、會議主題與發言、結論、指令內文、回報說明一律拿掉。
function hashAcc_(a) {
  a = String(a || '').trim().toLowerCase();
  if (!a || a === 'teacher') return a;
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, a, Utilities.Charset.UTF_8);
  return '#' + d.slice(0, 5).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}
function hp_(p) { return p && typeof p === 'object' ? { account: hashAcc_(p.account), team: p.team || null, name: p.team === 'HUMAN' ? p.name : undefined } : null; }
function publicFeed_(feed) {
  // 檔名也可能夾帶 email 或主題（代理人沒照標準檔名時）：紀錄只留時間，其他檔名把 email 洗掉
  const scrub = t => String(t || '').replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g, '#');
  const pick = (files, fn, rec) => (files || []).map(f => ({ id: f.id, modified: f.modified, data: f.data ? fn(f.data) : null,
    title: rec ? '雲端紀錄_' + ((/\d{14}/.exec(f.title || '') || [''])[0]) + '.json' : scrub(f.title) })).filter(f => f.data);
  const hps = arr => (Array.isArray(arr) ? arr : []).map(hp_).filter(Boolean);
  const rec = o => {
    const acc = o.account || o.email || o['帳號']; if (!acc) return null;
    const refs = o.refs && typeof o.refs === 'object' ? o.refs : {};
    const id = (v, re) => (re.test(String(v || '')) ? String(v) : undefined);
    return { account: hashAcc_(acc), team: o.team || o.TEAM || o.Team || o['所屬'] || '', last_time: o.last_time || o.time || o.timestamp || o['時間'] || '', topic: '工作紀錄', content: '',
      stage: o.stage || undefined, verified: o.verified || undefined, project_id: id(o.project_id || refs.project_id, /^P\d{14}\w{4}$/),
      refs: { command_id: id(refs.command_id, /^C\d{14}\w{4}$/), meeting_id: id(refs.meeting_id, /^M\d{12}\w{4}$/), project_id: id(refs.project_id || o.project_id, /^P\d{14}\w{4}$/) } };
  };
  const meet = o => {
    switch (o.type) {
      case 'agenda': return { type: 'agenda', meeting_id: o.meeting_id, title: '會議', host: hp_(o.host), attendees: hps(o.attendees), created: o.created, deadline: o.deadline, project_id: o.project_id || undefined, review: o.review || undefined,
        source_request: o.source_request || undefined, requested_by: hp_(o.requested_by) || undefined };
      case 'message': return { type: 'message', meeting_id: o.meeting_id, msg_id: o.msg_id, from: hp_(o.from), time: o.time, reply_to: o.reply_to || null, mentions: [], kind: o.kind, content: '' };
      case 'minutes': return { type: 'minutes', meeting_id: o.meeting_id, by: hp_(o.by), time: o.time, summary: '', decisions: [], actions: (o.actions || []).map(x => ({ to: hp_(x.to), task: '', command_id: x.command_id || null })) };
      case 'meeting_request': return { type: 'meeting_request', request_id: o.request_id, from: hp_(o.from), created: o.created, title: '會議請求', host: hp_(o.host), attendees: hps(o.attendees), hours: o.hours };
      case 'request_decision': return { type: 'request_decision', request_id: o.request_id, time: o.time, decision: o.decision, meeting_id: o.meeting_id || null };
      case 'minutes_decision': return { type: 'minutes_decision', meeting_id: o.meeting_id, time: o.time, decision: o.decision, note: '', actions: (o.actions || []).map(x => ({ to: hp_(x.to), task: '', command_id: x.command_id })) };
      default: return null;
    }
  };
  const cmd = o => {
    switch (o.type) {
      case 'command': return { type: 'command', command_id: o.command_id, to: hp_(o.to), created: o.created, title: '指令', priority: o.priority, needs_approval: !!o.needs_approval, source_meeting: o.source_meeting || null, project_id: o.project_id || undefined };
      case 'project': return { type: 'project', project_id: o.project_id, title: '專案', goal: '', lead: hp_(o.lead), members: hps(o.members), created: o.created, deadline: o.deadline || '' };
      case 'project_status': return { type: 'project_status', project_id: o.project_id, time: o.time, status: o.status, note: '' };
      case 'project_request': return { type: 'project_request', request_id: o.request_id, from: hp_(o.from), created: o.created, title: '專案請求', lead: hp_(o.lead), members: hps(o.members) };
      case 'project_decision': return { type: 'project_decision', request_id: o.request_id, time: o.time, decision: o.decision, project_id: o.project_id || null };
      case 'ack': return { type: 'ack', command_id: o.command_id, by: hp_(o.by), time: o.time, status: o.status, stage: o.stage || undefined, verified: o.verified || undefined, note: '' };
      case 'approval': return { type: 'approval', command_id: o.command_id, time: o.time, decision: o.decision };
      case 'cancel': return { type: 'cancel', command_id: o.command_id, time: o.time, note: '' };
      default: return null;
    }
  };
  return { generated: feed.generated, public: true, records: pick(feed.records, rec, true), meetings: pick(feed.meetings, meet), commands: pick(feed.commands, cmd) };
}

// ---------------------------------------------------------------- 索引
// 索引格式：{ v, updated（毫秒）, lastFull, partial, files: { 檔案ID: { k: 資料夾, t: 檔名, m: 更新時間（毫秒）, d: 內容 } } }
function getOrCreateFolder_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function sysFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('SYS_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* 被刪掉就重建 */ } }
  const f = getOrCreateFolder_(DriveApp.getFolderById(FOLDERS.records), SYS_FOLDER);
  props.setProperty('SYS_FOLDER_ID', f.getId());
  return f;
}
function indexFile_() { const it = sysFolder_().getFilesByName(INDEX_NAME); return it.hasNext() ? it.next() : null; }
function loadIndex_(cache) {
  const c = getChunked_(cache, 'idx');
  if (c) { try { return JSON.parse(c); } catch (e) { /* 壞掉就從 Drive 讀 */ } }
  const f = indexFile_();
  if (f) { try { const idx = JSON.parse(f.getBlob().getDataAsString('UTF-8')); if (idx && idx.files) return idx; } catch (e) { /* 重建 */ } }
  return { v: 1, updated: 0, lastFull: 0, partial: false, files: {} };
}
function saveIndex_(cache, idx) {
  const text = JSON.stringify(idx), f = indexFile_();
  if (f) f.setContent(text); else sysFolder_().createFile(INDEX_NAME, text, 'application/json');
  putChunked_(cache, 'idx', text, 21600);
}
// 補進新增或改過的檔案。full = 完整比對（也清掉已刪除、搬走或超過 FEED_DAYS 天的檔案）。
// 時間到了（deadline）就先停，標記 partial，下次接著做。
// 建索引用的鎖：和寫入用的 ScriptLock 分開，建索引（可能好幾分鐘）時看板照樣可以發起會議、下指令。
const idxLock_ = () => LockService.getUserLock();
const SCAN_ORDER = ['meetings', 'commands', 'records'];   // 會議與指令先建（檔案少、看板最需要），工作紀錄最後
function refreshIndex_(idx, full, deadline) {
  const now = Date.now(), since = now - FEED_DAYS * 86400000, seen = {};
  const q = full || !idx.updated ? null : 'modifiedDate > "' + new Date(idx.updated - 120000).toISOString() + '"';   // 重疊 2 分鐘，避免漏檔
  let partial = false;
  scan:
  for (const name of SCAN_ORDER) {
    const folder = DriveApp.getFolderById(FOLDERS[name]);
    const it = q ? folder.searchFiles(q + ' and trashed = false') : folder.getFiles();
    while (it.hasNext()) {
      if (Date.now() > deadline) { partial = true; break scan; }
      const f = it.next(), id = f.getId(), title = f.getName();
      if (!/\.json$/i.test(title) && f.getMimeType() !== 'application/json') continue;
      if (f.isTrashed()) continue;
      seen[id] = 1;
      const m = f.getLastUpdated().getTime(), cur = idx.files[id];
      if (m < since) { delete idx.files[id]; continue; }
      if (cur && cur.m === m && cur.k === name) continue;
      let d = null;
      try { d = JSON.parse(f.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '')); } catch (e) { d = null; }
      idx.files[id] = { k: name, t: title, m: m, d: d };
    }
  }
  if (full && !partial) { for (const id in idx.files) if (!seen[id]) delete idx.files[id]; idx.lastFull = now; }
  for (const id in idx.files) if (idx.files[id].m < since) delete idx.files[id];
  for (const id of trashedIds_()) delete idx.files[id];
  idx.partial = partial;
  if (!partial) idx.updated = now;   // 記「開始掃」的時間：掃描途中新增的檔案，下次補新檔時一定找得到；沒做完就不前進
  return idx;
}
// 讀取時用：索引超過 FEED_TTL 秒沒更新就先補新檔（最多 25 秒；第一次建索引時只幫忙做一小段，大部分交給觸發器）。
// 拿不到建索引的鎖（觸發器正在做）就直接用現有的索引，不讓看板等。
function currentIndex_(cache) {
  let idx = loadIndex_(cache);
  if (Date.now() - (idx.updated || 0) <= FEED_TTL * 1000 && !idx.partial) return idx;
  const lock = idxLock_();
  if (!lock.tryLock(3000)) return idx;
  try {
    idx = loadIndex_(cache);
    if (Date.now() - (idx.updated || 0) > FEED_TTL * 1000 || idx.partial) {
      refreshIndex_(idx, !idx.lastFull || idx.partial, Date.now() + 25000);
      saveIndex_(cache, idx);
    }
  } finally { lock.releaseLock(); }
  return idx;
}
// 移到垃圾桶的檔案：先記在快取（6 小時），索引更新與輸出時排除，下次完整比對後就不需要了
function trashedIds_() { const t = CacheService.getScriptCache().get('trashed'); return t ? t.split(',') : []; }
function noteTrashed_(ids) { if (!ids.length) return; const all = trashedIds_().concat(ids).slice(-500); CacheService.getScriptCache().put('trashed', all.join(','), 21600); }
function feedFromIndex_(idx) {
  const feed = { generated: new Date(idx.updated || Date.now()).toISOString(), records: [], meetings: [], commands: [] };
  const gone = {}; for (const id of trashedIds_()) gone[id] = 1;
  for (const id in idx.files) {
    const e = idx.files[id];
    if (feed[e.k] && !gone[id]) feed[e.k].push({ id: id, title: e.t, modified: new Date(e.m).toISOString(), data: e.d });
  }
  return feed;
}

// ---------------------------------------------------------------- 排程（setup() 安裝）
// 第一次（或換新版 Code.gs 後）在編輯器執行 setup：授權、安裝觸發器、建立索引。檔案很多時建索引要跑兩三輪，觸發器會接著做。
function setup() {
  authorize();
  for (const t of ScriptApp.getProjectTriggers()) if (['maintain', 'archiveOld'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('maintain').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('archiveOld').timeBased().atHour(3).everyDays(1).inTimezone(TZ).create();
  maintain();
  const idx = loadIndex_(CacheService.getScriptCache());
  Logger.log('觸發器已安裝；索引目前 ' + Object.keys(idx.files).length + ' 個檔案' + (idx.partial ? '（還沒建完，10 分鐘內觸發器會接著做）' : '，已建好'));
}
// 每 10 分鐘：補新檔；每小時（或上次沒做完時）完整比對一次。
function maintain() {
  const cache = CacheService.getScriptCache(), lock = idxLock_();
  if (!lock.tryLock(30000)) return;
  try {
    const idx = loadIndex_(cache);
    const full = !idx.lastFull || idx.partial || Date.now() - idx.lastFull > 3600000;
    refreshIndex_(idx, full, Date.now() + 270000);
    saveIndex_(cache, idx);
    clearFeed_();
  } finally { lock.releaseLock(); }
}
// 每天凌晨：同一組（同一場會議、同一條指令、同一個專案或請求；工作紀錄一筆一組）最後更新超過 ARCHIVE_DAYS 天，
// 整組搬到「雲端紀錄/封存/年-月/<資料夾>」。只搬不刪，搬不動的（例如不是你擁有的檔案）留在原處。
function groupKey_(title) { const m = /^(會議請求|會議|指令|專案請求|專案)_([A-Za-z0-9]+)/.exec(title); return m ? m[1] + '_' + m[2] : null; }
function archiveOld() {
  const cutoff = Date.now() - ARCHIVE_DAYS * 86400000, deadline = Date.now() + 270000;
  const arch = getOrCreateFolder_(DriveApp.getFolderById(FOLDERS.records), ARCHIVE_FOLDER);
  let moved = 0, failed = 0;
  scan:
  for (const name in FOLDERS) {
    const groups = {}, it = DriveApp.getFolderById(FOLDERS[name]).getFiles();
    while (it.hasNext()) {
      const f = it.next(), g = groupKey_(f.getName()) || f.getId();
      (groups[g] = groups[g] || []).push({ f: f, m: f.getLastUpdated().getTime() });
    }
    for (const g in groups) {
      if (Date.now() > deadline) break scan;
      const fs = groups[g], newest = Math.max.apply(null, fs.map(x => x.m));
      if (newest >= cutoff) continue;
      const dest = getOrCreateFolder_(getOrCreateFolder_(arch, Utilities.formatDate(new Date(newest), TZ, 'yyyy-MM')), DIR_ZH[name]);
      for (const x of fs) { try { x.f.moveTo(dest); moved++; } catch (e) { failed++; } }
    }
  }
  Logger.log('封存：搬了 ' + moved + ' 個檔案' + (failed ? '，' + failed + ' 個搬不動（留在原處）' : ''));
}

// CacheService 單一值上限 100 KB，整份回應拆段存放。
function putChunked_(cache, key, text, ttl) {
  const size = 90000, parts = {}, n = Math.ceil(text.length / size);
  for (let i = 0; i < n; i++) parts[key + ':' + i] = text.slice(i * size, (i + 1) * size);
  parts[key + ':n'] = String(n);
  cache.putAll(parts, ttl);
}
function getChunked_(cache, key) {
  const n = Number(cache.get(key + ':n') || 0); if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  const got = cache.getAll(keys); let text = '';
  for (const k of keys) { if (got[k] == null) return null; text += got[k]; }
  return text;
}

// ---------------------------------------------------------------- 授權檢查
// 看板讀得到資料、寫入卻出現「你沒有呼叫 DriveApp.Folder.createFile 的權限」時：
// 在編輯器上方的函式選單選 authorize → 按「執行」→ 授權畫面勾選「全部」權限 → 允許，
// 再到「部署 → 管理部署作業 → 編輯 → 版本選『新版本』→ 部署」。執行紀錄出現「寫入權限正常」就好了。
function authorize() {
  const names = Object.keys(FOLDERS).map(k => DriveApp.getFolderById(FOLDERS[k]).getName());
  const probe = DriveApp.createFile('agent-office-授權測試.txt', 'ok', 'text/plain');   // 建在「我的雲端硬碟」根目錄
  probe.setTrashed(true);                                                             // 立刻移到垃圾桶
  Logger.log('讀取正常：' + names.join('、') + '；寫入權限正常');
}

// ---------------------------------------------------------------- 寫入（管理模式）
const TZ = 'Asia/Taipei';
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad_request' }); }
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('ADMIN_KEY');
  if (req && req.action === 'read') {   // 完整內容：讀取密碼或管理密碼都可以
    const rk = props.getProperty('READ_KEY');
    if (!req.key || (req.key !== rk && req.key !== key)) { Utilities.sleep(1000); return out_({ ok: false, error: 'wrong_key' }); }
    return ContentService.createTextOutput(feedText_(false)).setMimeType(ContentService.MimeType.JSON);
  }
  if (!key) return out_({ ok: false, error: 'admin_disabled' });
  if (!req || req.key !== key) { Utilities.sleep(1000); return out_({ ok: false, error: 'wrong_key' }); }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return out_({ ok: false, error: 'busy', message: '系統忙碌中，請稍後再試一次' });
  try {
    const fn = ACTIONS[req.action];
    if (!fn) return out_({ ok: false, error: 'bad_request', message: 'unknown action' });
    const res = fn(req);
    // 寫入後補進索引（新檔、改 TEAM 的新檔）。觸發器正在建索引時就跳過：下一次讀取或觸發器會補上，寫入本身不受影響。
    noteTrashed_([].concat(res.trashed || []));
    try {
      const il = idxLock_();
      if (il.tryLock(2000)) {
        try { const cache = CacheService.getScriptCache(), idx = loadIndex_(cache);
          if (idx.updated && !idx.partial) { refreshIndex_(idx, false, Date.now() + 15000); saveIndex_(cache, idx); } } finally { il.releaseLock(); }
      }
    } catch (e) { /* 索引更新失敗不影響寫入 */ }
    clearFeed_();
    return out_(Object.assign({ ok: true }, res));
  } catch (err) {
    return out_({ ok: false, error: err.code || 'error', message: String(err.message || err) });
  } finally { lock.releaseLock(); }
}

const ACTIONS = {
  ping: () => ({}),

  createMeeting: req => {
    const t = now14_(), id = 'M' + t.slice(0, 12) + rand4_();
    const hours = Math.min(168, Math.max(1, Number(req.hours) || 24));
    const attendees = arr_(req.attendees, 30).map(party_).filter(Boolean);
    if (!str_(req.title, 60) || !attendees.length) throw bad_('需要主題與至少一位與會者');
    const obj = {
      type: 'agenda', meeting_id: id, title: str_(req.title, 60), goal: str_(req.goal, 500),
      agenda: arr_(req.agenda, 12).map(x => str_(x, 120)).filter(Boolean),
      host: party_(req.host) || attendees[0], attendees: attendees, project_id: pid_(req.project_id), review: req.review !== false,
      created_by: '劉老師（看板）', created: t, deadline: fmt14_(new Date(Date.now() + hours * 3600000))
    };
    return { file: create_(FOLDERS.meetings, '會議_' + id + '_agenda.json', obj) };
  },

  postMessage: req => {
    const mid = str_(req.meeting_id, 40);
    if (!/^M\w+$/.test(mid) || !str_(req.content, 1000)) throw bad_('需要會議與發言內容');
    const t = now14_(), msgId = t + '_' + rand4_();
    const kind = ['opinion', 'question', 'instruction', 'answer', 'info'].indexOf(req.kind) >= 0 ? req.kind : 'opinion';
    const as = party_(req.as);   // 代貼：老師把其他 AI（ChatGPT、Gemini…）的發言貼回會議，以那個 AI 的身分記下
    const obj = {
      type: 'message', meeting_id: mid, msg_id: msgId, from: as || { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, via: as ? VIA_ : undefined,
      reply_to: str_(req.reply_to, 40) || null, mentions: arr_(req.mentions, 30).map(party_).filter(Boolean), kind: kind, content: str_(req.content, 1000)
    };
    return { file: create_(FOLDERS.meetings, '會議_' + mid + '_msg_' + msgId + '.json', obj) };
  },

  createCommand: req => {
    const to = party_(req.to);
    if (!to || !str_(req.instruction, 2000)) throw bad_('需要對象與指令內容');
    const t = now14_(), id = 'C' + t + rand4_();
    const obj = {
      type: 'command', command_id: id, to: to, from: '劉老師（看板）', created: t,
      title: str_(req.title, 40) || str_(req.instruction, 20), instruction: str_(req.instruction, 2000),
      priority: req.priority === 'high' ? 'high' : 'normal', source_meeting: null, project_id: pid_(req.project_id),
      needs_approval: req.needs_approval === true, approval_reason: str_(req.approval_reason, 200)
    };
    return { file: create_(FOLDERS.commands, '指令_' + id + '.json', obj) };
  },

  // 老師核准／駁回一條需要核准的指令（對外寄信、公開發布、花錢、以老師名義對外承諾）
  approveCommand: req => {
    const cid = str_(req.command_id, 40);
    if (!/^C\d{14}[0-9a-z]{4}$/i.test(cid)) throw bad_('指令編號格式不對');
    const decision = req.decision === 'rejected' ? 'rejected' : req.decision === 'approved' ? 'approved' : '';
    if (!decision) throw bad_('decision 需為 approved 或 rejected');
    const t = now14_();
    const obj = { type: 'approval', command_id: cid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, decision: decision, note: str_(req.note, 300) };
    return { file: create_(FOLDERS.commands, '指令_' + cid + '_approval_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 代貼工作紀錄（2026-12-03）：沒辦法自己寫 Drive 的 AI（ChatGPT、Gemini、Grok、Muse），由老師把它的「雲端紀錄」回覆貼到看板
  createRecord: req => {
    const as = party_(req.as);
    if (!as || !as.team || !str_(req.topic, 60)) throw bad_('需要代理人（帳號與 TEAM）與主題');
    const t = now14_(), ids = req.refs && typeof req.refs === 'object' ? req.refs : {};
    const ref = (v, re) => { v = str_(v, 40); return re.test(v) ? v : null; };
    const obj = {
      topic: str_(req.topic, 60), content: str_(req.content, 300), stage: STAGES_.indexOf(req.stage) >= 0 ? req.stage : 'in_progress',
      progress: str_(req.progress, 600), next: str_(req.next, 300), verified: 'self',
      refs: { command_id: ref(ids.command_id, /^C\d{14}\w{4}$/), meeting_id: ref(ids.meeting_id, /^M\d{12}\w{4}$/), project_id: ref(ids.project_id, /^P\d{14}\w{4}$/) },
      links: arr_(req.links, 8).map(x => str_(x, 500)).filter(x => /^https?:\/\//.test(x)),
      last_time: t, account: as.account, team: as.team, via: VIA_
    };
    return { file: create_(FOLDERS.records, '雲端紀錄_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 代貼指令回報：老師把其他 AI 的「指令回報」貼到看板
  createAck: req => {
    const as = party_(req.as), cid = str_(req.command_id, 40);
    if (!as || !as.team) throw bad_('需要代理人（帳號與 TEAM）');
    if (!/^C\d{14}[0-9a-z]{4}$/i.test(cid)) throw bad_('指令編號格式不對');
    if (!DriveApp.getFolderById(FOLDERS.commands).getFilesByName('指令_' + cid + '.json').hasNext()) throw bad_('找不到這條指令');
    const status = ['received', 'in_progress', 'awaiting_approval', 'done', 'declined', 'blocked'].indexOf(req.status) >= 0 ? req.status : '';
    if (!status) throw bad_('狀態不對');
    const t = now14_();
    const obj = { type: 'ack', command_id: cid, by: as, time: t, status: status, stage: STAGES_.indexOf(req.stage) >= 0 ? req.stage : undefined, verified: 'self',
      note: str_(req.note, 600), links: arr_(req.links, 8).map(x => str_(x, 500)).filter(x => /^https?:\/\//.test(x)), via: VIA_ };
    return { file: create_(FOLDERS.commands, '指令_' + cid + '_ack_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 老師取消一條指令（收件人已離開、派錯人、不需要了）：新增 cancel 檔，代理人看到就不做；已取消的不能再取消
  cancelCommand: req => {
    const cid = str_(req.command_id, 40);
    if (!/^C\d{14}[0-9a-z]{4}$/i.test(cid)) throw bad_('指令編號格式不對');
    const folder = DriveApp.getFolderById(FOLDERS.commands);
    if (!folder.getFilesByName('指令_' + cid + '.json').hasNext()) throw bad_('找不到這條指令');
    if (folder.searchFiles('title contains "指令_' + cid + '_cancel"').hasNext()) throw bad_('這條指令已經取消過了');
    const t = now14_();
    const obj = { type: 'cancel', command_id: cid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, note: str_(req.note, 300) };
    return { file: create_(FOLDERS.commands, '指令_' + cid + '_cancel_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 老師核准／駁回代理人提出的會議請求（會議室/會議請求_<request_id>.json）。
  // 核准時用請求內容建立正式議程（老師可改主題、時限、主持人、與會者），並記下 decision 檔。
  decideMeetingRequest: req => {
    const rid = str_(req.request_id, 40);
    if (!/^R\d{14}[0-9a-z]{4}$/i.test(rid)) throw bad_('請求編號格式不對');
    const decision = req.decision === 'rejected' ? 'rejected' : req.decision === 'approved' ? 'approved' : '';
    if (!decision) throw bad_('decision 需為 approved 或 rejected');
    const folder = DriveApp.getFolderById(FOLDERS.meetings);
    if (folder.searchFiles('title contains "會議請求_' + rid + '_decision"').hasNext()) throw bad_('這個請求已經處理過了');
    const it = folder.getFilesByName('會議請求_' + rid + '.json');
    if (!it.hasNext()) throw bad_('找不到這個會議請求');
    const r = JSON.parse(it.next().getBlob().getDataAsString('UTF-8').replace(/^﻿/, ''));
    const t = now14_(), out = {};
    let mid = null;
    if (decision === 'approved') {
      const attendees = (arr_(req.attendees, 30).length ? arr_(req.attendees, 30) : arr_(r.attendees, 30)).map(party_).filter(Boolean);
      const from = party_(r.from);
      if (from && !attendees.some(p => p.account === from.account && (p.team || '') === (from.team || ''))) attendees.unshift(from);
      const title = str_(req.title, 60) || str_(r.title, 60);
      if (!title || !attendees.length) throw bad_('請求缺主題或與會者');
      const hours = Math.min(168, Math.max(1, Number(req.hours) || Number(r.hours) || 24));
      mid = 'M' + t.slice(0, 12) + rand4_();
      const agenda = {
        type: 'agenda', meeting_id: mid, title: title, goal: str_(r.goal, 500),
        agenda: arr_(r.agenda, 12).map(x => str_(x, 120)).filter(Boolean),
        host: party_(req.host) || party_(r.host) || from || attendees[0], attendees: attendees,
        created_by: '劉老師（看板，核准會議請求）', source_request: rid, requested_by: from, project_id: pid_(r.project_id), review: req.review !== false,
        created: t, deadline: fmt14_(new Date(Date.now() + hours * 3600000))
      };
      out.meeting = create_(FOLDERS.meetings, '會議_' + mid + '_agenda.json', agenda);
    }
    const obj = { type: 'request_decision', request_id: rid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t,
      decision: decision, meeting_id: mid, note: str_(req.note, 300) };
    out.file = create_(FOLDERS.meetings, '會議請求_' + rid + '_decision_' + t + '_' + rand4_() + '.json', obj);
    return out;
  },

  // 老師裁示會議結論（議程 review: true 的會議）：approved 照結論的待辦派指令、amended 用老師修正過的待辦派指令、rejected 不派。
  // 指令由這裡建立（主持人不建），再新增一份 會議_<id>_decision_… 記下裁示與建立的指令。
  decideMinutes: req => {
    const mid = str_(req.meeting_id, 40);
    if (!/^M\d{12}[0-9a-z]{4}$/i.test(mid)) throw bad_('會議編號格式不對');
    const decision = ['approved', 'amended', 'rejected'].indexOf(req.decision) >= 0 ? req.decision : '';
    if (!decision) throw bad_('decision 需為 approved、amended 或 rejected');
    const folder = DriveApp.getFolderById(FOLDERS.meetings);
    if (folder.searchFiles('title contains "會議_' + mid + '_decision"').hasNext()) throw bad_('這場會議已經裁示過了');
    const read = name => { const it = folder.getFilesByName(name); return it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '')) : null; };
    const minutes = read('會議_' + mid + '_minutes.json'); if (!minutes) throw bad_('這場會議還沒有結論');
    const agenda = read('會議_' + mid + '_agenda.json') || {};
    if ((minutes.actions || []).some(x => x && x.command_id)) throw bad_('主持人已經派了指令，這場會議不用再裁示');
    const note = str_(req.note, 500);
    if (decision === 'rejected' && !note) throw bad_('不通過時請寫原因，主持人會依原因處理');
    const src = decision === 'amended' ? arr_(req.actions, 20) : decision === 'approved' ? arr_(minutes.actions, 20) : [];
    const t = now14_(), commands = [];
    src.forEach((a, i) => {
      const to = party_(a && a.to), task = str_(a && a.task, 1500); if (!to || !task) return;
      const id = 'C' + t + rand4_();
      const obj = { type: 'command', command_id: id, to: to, from: '會議 ' + mid + '（老師核准）', created: t,
        title: str_(a.title, 40) || task.slice(0, 20), instruction: task + (note ? '\n\n老師補充：' + note : ''),
        priority: a.priority === 'high' ? 'high' : 'normal', source_meeting: mid, project_id: pid_(agenda.project_id),
        needs_approval: a.needs_approval === true, approval_reason: str_(a.approval_reason, 200) };
      commands.push(create_(FOLDERS.commands, '指令_' + id + '.json', obj));
    });
    if (decision !== 'rejected' && !commands.length) throw bad_('沒有可以派出的待辦（請確認每一項都有負責人與內容）');
    const obj = { type: 'minutes_decision', meeting_id: mid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, decision: decision,
      note: note, actions: commands.map(c => ({ to: c.data.to, task: c.data.instruction, command_id: c.data.command_id })) };
    return { file: create_(FOLDERS.meetings, '會議_' + mid + '_decision_' + t + '_' + rand4_() + '.json', obj), commands: commands };
  },

  // 專案（指令資料夾/專案_<project_id>.json）：名稱、目標、負責人、成員、期限
  createProject: req => {
    const members = arr_(req.members, 30).map(party_).filter(Boolean), lead = party_(req.lead) || members[0];
    if (!str_(req.title, 40) || !lead) throw bad_('需要專案名稱與負責人');
    if (!members.some(p => p.account === lead.account && (p.team || '') === (lead.team || ''))) members.unshift(lead);
    return { file: create_(FOLDERS.commands, '專案_' + newPid_() + '.json', projectObj_(req, lead, members, null)) };
  },

  // 專案狀態（active 進行中／paused 暫停／done 完成），新增一份狀態檔，最新一筆為準
  setProjectStatus: req => {
    const pid = pid_(req.project_id); if (!pid) throw bad_('專案編號格式不對');
    const status = ['active', 'paused', 'done'].indexOf(req.status) >= 0 ? req.status : '';
    if (!status) throw bad_('status 需為 active、paused 或 done');
    const t = now14_();
    const obj = { type: 'project_status', project_id: pid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, status: status, note: str_(req.note, 300) };
    return { file: create_(FOLDERS.commands, '專案_' + pid + '_status_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 老師核准／駁回代理人的專案請求（指令資料夾/專案請求_<request_id>.json），核准時建立專案
  decideProjectRequest: req => {
    const rid = str_(req.request_id, 40);
    if (!/^Q\d{14}[0-9a-z]{4}$/i.test(rid)) throw bad_('請求編號格式不對');
    const decision = req.decision === 'rejected' ? 'rejected' : req.decision === 'approved' ? 'approved' : '';
    if (!decision) throw bad_('decision 需為 approved 或 rejected');
    const folder = DriveApp.getFolderById(FOLDERS.commands);
    if (folder.searchFiles('title contains "專案請求_' + rid + '_decision"').hasNext()) throw bad_('這個請求已經處理過了');
    const it = folder.getFilesByName('專案請求_' + rid + '.json');
    if (!it.hasNext()) throw bad_('找不到這個專案請求');
    const r = JSON.parse(it.next().getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    const t = now14_(), out = {};
    let pid = null;
    if (decision === 'approved') {
      const from = party_(r.from), members = arr_(r.members, 30).map(party_).filter(Boolean), lead = party_(r.lead) || from || members[0];
      if (!str_(r.title, 40) || !lead) throw bad_('請求缺專案名稱或負責人');
      if (!members.some(p => p.account === lead.account && (p.team || '') === (lead.team || ''))) members.unshift(lead);
      pid = newPid_();
      out.project = create_(FOLDERS.commands, '專案_' + pid + '.json', projectObj_(r, lead, members, rid));
      out.project.data.project_id = pid;
    }
    const obj = { type: 'project_decision', request_id: rid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t,
      decision: decision, project_id: pid, note: str_(req.note, 300) };
    out.file = create_(FOLDERS.commands, '專案請求_' + rid + '_decision_' + t + '_' + rand4_() + '.json', obj);
    return out;
  },

  // 移到垃圾桶（30 天內可在 Drive 還原）；只接受三個資料夾裡的檔案。
  // Drive 只讓擁有者把檔案移到垃圾桶：別的 Google 帳號直接寫進來的檔案（例如用自己帳號連雲端硬碟的其他 AI）刪不掉，跳過並列在 skipped，其他照刪（2026-12-06）。
  trash: req => {
    const trashed = [], skipped = [];
    for (const id of arr_(req.ids, 200)) {
      const f = ownFile_(id); if (!f) continue;
      try { f.setTrashed(true); trashed.push(f.getId()); } catch (e) { skipped.push(skipInfo_(f)); }
    }
    return { trashed: trashed, skipped: skipped };
  },

  // 改 TEAM：先把原檔移到垃圾桶，成功了才用新 TEAM 另存一份（同檔名）；刪不掉的（別的帳號建立的）跳過，不然會多出一份重複的紀錄
  retag: req => {
    const team = str_(req.team, 40); if (!team) throw bad_('需要新的 TEAM 名稱');
    const created = [], trashed = [], skipped = [];
    for (const id of arr_(req.ids, 200)) {
      const f = ownFile_(id, FOLDERS.records); if (!f) continue;
      const obj = JSON.parse(f.getBlob().getDataAsString('UTF-8').replace(/^﻿/, ''));
      const k = ['team', 'TEAM', 'Team', '所屬'].filter(x => x in obj)[0] || 'team';
      obj[k] = team;
      try { f.setTrashed(true); } catch (e) { skipped.push(skipInfo_(f)); continue; }
      try { created.push(create_(FOLDERS.records, f.getName(), obj)); } catch (e) { f.setTrashed(false); throw e; }   // 另存失敗就把原檔救回來
      trashed.push(f.getId());
    }
    return { created: created, trashed: trashed, skipped: skipped };
  }
};

function create_(folderId, name, obj) {
  const f = DriveApp.getFolderById(folderId).createFile(name, JSON.stringify(obj), 'application/json');
  return { id: f.getId(), title: f.getName(), modified: f.getLastUpdated().toISOString(), data: obj };
}
function skipInfo_(f) {
  let owner = ''; try { const o = f.getOwner(); owner = o ? o.getEmail() : ''; } catch (e) { /* 看不到擁有者就留空 */ }
  return { id: f.getId(), title: f.getName(), owner: owner };
}
function ownFile_(id, onlyFolder) {
  if (!/^[\w-]{10,}$/.test(String(id || ''))) return null;
  let f; try { f = DriveApp.getFileById(id); } catch (e) { return null; }
  const allowed = onlyFolder ? [onlyFolder] : Object.keys(FOLDERS).map(k => FOLDERS[k]);
  const ps = f.getParents();
  while (ps.hasNext()) if (allowed.indexOf(ps.next().getId()) >= 0) return f;
  const e = new Error('not_allowed'); e.code = 'not_allowed'; throw e;
}
const STAGES_ = ['in_progress', 'plan', 'draft', 'delivered', 'blocked'];   // 代貼的紀錄是 AI 自報，最多到 delivered
const VIA_ = '看板代貼（劉老師）';
function party_(p) {
  if (!p || typeof p !== 'object') return null;
  const account = str_(p.account, 120).toLowerCase(); if (!account) return null;
  return { account: account, team: str_(p.team, 40) || null };
}
let lastPid_ = '';
function newPid_() { lastPid_ = 'P' + now14_() + rand4_(); return lastPid_; }
function projectObj_(src, lead, members, rid) {
  const days = Math.min(365, Math.max(0, Number(src.days) || 0));
  return { type: 'project', project_id: lastPid_, title: str_(src.title, 40), goal: str_(src.goal, 500), lead: lead, members: members,
    created_by: rid ? '劉老師（看板，核准專案請求）' : '劉老師（看板）', source_request: rid || null, requested_by: rid ? party_(src.from) : null,
    created: now14_(), deadline: days ? fmt14_(new Date(Date.now() + days * 86400000)) : '' };
}
const pid_ = v => (/^P\d{14}[0-9a-z]{4}$/i.test(String(v || '')) ? String(v) : null);
const str_ = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr_ = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const bad_ = msg => { const e = new Error(msg); e.code = 'bad_request'; return e; };
const now14_ = () => fmt14_(new Date());
const fmt14_ = d => Utilities.formatDate(d, TZ, 'yyyyMMddHHmmss');
const rand4_ = () => Math.random().toString(36).slice(2, 6);
function clearFeed_() { CacheService.getScriptCache().removeAll(['feed:n', 'feedp:n']); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
