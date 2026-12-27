/**
 * 雲端紀錄看板的資料來源（Google Apps Script 網頁應用程式）。
 *
 * GET  ：以部署者本人的身分讀取四個 Drive 資料夾（雲端紀錄、會議室、指令、手冊）中的 JSON 檔（手冊以外只取最近 FEED_DAYS 天），合併成一份 JSON 給看板。
 *        讀過的內容存在索引檔，之後只讀新增或改過的檔案；觸發器定時補新檔、更新「今日簡報」、每天封存舊檔（第一次部署後在編輯器執行 setup）。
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
  commands: '1kkskSf6TDcHaAxDwv9M_ZDxgsBmYGMGm', // 雲端紀錄/指令
  handbook: '16G75z9krEA9TwVYiOzzC9qpNQXC13dvZ'  // 雲端紀錄/手冊（人資：手冊、回條、修訂提議、公告、自我介紹、名冊；空白時 setup() 自動建立）
};
// 今日簡報（雲端紀錄/手冊/今日簡報.md）：代理人每次開工先讀。maintain 每 10 分鐘檢查，內容有變才覆寫。空白時自動建立。
const BRIEF_FILE = '1NYsKCA902TBi90lt31-1ot6_-mhttnKS';
const FEED_DAYS = 30;      // 看板只顯示最近 N 天內更新過的檔案（手冊資料夾例外：生效的手冊可能很久以前寫的，全部保留）
const ARCHIVE_DAYS = 45;   // 超過 N 天沒有更新、整組都結束的檔案，每天凌晨搬到「雲端紀錄/封存/年-月/」（不刪除；手冊資料夾不封存）
const FEED_TTL = 60;       // 整份回應快取秒數；索引超過這個秒數沒更新，下一次讀取會先補新檔
const SYS_FOLDER = '_看板系統', INDEX_NAME = '看板索引.json', ARCHIVE_FOLDER = '封存', HANDBOOK_FOLDER = '手冊', ATT_FOLDER = '會議附件', BRIEF_NAME = '今日簡報.md';
const DIR_ZH = { records: '雲端紀錄', meetings: '會議室', commands: '指令', handbook: '手冊' };
// 人資（2026-12-13）：四份必讀手冊。boss、rules 的新版要老師在看板核准才生效；research、teaching 由人資整併後直接生效（老師可以退回）。
// 這裡沒列到的手冊（人資之後新增的）預設要核准、不算必讀。
const HANDBOOK_DOCS = [
  { doc: 'boss', title: '老闆是誰（總覽）', approval: true, required: true },
  { doc: 'research', title: '研究與實績', approval: false, required: true },
  { doc: 'teaching', title: '教學', approval: false, required: true },
  { doc: 'rules', title: '工作偏好與協作規則', approval: true, required: true }
];
const TEACHER_ = { account: 'teacher', team: 'HUMAN', name: '劉老師' };
const DUP_DAYS = 7, DUP_MIN = 0.5;   // 可能重複：最近 7 天、主題相似度（字的兩兩組合 Jaccard）≥ 0.5、不同代理人
// 資料夾 ID：FOLDERS 沒填的（別人自架時的手冊資料夾）在雲端紀錄底下找同名資料夾，沒有就建立，ID 記在指令碼屬性
function folderId_(name) {
  if (FOLDERS[name]) return FOLDERS[name];
  if (name !== 'handbook') throw new Error('沒有設定資料夾：' + name);
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('HANDBOOK_ID');
  if (id) return id;
  const f = getOrCreateFolder_(DriveApp.getFolderById(FOLDERS.records), HANDBOOK_FOLDER);
  props.setProperty('HANDBOOK_ID', f.getId());
  return f.getId();
}
// 會議附件（2026-12-27）：老師發起會議時上傳的圖片、PDF、文件放在 雲端紀錄/會議附件（沿用雲端紀錄的共用權限，代理人才讀得到）。不進索引、不封存。
function attFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('ATT_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* 被刪掉就重建 */ } }
  const f = getOrCreateFolder_(DriveApp.getFolderById(FOLDERS.records), ATT_FOLDER);
  props.setProperty('ATT_FOLDER_ID', f.getId());
  return f;
}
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
  return { generated: feed.generated, public: true, meet_v: feed.meet_v, records: pick(feed.records, rec, true), meetings: pick(feed.meetings, meet), commands: pick(feed.commands, cmd) };
}

// ---------------------------------------------------------------- 索引
// 索引格式：{ v, updated（毫秒）, lastFull, partial, files: { 檔案ID: { k: 資料夾, t: 檔名, m: 更新時間（毫秒）, d: 內容 } } }
// v 改了（例如 2026-12-13 多了手冊資料夾）就做一次完整比對，把新資料夾裡原本就有的檔案補進來
const IDX_V = 2;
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
  const upgrade = idx => { if (idx.v !== IDX_V) { idx.v = IDX_V; idx.lastFull = 0; } return idx; };
  const c = getChunked_(cache, 'idx');
  if (c) { try { return upgrade(JSON.parse(c)); } catch (e) { /* 壞掉就從 Drive 讀 */ } }
  const f = indexFile_();
  if (f) { try { const idx = JSON.parse(f.getBlob().getDataAsString('UTF-8')); if (idx && idx.files) return upgrade(idx); } catch (e) { /* 重建 */ } }
  return { v: IDX_V, updated: 0, lastFull: 0, partial: false, files: {} };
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
const SCAN_ORDER = ['meetings', 'commands', 'handbook', 'records'];   // 會議、指令、手冊先建（檔案少、看板最需要），工作紀錄最後
function refreshIndex_(idx, full, deadline) {
  const now = Date.now(), since = now - FEED_DAYS * 86400000, seen = {};
  const q = full || !idx.updated ? null : 'modifiedDate > "' + new Date(idx.updated - 120000).toISOString() + '"';   // 重疊 2 分鐘，避免漏檔
  let partial = false;
  scan:
  for (const name of SCAN_ORDER) {
    const folder = DriveApp.getFolderById(folderId_(name)), keepAll = name === 'handbook';   // 手冊資料夾不受 FEED_DAYS 限制
    const it = q ? folder.searchFiles(q + ' and trashed = false') : folder.getFiles();
    while (it.hasNext()) {
      if (Date.now() > deadline) { partial = true; break scan; }
      const f = it.next(), id = f.getId(), title = f.getName();
      if (!/\.json$/i.test(title) && f.getMimeType() !== 'application/json') continue;
      if (f.isTrashed()) continue;
      seen[id] = 1;
      const m = f.getLastUpdated().getTime(), cur = idx.files[id];
      if (m < since && !keepAll) { delete idx.files[id]; continue; }
      if (cur && cur.m === m && cur.k === name) continue;
      let d = null;
      try { d = JSON.parse(f.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '')); } catch (e) { d = null; }
      idx.files[id] = { k: name, t: title, m: m, d: d };
    }
  }
  if (full && !partial) { for (const id in idx.files) if (!seen[id]) delete idx.files[id]; idx.lastFull = now; }
  for (const id in idx.files) if (idx.files[id].m < since && idx.files[id].k !== 'handbook') delete idx.files[id];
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
  const feed = { generated: new Date(idx.updated || Date.now()).toISOString(), records: [], meetings: [], commands: [], handbook: [] };
  const gone = {}; for (const id of trashedIds_()) gone[id] = 1;
  for (const id in idx.files) {
    const e = idx.files[id];
    if (feed[e.k] && !gone[id]) feed[e.k].push({ id: id, title: e.t, modified: new Date(e.m).toISOString(), data: e.d });
  }
  // 人資：舊版手冊只留目錄資料（內容很長，看板只需要生效版、待核准版與最近幾版的內文）；可能重複的工作也在這裡算好
  const now = Date.now(), hb = handbookState_(feed, now);
  feed.handbook = feed.handbook.map(f => !f.data || f.data.type !== 'handbook' || hb.keep[f.id] ? f
    : { id: f.id, title: f.title, modified: f.modified, data: Object.assign({}, f.data, { body: '', trimmed: true }) });
  feed.handbook_docs = HANDBOOK_DOCS;
  feed.meet_v = 2;   // 看板用這個判斷 Apps Script 支不支援新的會議功能（類型、背景資料、附件、直接結案）
  feed.dups = dupsOf_(feed, hb, now);
  feed.roster_hash = hb.roster ? String(hb.roster.hash || '') : '';
  const bid = BRIEF_FILE || PropertiesService.getScriptProperties().getProperty('BRIEF_ID');
  feed.brief = bid ? 'https://drive.google.com/file/d/' + bid + '/view' : '';
  return feed;
}

// ---------------------------------------------------------------- 人資：手冊、回條、修訂提議、公告、自我介紹、名冊（2026-12-13）
// 下面幾個函式只用 feed 的資料計算，不碰 Drive（看板的 app.js 用同樣的規則顯示）。
const ts14_ = s => { const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(s || '').trim()); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 8, +m[5], +m[6]) : NaN; };
const teamKey_ = t => String(t || '').replace(/^(?:(?:team|personal)\s+|個人\s*)/i, '').trim().toLowerCase() || '—';
const pkey_ = p => p && typeof p === 'object' ? String(p.account || '').trim().toLowerCase() + '|' + teamKey_(p.team) : '';
const isTeacher_ = p => !!p && (p.team === 'HUMAN' || p.account === 'teacher');
const docInfo_ = doc => HANDBOOK_DOCS.filter(d => d.doc === doc)[0] || { doc: doc, title: doc, approval: true, required: false };
function handbookState_(feed, now) {
  const versions = {}, approvals = {}, receipts = [], proposals = [], announcements = [], intros = {}, decisions = [], keep = {};
  let roster = null;
  for (const f of feed.handbook || []) {
    const o = f.data; if (!o || typeof o !== 'object') continue;
    const t = ts14_(o.time) || Date.parse(f.modified) || 0;
    if (o.type === 'handbook' && o.doc && Number(o.version) > 0) (versions[o.doc] = versions[o.doc] || []).push({ id: f.id, title: f.title, doc: o.doc, version: Number(o.version), t: t, by: o.by || null, o: o });
    else if (o.type === 'handbook_approval' && o.doc) { const k = o.doc + '|' + Number(o.version); if (!approvals[k] || approvals[k].t <= t) approvals[k] = { decision: o.decision, note: o.note || '', t: t }; }
    else if (o.type === 'handbook_receipt' && o.doc) receipts.push({ doc: o.doc, version: Number(o.version) || 0, key: pkey_(o.by), by: o.by, t: t, note: o.note || '' });
    else if (o.type === 'handbook_proposal' && o.doc) proposals.push({ id: String(o.proposal_id || f.id), fileId: f.id, doc: o.doc, from: o.from || null, key: pkey_(o.from), t: t, o: o });
    else if (o.type === 'announcement' && o.text) { const until = t + Math.max(1, Number(o.days) || 7) * 86400000; if (until > now) announcements.push({ id: f.id, text: o.text, t: t, until: until }); }
    else if (o.type === 'intro' && o.by) { const k = pkey_(o.by); if (!intros[k] || intros[k].t <= t) intros[k] = { t: t, o: o }; }
    else if (o.type === 'dup_decision') decisions.push({ t: t, o: o });
    else if (o.type === 'roster' && Array.isArray(o.agents) && (!roster || roster.t <= t)) roster = Object.assign({ t: t }, o);
  }
  const docKeys = HANDBOOK_DOCS.map(d => d.doc).concat(Object.keys(versions).filter(k => !HANDBOOK_DOCS.some(d => d.doc === k)));
  const docs = docKeys.map(doc => {
    const info = docInfo_(doc), list = (versions[doc] || []).sort((a, b) => a.version - b.version || a.t - b.t);
    for (const v of list) {
      const ap = approvals[doc + '|' + v.version] || null;
      v.decision = ap ? ap.decision : null; v.note = ap ? ap.note : ''; v.decidedAt = ap ? ap.t : 0;
      v.status = isTeacher_(v.by) ? 'teacher' : ap && ap.decision === 'rejected' ? 'rejected' : info.approval ? (ap && ap.decision === 'approved' ? 'approved' : 'pending') : 'auto';
    }
    let eff = null; for (const v of list) if (['teacher', 'approved', 'auto'].indexOf(v.status) >= 0) eff = v;
    for (const v of list) if (v.status === 'pending' && eff && v.version <= eff.version) v.status = 'superseded';
    const pending = list.filter(v => v.status === 'pending');
    list.slice(-2).concat(eff ? [eff] : [], pending).forEach(v => { keep[v.id] = 1; });
    return { doc: doc, title: (eff && eff.o.title) || info.title, approval: info.approval, required: info.required, versions: list, effective: eff, pending: pending,
      rejected: list.filter(v => v.status === 'rejected') };
  });
  // 修訂提議的狀態：被哪一版併入或不採用（被退回的版本不算，提議回到待整併）
  const handled = {};
  for (const d of docs) for (const v of d.versions) {
    if (v.status === 'rejected' || v.status === 'superseded') continue;
    for (const id of v.o.merged || []) handled[id] = { state: 'merged', version: v.version, pending: v.status === 'pending' };
    for (const x of v.o.declined || []) if (x && x.id) handled[x.id] = { state: 'declined', version: v.version, reason: x.reason || '' };
  }
  for (const p of proposals) { const h = handled[p.id]; p.state = h ? h.state : 'pending'; p.version = h ? h.version : 0; p.reason = h ? h.reason || '' : ''; p.inPending = !!(h && h.pending); }
  announcements.sort((a, b) => b.t - a.t);
  return { docs: docs, receipts: receipts, proposals: proposals, announcements: announcements, intros: intros, decisions: decisions, roster: roster, keep: keep };
}
// 主題相似度：去掉標點空白後，字的兩兩組合（bigram）的 Jaccard
const normTopic_ = s => String(s || '').toLowerCase().replace(/【[^】]*】/g, '').replace(/[^0-9a-z぀-ヿ㐀-鿿가-힯豈-﫿]/g, '');
const grams_ = s => { const g = {}; for (let i = 0; i < s.length - 1; i++) g[s.slice(i, i + 2)] = 1; return g; };
function jac_(a, b) { let n = 0, u = 0; for (const k in a) { u++; if (b[k]) n++; } for (const k in b) if (!a[k]) u++; return u ? n / u : 0; }
const simTopic_ = (x, y) => { const a = normTopic_(x), b = normTopic_(y); return a.length < 2 || b.length < 2 ? 0 : a === b ? 1 : jac_(grams_(a), grams_(b)); };
// 每小時「雲端會議」排程寫的紀錄（會議發言、處理指令）與指令、會議帶來的工作不算：那是分派好的，不是各自重複開工（和 app.js 的 isMeetWork 一致）
const MEET_WORK_ = /會議發言|會議結論|雲端會議|檢查會議室|檢查指令|主持會議|^(完成|處理|回報|執行)指令/;
const meetWork_ = o => { const r = o.refs && typeof o.refs === 'object' ? o.refs : {};
  return MEET_WORK_.test(String(o.topic || '')) || /^(排程)?(檢查|參加)會議室/.test(String(o.content || '')) || !!(r.meeting_id || r.command_id); };
// 連線測試、新人報到也不是工作（2026-12-13：12/06 五個其他 AI 都寫「排程連線測試」，被兩兩列成 10 對可能重複；和 app.js 的 NOT_WORK 一致）
const NOT_WORK_ = /連線測試|測試連線|新人報到/;
const ownWork_ = o => !meetWork_(o) && !NOT_WORK_.test(String(o.topic || o['主題'] || ''));
function dupsOf_(feed, hb, now) {
  const since = now - DUP_DAYS * 86400000, by = {};
  for (const f of feed.records || []) {
    const o = f.data; if (!o || typeof o !== 'object') continue;
    const acc = String(o.account || o.email || o['帳號'] || '').trim().toLowerCase(), team = o.team || o.TEAM || o.Team || o['所屬'] || '', tk = teamKey_(team);
    if (!acc || tk === '—' || !ownWork_(o)) continue;
    const t = ts14_(o.last_time || o.time) || Date.parse(f.modified) || 0; if (t < since) continue;
    const topic = String(o.topic || o['主題'] || '').trim(), norm = normTopic_(topic); if (norm.length < 4) continue;
    const k = acc + '|' + tk, list = by[k] = by[k] || [], pid = String((o.refs && o.refs.project_id) || o.project_id || '');
    const hit = list.filter(x => x.norm === norm)[0];
    if (hit) { hit.first = Math.min(hit.first, t); hit.last = Math.max(hit.last, t); if (pid) hit.pids[pid] = 1; continue; }
    list.push({ key: k, account: acc, team: String(team).trim(), topic: topic, norm: norm, g: grams_(norm), first: t, last: t, pids: pid ? { [pid]: 1 } : {} });
  }
  // 老師判定過的同一對人、相似主題（不是重複，或已指定負責人）就不再列出
  const decided = (x, y) => hb.decisions.some(d => { const a = d.o.a || {}, b = d.o.b || {};
    const same = (s, r) => pkey_(s) === r.key && simTopic_(s.topic, r.topic) >= DUP_MIN;
    return (same(a, x) && same(b, y)) || (same(a, y) && same(b, x)); });
  const keys = Object.keys(by), best = {};
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    for (const x of by[keys[i]]) for (const y of by[keys[j]]) {
      const s = x.norm === y.norm ? 1 : jac_(x.g, y.g); if (s < DUP_MIN) continue;
      if (Object.keys(x.pids).some(p => y.pids[p])) continue;   // 同一個專案的成員，本來就一起做
      if (decided(x, y)) continue;
      const pair = keys[i] + '~' + keys[j];
      if (!best[pair] || best[pair].score < s) {
        const [a, b] = x.first <= y.first ? [x, y] : [y, x];   // a 是先開始的人
        const side = r => ({ account: r.account, team: r.team, topic: r.topic, first: fmt14_(new Date(r.first)), last: fmt14_(new Date(r.last)) });
        best[pair] = { a: side(a), b: side(b), score: Math.round(s * 100) / 100 };
      }
    }
  }
  return Object.keys(best).map(k => best[k]).sort((p, q) => q.score - p.score || (q.b.last > p.b.last ? 1 : -1)).slice(0, 12);
}

// ---------------------------------------------------------------- 今日簡報（代理人開工先讀的一份 Markdown）
const STAGE_ZH_ = { in_progress: '進行中', plan: '方案', draft: '草稿', delivered: '已交付', accepted: '已驗收', blocked: '卡住' };
const ACK_ZH_ = { new: '還沒收到', received: '已收到', in_progress: '進行中', awaiting_approval: '等老師核准', blocked: '卡住' };
const VST_ZH_ = { teacher: '老師寫的', approved: '老師核准', auto: '人資整併後生效' };
// 手冊開頭的「## 重點」那一節（標題以「重點」開頭，第幾級都可以）：最多 8 條，放進每天的簡報，代理人每次開工都看得到
function keyPoints_(body) {
  const out = []; let on = false;
  for (const ln of String(body || '').split('\n')) {
    const h = /^\s*#{1,6}\s*(.*)$/.exec(ln);
    if (h) { if (on) break; on = /^重點/.test(h[1].trim()); continue; }
    const li = on && /^\s*(?:[-*+]|\d+[.)])\s+(.*\S)/.exec(ln);
    if (li) out.push(li[1].length > 120 ? li[1].slice(0, 119) + '…' : li[1]);
  }
  return out.slice(0, 8);
}
function briefText_(feed, now) {
  const hb = handbookState_(feed, now), R = hb.roster, dismiss = R && R.dismiss_days != null ? Number(R.dismiss_days) : 14;
  const day = t => Utilities.formatDate(new Date(t), TZ, 'MM/dd');
  const ago = t => { const h = (now - t) / 3600000; return !t ? '沒有紀錄' : h < 1 ? '1 小時內' : h < 24 ? Math.floor(h) + ' 小時前' : Math.floor(h / 24) + ' 天前'; };
  // 名冊：看板同步的 config.js（暱稱、負責、其他 AI、不顯示）；還沒同步時用紀錄裡出現過的帳號
  const people = {}, act = {};
  const touch = (p, t) => { const k = pkey_(p); if (k && !isTeacher_(p) && t > (act[k] || 0)) act[k] = t; };
  for (const f of feed.records || []) { const o = f.data; if (o && (o.account || o.email)) touch({ account: o.account || o.email, team: o.team || o.TEAM || o.Team || o['所屬'] }, ts14_(o.last_time || o.time) || Date.parse(f.modified) || 0); }
  for (const f of feed.commands || []) { const o = f.data; if (o && o.type === 'ack') touch(o.by, ts14_(o.time)); }
  for (const f of feed.meetings || []) { const o = f.data; if (o && o.type === 'message') touch(o.from, ts14_(o.time)); }
  if (R) for (const x of R.agents) people[pkey_(x)] = x;
  else for (const k in act) if (k.split('|')[1] !== '—') people[k] = { name: k.split('@')[0], account: k.split('|')[0], team: k.split('|')[1] };
  const nameOf = p => { const x = people[pkey_(p)]; return isTeacher_(p) ? '老師' : x ? x.name : String((p && p.account) || '').split('@')[0] || '—'; };
  const hidden = [], here = [];
  for (const k in people) { const x = people[k]; (x.hide || (!x.keep && dismiss > 0 && now - (act[k] || 0) > dismiss * 86400000) ? hidden : here).push(Object.assign({ key: k }, x)); }
  const L = ['# 今日簡報（雲端辦公室）', '內容更新：' + Utilities.formatDate(new Date(now), TZ, 'yyyy-MM-dd HH:mm') + '（台北時間）', '',
    '這份由看板的 Apps Script 自動產生，每 10 分鐘檢查一次。只能讀，不要修改，也不要在這裡回覆。',
    '開工時照「雲端會議」技能〈開工〉的步驟：看公告 → 照各手冊的「重點」工作 → 讀還沒讀的手冊並留回條 → 開新工作前看工作地圖。找自己時用 account＋team 對照。', ''];
  L.push('## 公告');
  if (!hb.announcements.length) L.push('目前沒有公告。');
  for (const a of hb.announcements) L.push('- ' + day(a.t) + ' 老師：' + String(a.text).replace(/\s*\n\s*/g, ' ') + '（到 ' + day(a.until) + '）');
  L.push('', '## 手冊');
  L.push(R && R.hr ? '人資：' + nameOf(R.hr) + '（' + R.hr.account + '｜' + R.hr.team + '）兼任，負責把修訂提議整併成新版。' : '人資：還沒指定（老師在 config.js 填 hr，再登入看板一次）。');
  hb.docs.forEach((d, i) => {
    const e = d.effective, tag = (d.required ? '必讀' : '選讀') + '・' + (d.approval ? '新版要老師核准' : '人資整併後直接生效');
    if (!e) L.push((i + 1) + '. 《' + d.title + '》（doc：' + d.doc + '）還沒有生效的版本（' + tag + '）');
    else {
      L.push((i + 1) + '. 《' + d.title + '》（doc：' + d.doc + '）目前 v' + e.version + '，' + day(e.t) + ' ' + VST_ZH_[e.status] + '｜檔案 ID：' + e.id + '｜' + tag);
      const kp = keyPoints_(e.o.body); if (kp.length) { L.push('   重點（每次工作都照著做）：'); for (const k of kp) L.push('   - ' + k); }
      const ch = (e.o.changes || []).slice(0, 3).map(String); if (ch.length) L.push('   這一版改了：' + ch.join('；'));
    }
    for (const v of d.pending) L.push('   v' + v.version + ' 已送出，等老師核准：還沒生效' + (e ? '，先照 v' + e.version + ' 做' : '') + '。');
    const last = d.versions[d.versions.length - 1];
    if (last && last.status === 'rejected') L.push('   老師' + (d.approval ? '不核准' : '退回') + ' v' + last.version + '：' + (last.note || '（沒寫原因）') + '（人資下一版要處理）');
  });
  const pend = {}; for (const p of hb.proposals) if (p.state === 'pending') pend[p.doc] = (pend[p.doc] || 0) + 1;
  const pk = Object.keys(pend);
  L.push(pk.length ? '等人資整併的修訂提議：' + pk.map(k => k + ' ' + pend[k] + ' 則').join('、') + '。' : '目前沒有等整併的修訂提議。');
  L.push('', '## 還沒讀的人（讀完一份就在手冊資料夾留一份回條）');
  const effs = hb.docs.filter(d => d.required && d.effective), done = [];
  for (const x of here) {
    const miss = effs.filter(d => !hb.receipts.some(r => r.key === x.key && r.doc === d.doc && r.version === d.effective.version));
    if (miss.length) L.push('- ' + x.name + '｜' + x.account + '｜' + x.team + '：' + miss.map(d => '《' + d.title + '》v' + d.effective.version).join('、'));
    else if (effs.length) done.push(x.name);
  }
  if (!effs.length) L.push('目前還沒有生效的必讀手冊。');
  else if (done.length) L.push('全部讀完：' + done.join('、'));
  const noIntro = here.filter(x => !hb.intros[x.key]).map(x => x.name);
  if (noIntro.length) L.push('還沒寫自我介紹（手冊資料夾「自我介紹_…json」，寫一次就好）：' + noIntro.join('、'));
  L.push('', '## 名冊與分工（直接交辦時 account 與 team 從這裡原樣複製）');
  for (const x of here) {
    const it = hb.intros[x.key], tools = it && it.o.tools ? '｜專長與工具：' + String(it.o.tools).slice(0, 80) : '';
    const dev = /^dev$/i.test(String(x.team)) ? '｜只接受老師的指令，不要派給他' : '';
    L.push('- ' + x.name + '｜' + x.account + '｜' + x.team + '｜負責：' + (x.role || '（未定）') + tools + (x.ext ? '｜其他 AI' : '') + dev + '｜最近消息：' + ago(act[x.key]));
  }
  if (hidden.length) L.push('不在辦公室（設定為不顯示或超過 ' + dismiss + ' 天沒有消息，不要派給他們）：' + hidden.map(x => x.name).join('、'));
  // 工作地圖
  L.push('', '## 工作地圖（開新工作前先看，避免和別人重複）', '### 還沒結束的指令');
  const cm = {};
  for (const f of feed.commands || []) { const o = f.data; if (!o || !o.command_id) continue; const c = cm[o.command_id] = cm[o.command_id] || { acks: [] };
    if (o.type === 'command') c.cmd = o; else if (o.type === 'ack') c.acks.push(o); else if (o.type === 'cancel') c.cancel = true; }
  const open = Object.keys(cm).map(id => cm[id]).filter(c => c.cmd && !c.cancel).map(c => {
    c.acks.sort((a, b) => String(a.time).localeCompare(String(b.time))); const last = c.acks[c.acks.length - 1];
    c.status = last ? last.status : 'new'; c.t = ts14_(c.cmd.created) || 0; return c; })
    .filter(c => ['done', 'declined'].indexOf(c.status) < 0).sort((a, b) => b.t - a.t);
  if (!open.length) L.push('目前沒有。');
  for (const c of open.slice(0, 20)) { const fr = c.cmd.from;
    L.push('- ' + c.cmd.command_id + '「' + (c.cmd.title || '') + '」→ ' + nameOf(c.cmd.to) + '（' + (ACK_ZH_[c.status] || c.status) + '，' + day(c.t) + ' 派出' + (fr && typeof fr === 'object' && !isTeacher_(fr) ? '，由 ' + nameOf(fr) + ' 交辦' : '') + '）'); }
  if (open.length > 20) L.push('（另有 ' + (open.length - 20) + ' 條較舊的）');
  L.push('### 最近 ' + DUP_DAYS + ' 天各人自己開的工作（不含指令、會議、連線測試）');
  const since = now - DUP_DAYS * 86400000, mine = {};
  for (const f of feed.records || []) { const o = f.data; if (!o || !ownWork_(o)) continue;
    const t = ts14_(o.last_time || o.time) || Date.parse(f.modified) || 0, k = pkey_({ account: o.account || o.email, team: o.team || o.TEAM || o.Team || o['所屬'] });
    if (t < since || !people[k] || !String(o.topic || '').trim()) continue;
    const list = mine[k] = mine[k] || [], n = normTopic_(o.topic), hit = list.filter(x => x.n === n)[0];
    if (hit) { if (t > hit.t) { hit.t = t; hit.stage = o.stage; } } else list.push({ n: n, topic: String(o.topic).trim(), t: t, stage: o.stage }); }
  let any = false;
  for (const x of here) { const list = (mine[x.key] || []).sort((a, b) => b.t - a.t).slice(0, 3); if (!list.length) continue; any = true;
    L.push('- ' + x.name + '：' + list.map(r => r.topic + '（' + day(r.t) + (STAGE_ZH_[r.stage] ? '・' + STAGE_ZH_[r.stage] : '') + '）').join('、')); }
  if (!any) L.push('目前沒有。');
  L.push('### 可能重複（等老師判定；判定前雙方先不要擴大範圍）');
  const dups = feed.dups || dupsOf_(feed, hb, now);
  if (!dups.length) L.push('目前沒有。');
  for (const d of dups.slice(0, 8)) L.push('- ' + nameOf(d.a) + '「' + d.a.topic + '」（' + day(ts14_(d.a.first)) + ' 開始）↔ ' + nameOf(d.b) + '「' + d.b.topic + '」（' + day(ts14_(d.b.first)) + ' 開始）');
  L.push('### 老師已指定負責人（其他人不要再開這些主題，已經做的交給負責人）');
  const owners = hb.decisions.filter(d => d.o.decision === 'owner' && d.o.owner && now - d.t < 30 * 86400000).sort((a, b) => b.t - a.t);
  if (!owners.length) L.push('目前沒有。');
  for (const d of owners.slice(0, 10)) { const o = d.o, mineSide = pkey_(o.owner) === pkey_(o.a) ? o.a : o.b, other = mineSide === o.a ? o.b : o.a;
    L.push('- 「' + mineSide.topic + '」由 ' + nameOf(o.owner) + ' 負責（' + day(d.t) + '；' + nameOf(other) + ' 交接' + (o.command_id ? '，指令 ' + o.command_id : '') + '）'); }
  // 給人資：每份手冊下一版的版號、要處理的退回、等整併的修訂提議（附檔案 ID，人資直接讀）
  const hrKey = R && R.hr ? pkey_(R.hr) : '', ymd = t => Utilities.formatDate(new Date(t), TZ, 'yyyyMMdd');
  L.push('', '## 給人資' + (hrKey ? '（' + nameOf(R.hr) + '；其他人不用看）' : ''));
  if (!hrKey) L.push('還沒指定人資。');
  else {
    L.push('照「雲端會議」技能〈人資〉的步驟整併：每份手冊每天最多出一版、寫全文；要老師核准的手冊有一版在等核准時，先不要出新版。');
    for (const d of hb.docs) {
      const max = d.versions.reduce((m, v) => Math.max(m, v.version), 0), last = d.versions[d.versions.length - 1], notes = [];
      const props = hb.proposals.filter(p => p.doc === d.doc && p.state === 'pending').sort((a, b) => a.t - b.t);
      if (d.pending.length) notes.push('v' + d.pending.map(v => v.version).join('、v') + ' 等老師核准中，先不要出新版');
      else if (d.versions.some(v => pkey_(v.by) === hrKey && ymd(v.t) === ymd(now))) notes.push('今天已經出過一版，明天再整併');
      if (last && last.status === 'rejected') notes.push('老師' + (d.approval ? '不核准' : '退回') + ' v' + last.version + '（檔案 ID ' + last.id + '）：「' + (last.note || '沒寫原因') + '」，下一版要處理');
      if (!props.length && !notes.length) { L.push('- 《' + d.title + '》（' + d.doc + '）：沒有要整併的。'); continue; }
      L.push('- 《' + d.title + '》（' + d.doc + '）：下一版 v' + (max + 1) + (notes.length ? '；' + notes.join('；') : '') + (props.length ? '；等整併的修訂提議 ' + props.length + ' 則：' : '。'));
      for (const p of props.slice(0, 10)) L.push('  - ' + p.id + '｜檔案 ID ' + p.fileId + '｜' + (p.o.kind || '') + '｜' + (p.o.source || '') + '｜' + nameOf(p.from));
      if (props.length > 10) L.push('  - （另有 ' + (props.length - 10) + ' 則，下一版再處理）');
    }
    const known = {}; for (const d of hb.docs) known[d.doc] = 1;
    const odd = hb.proposals.filter(p => p.state === 'pending' && !known[p.doc]);
    if (odd.length) L.push('- doc 代號不對的修訂提議（看內容併進對的手冊，或寫進那一版的 declined）：');
    for (const p of odd.slice(0, 10)) L.push('  - ' + p.id + '｜檔案 ID ' + p.fileId + '｜doc：' + p.doc + '｜' + nameOf(p.from));
  }
  return L.join('\n') + '\n';
}
// 簡報檔：BRIEF_FILE（沒填就在手冊資料夾找「今日簡報.md」，沒有就建立）
function briefFile_() {
  const props = PropertiesService.getScriptProperties(), id = BRIEF_FILE || props.getProperty('BRIEF_ID');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { /* 找不到就重建 */ } }
  const folder = DriveApp.getFolderById(folderId_('handbook')), it = folder.getFilesByName(BRIEF_NAME);
  const f = it.hasNext() ? it.next() : folder.createFile(BRIEF_NAME, '# 今日簡報（雲端辦公室）\n', 'text/markdown');
  props.setProperty('BRIEF_ID', f.getId());
  return f;
}
// 內容（不算「內容更新」那一行）有變才覆寫，代理人看到的更新時間就是內容真的變的時間
function writeBrief_(feed) {
  const text = briefText_(feed, Date.now()), body = text.split('\n').slice(2).join('\n');
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, body, Utilities.Charset.UTF_8));
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('BRIEF_HASH') === hash) return false;
  briefFile_().setContent(text);
  props.setProperty('BRIEF_HASH', hash);
  return true;
}

// ---------------------------------------------------------------- 排程（setup() 安裝）
// 第一次（或換新版 Code.gs 後）在編輯器執行 setup：授權、安裝觸發器、建立索引。檔案很多時建索引要跑兩三輪，觸發器會接著做。
function setup() {
  authorize();
  for (const t of ScriptApp.getProjectTriggers()) if (['maintain', 'archiveOld'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('maintain').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('archiveOld').timeBased().atHour(3).everyDays(1).inTimezone(TZ).create();
  const brief = briefFile_();   // 手冊資料夾與今日簡報檔（沒有就建立）
  PropertiesService.getScriptProperties().deleteProperty('BRIEF_HASH');   // 重寫一次簡報
  maintain_(true);
  const idx = loadIndex_(CacheService.getScriptCache());
  Logger.log('觸發器已安裝；索引目前 ' + Object.keys(idx.files).length + ' 個檔案' + (idx.partial ? '（還沒建完，10 分鐘內觸發器會接著做）' : '，已建好'));
  Logger.log('手冊資料夾 ID：' + folderId_('handbook') + '；今日簡報檔 ID：' + brief.getId() + '（自架時填進 config.js 的 folders.handbook、folders.brief 與兩份技能）');
}
// 每 10 分鐘：補新檔、更新今日簡報；每小時（或上次沒做完時）完整比對一次。觸發器呼叫時第一個參數是事件物件，所以另外包一層。
function maintain() { maintain_(false); }
function maintain_(forceFull) {
  const cache = CacheService.getScriptCache(), lock = idxLock_();
  if (!lock.tryLock(30000)) return;
  try {
    const idx = loadIndex_(cache);
    const full = forceFull === true || !idx.lastFull || idx.partial || Date.now() - idx.lastFull > 3600000;
    refreshIndex_(idx, full, Date.now() + 240000);
    saveIndex_(cache, idx);
    clearFeed_();
    if (!idx.partial) { try { writeBrief_(feedFromIndex_(idx)); } catch (e) { Logger.log('今日簡報更新失敗：' + e); } }
  } finally { lock.releaseLock(); }
}
// 每天凌晨：同一組（同一場會議、同一條指令、同一個專案或請求；工作紀錄一筆一組）最後更新超過 ARCHIVE_DAYS 天，
// 整組搬到「雲端紀錄/封存/年-月/<資料夾>」。只搬不刪，搬不動的（例如不是你擁有的檔案）留在原處。手冊資料夾不封存（回條、生效的手冊要一直在）。
function groupKey_(title) { const m = /^(會議請求|會議|指令|專案請求|專案)_([A-Za-z0-9]+)/.exec(title); return m ? m[1] + '_' + m[2] : null; }
function archiveOld() {
  const cutoff = Date.now() - ARCHIVE_DAYS * 86400000, deadline = Date.now() + 270000;
  const arch = getOrCreateFolder_(DriveApp.getFolderById(FOLDERS.records), ARCHIVE_FOLDER);
  let moved = 0, failed = 0;
  scan:
  for (const name in FOLDERS) {
    if (name === 'handbook') continue;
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
  const names = Object.keys(FOLDERS).map(k => DriveApp.getFolderById(folderId_(k)).getName());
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
          if (idx.updated && !idx.partial) { refreshIndex_(idx, false, Date.now() + 15000); saveIndex_(cache, idx);
            if (BRIEF_ACTIONS[req.action]) writeBrief_(feedFromIndex_(idx)); } } finally { il.releaseLock(); }   // 人資相關的寫入：馬上更新今日簡報
      }
    } catch (e) { /* 索引或簡報更新失敗不影響寫入：觸發器 10 分鐘內會補 */ }
    clearFeed_();
    return out_(Object.assign({ ok: true }, res));
  } catch (err) {
    return out_({ ok: false, error: err.code || 'error', message: String(err.message || err) });
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- 會議類型與規則（2026-12-27）
// 老師反映會議常常離題、最後變成一堆人各做各的。規則直接寫進每一份議程檔（rules），代理人（含其他 AI）讀議程就會看到，不用等技能更新。
// mode：answer 討論出答案、ideas 收集意見、work 分工做事。只有 work 可以列待辦。
const BG_MAX = 30000, ATT_MAX = 6, ATT_MAX_MB = 10;
const MODES_ = { answer: '討論出答案', ideas: '收集意見', work: '分工做事' };
function meetRules_(mode) {
  const work = mode === 'work';
  return [
    'goal 是老師要的答案。發言前先讀 goal、background（背景資料）與 attachments（附件，用 Google Drive 連接器依 id 開啟；打不開就在發言裡說明）。',
    '每則發言的第一句直接回答 goal，再寫理由或證據。只談和 goal 有關的事；自己的專案只有能幫忙回答時才提，不要把題目帶進自己的專案或更細的規格。',
    mode === 'ideas' ? '每人提 1～3 個意見就好，不用達成共識；別人提過的寫「同意某某的哪一點」，不要重述。' : '看法不同就寫不同在哪、為什麼；同意就寫同意誰的哪一點，不要重述。',
    '每人最多 2 則（老師點名或提問時例外）。',
    work ? '可以認領工作，但只限達成 goal 必要的，一人一項，寫清楚要交出什麼。結論經老師裁示後才開始做。' : '會議中不分工、不認領工作，也不要先開始做；想到的後續工作用一句「延伸：…」帶過就好。',
    '主持人：與會者都發言過、已過 deadline，或已經有確定的答案時，就寫結論結束會議；不要另開新議題，不要要求大家再補細節。',
    '主持人寫結論時多填 answer：用老師看得懂的話直接回答 goal（200 字內，不要只寫「已達成共識」）。寫完先自問：老師只看這一段，問題有沒有得到回答？沒有就重寫。',
    '結論的其他欄位：decisions 放支持答案的理由（最多 5 點，每點一句）；dissent 放不同意見與是誰；questions 放非老師決定不可的事（最多 3 件，每件附建議），沒有就填 []；parked 放延伸想法（最多 5 項，每項一句）。',
    work ? 'actions 只列達成 goal 必要的工作：最多 5 項、每人最多 1 項，寫清楚交出什麼、放哪裡。其他想做的放 parked。' : 'actions 一律填 []，這場會議不派工作。老師需要時會自己從 parked 挑。'
  ];
}
// 議程裡老師填的內容（發起會議、核准會議請求共用）
function meetBody_(req) {
  const mode = MODES_[req.mode] ? req.mode : 'answer';
  const agenda = (Array.isArray(req.agenda) ? req.agenda : []).map(x => long_(x, 300, '討論要點的一行')).filter(Boolean);
  if (agenda.length > 20) throw bad_('討論要點有 ' + agenda.length + ' 行，最多 20 行；長的內容請放「背景資料」');
  const files = Array.isArray(req.attachments) ? req.attachments : [];
  if (files.length > ATT_MAX) throw bad_('附件最多 ' + ATT_MAX + ' 個');
  return { mode: mode, mode_name: MODES_[mode], goal: long_(req.goal, 1000, '要大家回答的問題'), agenda: agenda, background: long_(req.background, BG_MAX, '背景資料'),
    attachments: files.map(attachment_), rules: meetRules_(mode) };
}
// 只收放在「會議附件」資料夾裡的檔案（uploadFile 剛上傳的），資料以 Drive 上的為準
function attachment_(x) {
  const id = String((x && x.id) || ''), folder = attFolder_().getId();
  let f = null; if (/^[\w-]{10,}$/.test(id)) { try { f = DriveApp.getFileById(id); } catch (e) { /* 找不到 */ } }
  let ok = false; if (f) { const ps = f.getParents(); while (ps.hasNext()) if (ps.next().getId() === folder) ok = true; }
  if (!ok) throw bad_('找不到附件「' + str_(x && x.name, 120) + '」，請重新選檔');
  return { id: id, name: str_(x.name, 120) || f.getName(), mime: f.getMimeType(), size: f.getSize(), url: 'https://drive.google.com/file/d/' + id + '/view' };
}

const ACTIONS = {
  ping: () => ({}),

  // 發起會議。欄位太長時回錯誤，不再偷偷截斷（2026-12-26 有一場會議的背景資料貼在議程欄，只留下前 12 行、每行 120 字，代理人看不到後面）
  createMeeting: req => {
    const t = now14_(), id = 'M' + t.slice(0, 12) + rand4_();
    const hours = Math.min(168, Math.max(1, Number(req.hours) || 24));
    const attendees = arr_(req.attendees, 30).map(party_).filter(Boolean);
    const title = long_(req.title, 60, '主題');
    if (!title || !attendees.length) throw bad_('需要主題與至少一位與會者');
    const obj = Object.assign({
      type: 'agenda', meeting_id: id, title: title }, meetBody_(req), {
      host: party_(req.host) || attendees[0], attendees: attendees, project_id: pid_(req.project_id), review: req.review !== false,
      created_by: '劉老師（看板）', created: t, deadline: fmt14_(new Date(Date.now() + hours * 3600000))
    });
    return { file: create_(FOLDERS.meetings, '會議_' + id + '_agenda.json', obj) };
  },

  // 會議附件：一次一個檔（base64），放進 雲端紀錄/會議附件，回傳的 attachment 由 createMeeting 寫進議程
  uploadFile: req => {
    const name = str_(req.name, 120).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'), data = typeof req.data === 'string' ? req.data : '';
    if (!name || !data) throw bad_('需要檔名與檔案內容');
    if (data.length > ATT_MAX_MB * 1048576 * 4 / 3 + 8) throw bad_('附件「' + name + '」超過 ' + ATT_MAX_MB + ' MB');
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(String(req.mime || '')) ? String(req.mime) : 'application/octet-stream';
    const f = attFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(data), mime, now14_() + '_' + rand4_() + '_' + name));
    return { attachment: { id: f.getId(), name: name, mime: mime, size: f.getSize(), url: 'https://drive.google.com/file/d/' + f.getId() + '/view' } };
  },

  postMessage: req => {
    const mid = str_(req.meeting_id, 40);
    const content = long_(req.content, 4000, '發言內容');
    if (!/^M\w+$/.test(mid) || !content) throw bad_('需要會議與發言內容');
    const t = now14_(), msgId = t + '_' + rand4_();
    const kind = ['opinion', 'question', 'instruction', 'answer', 'info'].indexOf(req.kind) >= 0 ? req.kind : 'opinion';
    const as = party_(req.as);   // 代貼：老師把其他 AI（ChatGPT、Gemini…）的發言貼回會議，以那個 AI 的身分記下
    const obj = {
      type: 'message', meeting_id: mid, msg_id: msgId, from: as || { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t, via: as ? VIA_ : undefined,
      reply_to: str_(req.reply_to, 40) || null, mentions: arr_(req.mentions, 30).map(party_).filter(Boolean), kind: kind, content: content
    };
    return { file: create_(FOLDERS.meetings, '會議_' + mid + '_msg_' + msgId + '.json', obj) };
  },

  createCommand: req => {
    const to = party_(req.to);
    const text = long_(req.instruction, 10000, '指令內容');
    if (!to || !text) throw bad_('需要對象與指令內容');
    const t = now14_(), id = 'C' + t + rand4_();
    const obj = {
      type: 'command', command_id: id, to: to, from: '劉老師（看板）', created: t,
      title: str_(req.title, 40) || text.slice(0, 20), instruction: text,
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
        type: 'agenda', meeting_id: mid, title: title,
        host: party_(req.host) || party_(r.host) || from || attendees[0], attendees: attendees,
        created_by: '劉老師（看板，核准會議請求）', source_request: rid, requested_by: from, project_id: pid_(r.project_id), review: req.review !== false,
        created: t, deadline: fmt14_(new Date(Date.now() + hours * 3600000))
      };
      Object.assign(agenda, meetBody_({ mode: r.mode, goal: str_(r.goal, 1000), agenda: arr_(r.agenda, 20).map(x => str_(x, 300)), background: str_(r.background, BG_MAX) || str_(r.reason, 2000) }));
      out.meeting = create_(FOLDERS.meetings, '會議_' + mid + '_agenda.json', agenda);
    }
    const obj = { type: 'request_decision', request_id: rid, by: { account: 'teacher', team: 'HUMAN', name: '劉老師' }, time: t,
      decision: decision, meeting_id: mid, note: str_(req.note, 300) };
    out.file = create_(FOLDERS.meetings, '會議請求_' + rid + '_decision_' + t + '_' + rand4_() + '.json', obj);
    return out;
  },

  // 老師裁示會議結論：closed 結案不派工作、approved 照結論的待辦派指令、amended 用老師勾選或修正過的待辦派指令、rejected 不通過。
  // 指令由這裡建立（主持人不建），再新增一份 會議_<id>_decision_… 記下裁示與建立的指令。
  // closed 也用來直接結束還沒有結論的會議：這裡替老師寫一份結論檔（代理人看到 _minutes 檔就知道會議結束，不再發言）。
  decideMinutes: req => {
    const mid = str_(req.meeting_id, 40);
    if (!/^M\d{12}[0-9a-z]{4}$/i.test(mid)) throw bad_('會議編號格式不對');
    const decision = ['closed', 'approved', 'amended', 'rejected'].indexOf(req.decision) >= 0 ? req.decision : '';
    if (!decision) throw bad_('decision 需為 closed、approved、amended 或 rejected');
    const folder = DriveApp.getFolderById(FOLDERS.meetings);
    if (folder.searchFiles('title contains "會議_' + mid + '_decision"').hasNext()) throw bad_('這場會議已經裁示過了');
    const read = name => { const it = folder.getFilesByName(name); return it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '')) : null; };
    const agenda = read('會議_' + mid + '_agenda.json'), note = long_(req.note, 1000, '補充或原因'), t = now14_();
    let minutes = read('會議_' + mid + '_minutes.json'), ended = null;
    if (!minutes) {
      if (decision !== 'closed') throw bad_('這場會議還沒有結論');
      if (!agenda) throw bad_('找不到這場會議');
      minutes = { type: 'minutes', meeting_id: mid, by: TEACHER_, time: t, summary: '老師直接結束會議' + (note ? '：' + note : '。'), decisions: [], actions: [] };
      ended = create_(FOLDERS.meetings, '會議_' + mid + '_minutes.json', minutes);
    }
    if (decision !== 'closed' && (minutes.actions || []).some(x => x && x.command_id)) throw bad_('主持人已經派了指令，這場會議不用再裁示');
    if (decision === 'rejected' && !note) throw bad_('不通過時請寫原因，主持人會依原因處理');
    const src = decision === 'amended' ? arr_(req.actions, 20) : decision === 'approved' ? arr_(minutes.actions, 20) : [];
    const jobs = src.map(a => ({ a: a, to: party_(a && a.to), task: long_(a && a.task, 4000, '待辦內容') })).filter(x => x.to && x.task);
    if ((decision === 'approved' || decision === 'amended') && !jobs.length) throw bad_('沒有可以派出的待辦；不用派工作時請按「結案，不派工作」');
    const commands = jobs.map(x => {
      const id = 'C' + t + rand4_(), extra = note && note !== x.task ? '\n\n老師補充：' + note : '';
      return create_(FOLDERS.commands, '指令_' + id + '.json', { type: 'command', command_id: id, to: x.to, from: '會議 ' + mid + '（老師核准）', created: t,
        title: str_(x.a.title, 40) || x.task.slice(0, 20), instruction: x.task + extra,
        priority: x.a.priority === 'high' ? 'high' : 'normal', source_meeting: mid, project_id: pid_(agenda && agenda.project_id),
        needs_approval: x.a.needs_approval === true, approval_reason: str_(x.a.approval_reason, 200) });
    });
    const obj = { type: 'minutes_decision', meeting_id: mid, by: TEACHER_, time: t, decision: decision,
      note: note, actions: commands.map(c => ({ to: c.data.to, task: c.data.instruction, command_id: c.data.command_id })) };
    return { file: create_(FOLDERS.meetings, '會議_' + mid + '_decision_' + t + '_' + rand4_() + '.json', obj), commands: commands, minutes: ended };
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

  // ---------------- 人資（2026-12-13）：手冊資料夾的寫入都在這裡，代理人自己寫的（新版、回條、修訂提議、自我介紹）見雲端會議技能
  // 老師核准或退回一個手冊版本。boss、rules 要核准才生效；research、teaching 直接生效，退回就改回上一版。
  decideHandbook: req => {
    const doc = docKey_(req.doc), ver = Math.floor(Number(req.version) || 0);
    if (!doc || ver < 1) throw bad_('需要手冊（doc）與版本');
    const decision = req.decision === 'approved' ? 'approved' : req.decision === 'rejected' ? 'rejected' : '';
    if (!decision) throw bad_('decision 需為 approved 或 rejected');
    const folder = DriveApp.getFolderById(folderId_('handbook'));
    if (!hbVersions_(folder, doc).some(v => v.version === ver)) throw bad_('找不到這個版本');
    const note = str_(req.note, 500);
    if (decision === 'rejected' && !note) throw bad_('退回時請寫原因，人資會照原因修改');
    const t = now14_();
    const obj = { type: 'handbook_approval', doc: doc, version: ver, decision: decision, note: note, by: TEACHER_, time: t };
    return { file: create_(folder.getId(), '手冊_' + doc + '_v' + ver + '_approval_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 老師在看板直接寫一個新版本（直接生效，不用核准）
  createHandbookVersion: req => {
    const doc = docKey_(req.doc), body = str_(req.body, 30000);
    if (!doc || !body) throw bad_('需要手冊（doc）與內容');
    const folder = DriveApp.getFolderById(folderId_('handbook'));
    const ver = hbVersions_(folder, doc).reduce((m, v) => Math.max(m, v.version), 0) + 1;
    const t = now14_();
    const obj = { type: 'handbook', doc: doc, title: str_(req.title, 40) || docInfo_(doc).title, version: ver, body: body,
      changes: arr_(req.changes, 20).map(x => str_(x, 200)).filter(Boolean), merged: [], declined: [], by: TEACHER_, time: t };
    return { file: create_(folder.getId(), '手冊_' + doc + '_v' + ver + '_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 公告：今日簡報最上面，days 天後自動下架；提早撤下用 trash
  postAnnouncement: req => {
    const text = str_(req.text, 500); if (!text) throw bad_('需要公告內容');
    const days = Math.min(60, Math.max(1, Math.floor(Number(req.days) || 7))), t = now14_();
    return { file: create_(folderId_('handbook'), '公告_' + t + '_' + rand4_() + '.json', { type: 'announcement', by: TEACHER_, time: t, text: text, days: days }) };
  },

  // 可能重複的工作：老師指定負責人（另一方收到交接指令）或判定不是重複；之後同一對人、相似主題不再列出
  decideDuplicate: req => {
    const side = p => p && typeof p === 'object' && party_(p) && str_(p.topic, 80) ? { account: party_(p).account, team: party_(p).team, topic: str_(p.topic, 80) } : null;
    const a = side(req.a), b = side(req.b);
    if (!a || !b) throw bad_('需要兩邊的代理人與主題');
    const decision = req.decision === 'owner' ? 'owner' : req.decision === 'not_dup' ? 'not_dup' : '';
    if (!decision) throw bad_('decision 需為 owner 或 not_dup');
    const owner = decision !== 'owner' ? null : req.owner === 'a' ? a : req.owner === 'b' ? b : null;
    if (decision === 'owner' && !owner) throw bad_('請選負責人（a 或 b）');
    const note = str_(req.note, 300), t = now14_(), out = {};
    let cid = null;
    if (owner) {
      const other = owner === a ? b : a, on = str_(req.owner_name, 20) || owner.account.split('@')[0];
      cid = 'C' + t + rand4_();
      const cmd = { type: 'command', command_id: cid, to: { account: other.account, team: other.team }, from: '劉老師（看板，重複工作判定）', created: t,
        title: str_('交接：' + other.topic, 40),
        instruction: '老師判定你在做的「' + other.topic + '」和 ' + on + '（' + owner.account + '｜' + owner.team + '）在做的「' + owner.topic + '」重複，這個主題由 ' + on + ' 負責。\n' +
          '請把你已經做好的部分（成果連結、草稿、資料位置、做到哪裡）整理好交給 ' + on + '：用直接交辦（delegated:true，reason 寫「重複工作交接」，parent_command 填這條指令的編號），或附在這條指令的回報裡。' +
          '交完就停止這個主題，之後不要再開同樣的工作。完成後回報 done，說明交了什麼。' + (note ? '\n\n老師補充：' + note : ''),
        priority: 'normal', source_meeting: null, project_id: null, needs_approval: false, approval_reason: '' };
      out.command = create_(FOLDERS.commands, '指令_' + cid + '.json', cmd);
    }
    const obj = { type: 'dup_decision', a: a, b: b, decision: decision, owner: owner ? { account: owner.account, team: owner.team } : null, note: note, command_id: cid, by: TEACHER_, time: t };
    out.file = create_(folderId_('handbook'), '重複判定_' + t + '_' + rand4_() + '.json', obj);
    return out;
  },

  // 名冊：看板（管理模式）發現 config.js 的名冊和雲端最新一份不同時自動送來；今日簡報的名冊、人資、離開規則都用它
  syncRoster: req => {
    const hash = str_(req.hash, 64); if (!hash) throw bad_('需要 hash');
    const agents = arr_(req.agents, 100).map(x => { const p = party_(x); return p && p.team ? { name: str_(x.name, 20) || p.account.split('@')[0], account: p.account, team: p.team,
      role: str_(x.role, 200), ext: x.ext === true, keep: x.keep === true, hide: x.hide === true } : null; }).filter(Boolean);
    if (!agents.length) throw bad_('名冊是空的');
    const folder = DriveApp.getFolderById(folderId_('handbook'));
    let newest = null; const it = folder.searchFiles('title contains "名冊_" and trashed = false');
    while (it.hasNext()) { const f = it.next(); if (/^名冊_\d{14}/.test(f.getName()) && (!newest || f.getName() > newest.getName())) newest = f; }
    if (newest) { try { if (JSON.parse(newest.getBlob().getDataAsString('UTF-8')).hash === hash) return { same: true }; } catch (e) { /* 壞掉就重寫 */ } }
    const t = now14_(), dd = Number(req.dismiss_days);
    const obj = { type: 'roster', hash: hash, hr: party_(req.hr), dismiss_days: isFinite(dd) && dd >= 0 ? Math.floor(dd) : 14, agents: agents, by: TEACHER_, time: t };
    return { file: create_(folder.getId(), '名冊_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 代貼手冊回條：其他 AI（半自動或手動）讀完手冊，老師把它的【手冊回條】貼回看板
  createReceipt: req => {
    const as = party_(req.as), doc = docKey_(req.doc), ver = Math.floor(Number(req.version) || 0);
    if (!as || !as.team || !doc || ver < 1) throw bad_('需要代理人（帳號與 TEAM）、手冊與版本');
    const t = now14_();
    const obj = { type: 'handbook_receipt', doc: doc, version: ver, by: as, time: t, note: str_(req.note, 300), via: VIA_ };
    return { file: create_(folderId_('handbook'), '手冊回條_' + doc + '_v' + ver + '_' + t + '_' + rand4_() + '.json', obj) };
  },

  // 移到垃圾桶（30 天內可在 Drive 還原）；只接受四個資料夾裡的檔案（手冊資料夾：撤下公告）。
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
  const allowed = onlyFolder ? [onlyFolder] : Object.keys(FOLDERS).map(k => folderId_(k));
  const ps = f.getParents();
  while (ps.hasNext()) if (allowed.indexOf(ps.next().getId()) >= 0) return f;
  const e = new Error('not_allowed'); e.code = 'not_allowed'; throw e;
}
// 寫入後要馬上更新今日簡報的動作（其他的由 10 分鐘一次的觸發器更新）
const BRIEF_ACTIONS = { decideHandbook: 1, createHandbookVersion: 1, postAnnouncement: 1, decideDuplicate: 1, syncRoster: 1, createReceipt: 1, trash: 1 };
const docKey_ = v => (/^[a-z][a-z0-9]{1,19}$/.test(String(v || '')) ? String(v) : '');
// 某份手冊已經有的版本：索引裡的加上 Drive 搜尋到的（剛建立、索引還沒補進來的）
function hbVersions_(folder, doc) {
  const re = new RegExp('^手冊_' + doc + '_v(\\d+)_\\d{14}_'), out = {};
  const add = (id, name) => { const m = re.exec(String(name || '')); if (m) out[id] = { id: id, version: Number(m[1]) }; };
  try { const idx = loadIndex_(CacheService.getScriptCache()); for (const id in idx.files) if (idx.files[id].k === 'handbook') add(id, idx.files[id].t); } catch (e) { /* 只靠搜尋 */ }
  const it = folder.searchFiles('title contains "手冊_' + doc + '_v" and trashed = false');
  while (it.hasNext()) { const f = it.next(); add(f.getId(), f.getName()); }
  const gone = {}; for (const id of trashedIds_()) gone[id] = 1;
  return Object.keys(out).filter(id => !gone[id]).map(id => out[id]);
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
// 老師打的字超過上限時回錯誤，不要默默截斷
const long_ = (v, max, label) => { const s = typeof v === 'string' ? v.trim() : ''; if (s.length > max) throw bad_('「' + label + '」有 ' + s.length + ' 字，超過 ' + max + ' 字的上限'); return s; };
const arr_ = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const bad_ = msg => { const e = new Error(msg); e.code = 'bad_request'; return e; };
const now14_ = () => fmt14_(new Date());
const fmt14_ = d => Utilities.formatDate(d, TZ, 'yyyyMMddHHmmss');
const rand4_ = () => Math.random().toString(36).slice(2, 6);
function clearFeed_() { CacheService.getScriptCache().removeAll(['feed:n', 'feedp:n']); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
