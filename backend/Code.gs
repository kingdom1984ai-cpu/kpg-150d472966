/**
 * KINGDOM PHOTO CONTEST — 採点API(Google Apps Script)
 * 保存先: 同じGoogleスプレッドシート(非公開)。審査員の専用URLトークン・採点結果はここにだけ置く。
 * 公開: 「ウェブアプリ」/ 実行ユーザー=自分 / アクセス=全員。呼び出しは POST(text/plain, JSON)。
 * 初回のみ setup() を1回実行する。
 */
var SCHEMA = {
  config:   { sheet: '設定',     cols: [['key','項目'],['value','値']] },
  judges:   { sheet: '審査員',   cols: [['id','審査員ID'],['year','年度'],['name','氏名'],['token','専用URLトークン'],['active','有効(TRUE/FALSE)'],['order','並び順'],['award','特別賞名(空=なし)']] },
  depts:    { sheet: '部門',     cols: [['year','年度'],['id','部門ID'],['name','部門名'],['count','作品数'],['points','配点(1位から・カンマ区切り)']] },
  scores:   { sheet: '採点',     cols: [['year','年度'],['dept','部門ID'],['judge','審査員ID'],['picks','選出作品(1位→)'],['status','状態'],['updated','更新日時'],['submitted','提出日時']] },
  finals:   { sheet: '最終結果', cols: [['year','年度'],['dept','部門ID'],['ranking','最終順位(作品番号・カンマ区切り)'],['specials','特別賞(JSON)'],['updated','更新日時']] },
  log:      { sheet: '履歴',     cols: [['time','日時'],['actor','操作者'],['action','操作'],['detail','内容']] },
  specials: { sheet: '特別賞選択', cols: [['year','年度'],['judge','審査員ID'],['dept','部門ID'],['no','作品番号'],['updated','更新日時'],['status','状態'],['submitted','提出日時']] },
  notified: { sheet: '通知済み', cols: [['key','キー'],['time','日時']] }
};
var DEFAULT_POINTS = '10,7,6,5,4,3,2,1';
var DEFAULT_BASE_URL = 'https://kingdom1984ai-cpu.github.io/kpg-150d472966/';

/* ---------- 保存層(シート) ---------- */
function ss_() {
  var a = SpreadsheetApp.getActiveSpreadsheet();
  if (a) return a;
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
}
function sheetOf_(k, create) {
  var d = SCHEMA[k], s = ss_().getSheetByName(d.sheet);
  if (!s && create) s = ss_().insertSheet(d.sheet);
  return s;
}
function read_(k) {
  var s = sheetOf_(k, false); if (!s) return [];
  var v = s.getDataRange().getValues(), cols = SCHEMA[k].cols, out = [];
  for (var r = 1; r < v.length; r++) {
    if (v[r].join('') === '') continue;
    var o = {}; for (var c = 0; c < cols.length; c++) o[cols[c][0]] = v[r][c] === undefined ? '' : v[r][c];
    out.push(o);
  }
  return out;
}
function write_(k, rows) {
  var s = sheetOf_(k, true), cols = SCHEMA[k].cols;
  var data = [cols.map(function (c) { return c[1]; })];
  rows.forEach(function (o) { data.push(cols.map(function (c) { var x = o[c[0]]; return x === undefined || x === null ? '' : x; })); });
  s.clearContents();
  var rg = s.getRange(1, 1, data.length, cols.length);
  rg.setNumberFormat('@'); /* 文字列として保存(数値・日付への自動変換を防ぐ) */
  rg.setValues(data);
}
function str_(v) { return v === undefined || v === null ? '' : String(v); }
function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'); }
function rand_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
function newToken_(prefix) { return prefix + rand_(); } /* 先頭に英字を付け、数値扱いを防ぐ */

/* ---------- 設定 ---------- */
function cfgGet_(key) { var r = read_('config').filter(function (x) { return x.key === key; })[0]; return r ? str_(r.value) : ''; }
function cfgSet_(key, val) {
  var rows = read_('config'), f = false;
  rows.forEach(function (x) { if (x.key === key) { x.value = val; f = true; } });
  if (!f) rows.push({ key: key, value: val });
  write_('config', rows);
}
function log_(actor, action, detail) {
  /* 履歴は1行だけ追記する(以前は全行を読み書きしていて、提出などの待ち時間が長かった) */
  var s = sheetOf_('log', true), d = typeof detail === 'string' ? detail : JSON.stringify(detail), last = s.getLastRow();
  if (last < 1) { write_('log', []); last = 1; }
  var r = s.getRange(last + 1, 1, 1, 4); r.setNumberFormat('@'); r.setValues([[now_(), actor, action, d]]);
  if (last > 3200) s.deleteRows(2, last - 3000);
}

/* ---------- 初期設定(初回に1回だけ実行) ---------- */
function setup() {
  Object.keys(SCHEMA).forEach(function (k) { sheetOf_(k, true); if (read_(k).length === 0) write_(k, []); });
  if (!cfgGet_('adminToken')) cfgSet_('adminToken', newToken_('a'));
  if (!cfgGet_('currentYear')) cfgSet_('currentYear', '2026');
  if (!cfgGet_('baseUrl')) cfgSet_('baseUrl', DEFAULT_BASE_URL);
  if (cfgGet_('adminEmail') === '' ) cfgSet_('adminEmail', '');
  var y = cfgGet_('currentYear');
  if (read_('depts').length === 0) {
    write_('depts', [
      { year: y, id: 'cut', name: 'カットクリエイション', count: 14, points: DEFAULT_POINTS },
      { year: y, id: 'art', name: 'アーティスティック', count: 27, points: DEFAULT_POINTS }
    ]);
  }
  if (read_('judges').length === 0) {
    write_('judges', ['幸田', '塩川', '太田', '嶋根', '中原'].map(function (n, i) {
      return { id: 'J' + (i + 1), year: y, name: n, token: newToken_('j'), active: true, order: i + 1 };
    }));
  }
  writeUrlSheet_();
  return 'OK';
}
function writeUrlSheet_() {
  var s = sheetOf_('config', true), base = cfgGet_('baseUrl') || DEFAULT_BASE_URL;
  var u = ss_().getSheetByName('URL一覧') || ss_().insertSheet('URL一覧');
  var y = cfgGet_('currentYear'), rows = [['種別', '氏名', '年度', 'URL(関係者のみに共有・他人に見せない)']];
  rows.push(['管理者', '管理者', y, base + '#/admin/' + cfgGet_('adminToken')]);
  read_('judges').forEach(function (j) { rows.push(['審査員' + (bool_(j.active) ? '' : '(無効)'), j.name, str_(j.year), base + '#/judge/' + j.token]); });
  u.clearContents(); u.getRange(1, 1, rows.length, 4).setValues(rows);
}

/* ---------- 共通ロジック ---------- */
function parsePicks_(v) { var s = str_(v); return s === '' ? [] : s.split(',').map(function (x) { return parseInt(x, 10); }); }
function pointsOf_(d) { return str_(d.points).split(',').map(function (x) { return parseInt(x, 10); }); }
function activeJudges_(year) { return read_('judges').filter(function (j) { return str_(j.year) === str_(year) && bool_(j.active); }); }
function deptsOf_(year) { return read_('depts').filter(function (d) { return str_(d.year) === str_(year); }); }
function validatePicks_(picks, dept, full) {
  var n = parseInt(dept.count, 10), L = pointsOf_(dept).length;
  if (!Array.isArray(picks)) return 'invalid_picks';
  if (picks.length > L) return 'too_many';
  if (full && picks.length !== L) return 'need_' + L;
  var seen = {};
  for (var i = 0; i < picks.length; i++) {
    var p = picks[i];
    if (!full && p === 0) continue; /* 一時保存では未選択の順位を0で表す */
    if (typeof p !== 'number' || p % 1 !== 0 || p < 1 || p > n) return 'out_of_range';
    if (seen[p]) return 'duplicate';
    seen[p] = true;
  }
  return '';
}
function findScore_(rows, year, dept, judge) {
  for (var i = 0; i < rows.length; i++) if (str_(rows[i].year) === str_(year) && rows[i].dept === dept && rows[i].judge === judge) return rows[i];
  return null;
}
function findJudgeByToken_(token) {
  token = str_(token); if (token.length < 20) return null;
  var js = read_('judges');
  for (var i = 0; i < js.length; i++) if (js[i].token === token && bool_(js[i].active)) return js[i];
  return null;
}
function isAdmin_(token) { token = str_(token); var t = cfgGet_('adminToken'); return token.length >= 20 && t !== '' && token === t; }
function isDone_(year, deptId) {
  var js = activeJudges_(year), sc = read_('scores');
  if (js.length === 0) return false;
  return js.every(function (j) { var s = findScore_(sc, year, deptId, j.id); return s && s.status === 'submitted'; });
}
function checkNotify_(year, deptId) {
  var notified = read_('notified'), has = function (k) { return notified.some(function (n) { return n.key === k; }); };
  var email = cfgGet_('adminEmail'), msgs = [];
  /* メール送信が「停止中」または通知先が空のときは、何も送らず、通知済みにも記録しない(送信を有効にした後の提出から通知する) */
  if (cfgGet_('mailEnabled') !== 'TRUE' || !email) { log_('system', '通知停止中', year + '|' + deptId); return; }
  var depts = deptsOf_(year), dn = '';
  depts.forEach(function (d) { if (d.id === deptId) dn = d.name; });
  var k = year + '|' + deptId;
  if (isDone_(year, deptId) && !has(k)) {
    notified.push({ key: k, time: now_() });
    msgs.push(['【フォトコン】' + dn + '部門 全審査員の採点が完了しました', dn + '部門:審査員全員の提出が完了しました。管理者画面で集計をご確認ください。\n' + (cfgGet_('baseUrl') || DEFAULT_BASE_URL) + '#/admin/' + cfgGet_('adminToken')]);
    var all = depts.every(function (d) { return isDone_(year, d.id); });
    if (all && !has(year + '|ALL')) {
      notified.push({ key: year + '|ALL', time: now_() });
      msgs.push(['【フォトコン】全部門の採点が完了しました', year + '年度:全部門・全審査員の提出が完了しました。']);
    }
    write_('notified', notified);
  }
  msgs.forEach(function (m) {
    if (!email) { log_('system', '通知未送信', '通知先メール未設定: ' + m[0]); return; }
    try { MailApp.sendEmail(email, m[0], m[1]); log_('system', '通知送信', m[0]); } catch (e) { log_('system', '通知失敗', m[0] + ' / ' + e); }
  });
}
function clearNotified_(year, deptId) {
  write_('notified', read_('notified').filter(function (n) { return n.key !== year + '|' + deptId && n.key !== year + '|ALL'; }));
}

/* ---------- API ---------- */
function doGet() { return ContentService.createTextOutput('KINGDOM PHOTO CONTEST scoring API'); }
function doPost(e) {
  var res;
  try { res = handle_(JSON.parse(e.postData.contents)); }
  catch (err) { res = { ok: false, error: 'server_error' }; try { log_('system', 'エラー', String(err)); } catch (x) {} }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}
var MUTATING = { 'judge.special': 1, 'judge.special.submit': 1, 'admin.special.reopen': 1, 'judge.save': 1, 'judge.submit': 1, 'admin.judge.save': 1, 'admin.special.lock': 1, 'admin.special.set': 1, 'admin.judge.regen': 1, 'admin.judge.delete': 1, 'admin.reopen': 1, 'admin.score.edit': 1, 'admin.final.save': 1, 'admin.dept.save': 1, 'admin.year.create': 1, 'admin.config.save': 1 };
function handle_(req) {
  if (!req || typeof req.action !== 'string') return { ok: false, error: 'bad_request' };
  if (MUTATING[req.action]) {
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { return route_(req); } finally { lock.releaseLock(); }
  }
  return route_(req);
}
function route_(req) {
  var a = req.action;
  if (a.indexOf('judge.') === 0) {
    var j = findJudgeByToken_(req.token); if (!j) return { ok: false, error: 'unauthorized' };
    if (a === 'judge.get') return judgeGet_(j);
    if (a === 'judge.save') return judgeSave_(j, req, false);
    if (a === 'judge.submit') return judgeSave_(j, req, true);
    if (a === 'judge.special') return judgeSpecial_(j, req);
    if (a === 'judge.special.submit') return judgeSpecialSubmit_(j);
  }
  if (a.indexOf('admin.') === 0) {
    if (!isAdmin_(req.token)) return { ok: false, error: 'unauthorized' };
    switch (a) {
      case 'admin.overview': return adminOverview_(req.year);
      case 'admin.judge.save': return adminJudgeSave_(req);
      case 'admin.special.reopen': return adminSpecialReopen_(req);
      case 'admin.special.lock': return adminSpecialLock_(req);
      case 'admin.special.set': return adminSpecialSet_(req);
      case 'admin.judge.regen': return adminJudgeRegen_(req);
      case 'admin.judge.delete': return adminJudgeDelete_(req);
      case 'admin.reopen': return adminReopen_(req);
      case 'admin.reset': return adminReset_(req);
      case 'admin.score.edit': return adminScoreEdit_(req);
      case 'admin.final.save': return adminFinalSave_(req);
      case 'admin.dept.save': return adminDeptSave_(req);
      case 'admin.year.create': return adminYearCreate_(req);
      case 'admin.config.save': return adminConfigSave_(req);
    }
  }
  return { ok: false, error: 'unknown_action' };
}

/* 審査員 */
function judgeGet_(j) {
  var year = str_(j.year), sc = read_('scores');
  var out = { ok: true, resetNo: cfgGet_('resetNo') || '0', judge: { name: j.name }, year: year, depts: deptsOf_(year).map(function (d) {
    var s = findScore_(sc, year, d.id, j.id);
    return { id: d.id, name: d.name, count: parseInt(d.count, 10), points: pointsOf_(d), status: s ? s.status : 'none', picks: s ? parsePicks_(s.picks) : [], submitted: s ? str_(s.submitted) : '' };
  }) };
  if (str_(j.award)) { /* 特別賞: 本人が自分の採点を見ながら、2部門の全作品から1作品を選ぶ(他の人の結果は返さない) */
    var sp = read_('specials').filter(function (x) { return str_(x.year) === year && x.judge === j.id; })[0];
    out.award = str_(j.award); out.awardLocked = specialLocked_(year);
    out.special = (sp && parseInt(sp.no, 10) > 0) ? { dept: sp.dept, no: parseInt(sp.no, 10) } : null;
    out.specialSubmitted = !!(sp && str_(sp.status) === 'submitted'); out.specialSubmittedAt = sp ? str_(sp.submitted) : '';
  }
  return out;
}
function specialLocked_(year) { return cfgGet_('specialLocked|' + year) === 'TRUE'; }
function isJudgeAllSubmitted_(year, judgeId) {
  var sc = read_('scores'), ds = deptsOf_(year);
  return ds.length > 0 && ds.every(function (d) { var s = findScore_(sc, year, d.id, judgeId); return s && s.status === 'submitted'; });
}
/* 特別賞(幸田賞・塩川賞など): 審査員ごとに2部門を通じて1作品。順位の合計点には入れない */
function judgeSpecial_(j, req) {
  var year = str_(j.year), award = str_(j.award);
  if (!award) return { ok: false, error: 'no_award' };
  if (specialLocked_(year)) return { ok: false, error: 'locked' };
  var no = parseInt(req.no, 10) || 0, d = null;
  if (no > 0) {
    d = deptsOf_(year).filter(function (x) { return x.id === req.dept; })[0];
    if (!d) return { ok: false, error: 'unknown_dept' };
    if (no < 1 || no > parseInt(d.count, 10)) return { ok: false, error: 'out_of_range' };
  }
  var rows = read_('specials'), r = rows.filter(function (x) { return str_(x.year) === year && x.judge === j.id; })[0];
  if (r && str_(r.status) === 'submitted') return { ok: false, error: 'already_submitted' };
  if (!r) { r = { year: year, judge: j.id }; rows.push(r); }
  r.dept = no > 0 ? d.id : ''; r.no = no > 0 ? no : ''; r.updated = now_(); r.status = 'draft'; r.submitted = '';
  write_('specials', rows); log_(j.name, award + '選択', no > 0 ? d.name + ' No.' + no : '解除');
  return { ok: true };
}
function judgeSpecialSubmit_(j) {
  var year = str_(j.year), award = str_(j.award);
  if (!award) return { ok: false, error: 'no_award' };
  if (specialLocked_(year)) return { ok: false, error: 'locked' };
  var rows = read_('specials'), r = rows.filter(function (x) { return str_(x.year) === year && x.judge === j.id; })[0];
  if (!r || !(parseInt(r.no, 10) > 0)) return { ok: false, error: 'no_selection' };
  if (str_(r.status) === 'submitted') return { ok: false, error: 'already_submitted' };
  r.status = 'submitted'; r.submitted = now_(); r.updated = r.submitted; write_('specials', rows);
  log_(j.name, award + '提出', r.dept + ' No.' + r.no);
  return { ok: true };
}
function judgeSave_(j, req, submit) {
  var year = str_(j.year), d = deptsOf_(year).filter(function (x) { return x.id === req.dept; })[0];
  if (!d) return { ok: false, error: 'unknown_dept' };
  var err = validatePicks_(req.picks, d, submit); if (err) return { ok: false, error: err };
  var rows = read_('scores'), s = findScore_(rows, year, d.id, j.id);
  if (s && s.status === 'submitted') return { ok: false, error: 'already_submitted' };
  if (!s) { s = { year: year, dept: d.id, judge: j.id, picks: '', status: 'draft', updated: '', submitted: '' }; rows.push(s); }
  s.picks = req.picks.join(','); s.updated = now_();
  if (submit) { s.status = 'submitted'; s.submitted = s.updated; } else { s.status = 'draft'; }
  write_('scores', rows);
  if (submit) { log_(j.name, '提出', d.name + ': ' + s.picks); checkNotify_(year, d.id); }
  return { ok: true, status: s.status, updated: s.updated };
}

/* 管理者 */
function adminOverview_(year) {
  year = str_(year) || cfgGet_('currentYear');
  var years = {}; read_('depts').forEach(function (d) { years[str_(d.year)] = 1; });
  var finals = {}; read_('finals').filter(function (f) { return str_(f.year) === year; }).forEach(function (f) {
    var sp = []; try { sp = JSON.parse(f.specials || '[]'); } catch (e) {}
    finals[f.dept] = { ranking: parsePicks_(f.ranking), specials: sp, updated: str_(f.updated) };
  });
  return { ok: true, year: year, currentYear: cfgGet_('currentYear'), years: Object.keys(years).sort(),
    specialLocked: specialLocked_(year), adminEmail: cfgGet_('adminEmail'), mailEnabled: cfgGet_('mailEnabled') === 'TRUE', baseUrl: cfgGet_('baseUrl') || DEFAULT_BASE_URL,
    depts: deptsOf_(year).map(function (d) { return { id: d.id, name: d.name, count: parseInt(d.count, 10), points: pointsOf_(d) }; }),
    judges: read_('judges').filter(function (j) { return str_(j.year) === year; }).map(function (j) { return { id: j.id, name: j.name, token: j.token, active: bool_(j.active), order: parseInt(j.order, 10) || 0, award: str_(j.award) }; }),
    specials: read_('specials').filter(function (x) { return str_(x.year) === year && parseInt(x.no, 10) > 0; }).map(function (x) { return { judge: x.judge, dept: x.dept, no: parseInt(x.no, 10), updated: str_(x.updated), status: str_(x.status) === 'submitted' ? 'submitted' : 'draft', submitted: str_(x.submitted) }; }),
    scores: read_('scores').filter(function (s) { return str_(s.year) === year; }).map(function (s) { return { dept: s.dept, judge: s.judge, picks: parsePicks_(s.picks), status: s.status, updated: str_(s.updated), submitted: str_(s.submitted) }; }),
    finals: finals,
    log: read_('log').slice(-300).reverse() };
}
function adminJudgeSave_(req) {
  var year = str_(req.year) || cfgGet_('currentYear'), rows = read_('judges'), p = req.judge || {};
  var name = str_(p.name).trim(); if (!name) return { ok: false, error: 'name_required' };
  var j = p.id ? rows.filter(function (x) { return x.id === p.id && str_(x.year) === year; })[0] : null;
  if (p.id && !j) return { ok: false, error: 'not_found' };
  if (!j) {
    var n = 0; rows.forEach(function (x) { var m = /^J(\d+)$/.exec(x.id); if (m) n = Math.max(n, +m[1]); });
    j = { id: 'J' + (n + 1), year: year, name: name, token: newToken_('j'), active: true, order: rows.filter(function (x) { return str_(x.year) === year; }).length + 1 };
    rows.push(j); log_('管理者', '審査員追加', name);
  } else { log_('管理者', '審査員変更', j.name + ' → ' + name + (p.active === false ? '(無効化)' : '')); j.name = name; }
  if (p.active !== undefined) j.active = !!p.active;
  if (p.order !== undefined) j.order = p.order;
  if (p.award !== undefined) { j.award = str_(p.award).trim(); log_('管理者', '特別賞名設定', j.name + ': ' + j.award); }
  write_('judges', rows); writeUrlSheet_();
  return { ok: true, id: j.id };
}
/* 管理者が、点数・順位を見ながら特別賞の作品を登録(審査員本人の選択を上書き) */
function adminSpecialSet_(req) {
  var year = str_(req.year) || cfgGet_('currentYear'), j = read_('judges').filter(function (x) { return x.id === req.judge && str_(x.year) === year; })[0];
  if (!j || !str_(j.award)) return { ok: false, error: 'no_award' };
  var no = parseInt(req.no, 10) || 0, d = null;
  if (no > 0) {
    d = deptsOf_(year).filter(function (x) { return x.id === req.dept; })[0];
    if (!d) return { ok: false, error: 'unknown_dept' };
    if (no > parseInt(d.count, 10)) return { ok: false, error: 'out_of_range' };
  }
  var rows = read_('specials'), r = rows.filter(function (x) { return str_(x.year) === year && x.judge === j.id; })[0];
  if (!r) { r = { year: year, judge: j.id }; rows.push(r); }
  var before = r.no ? r.dept + ' No.' + r.no : 'なし';
  r.dept = no > 0 ? d.id : ''; r.no = no > 0 ? no : ''; r.updated = now_(); r.status = no > 0 ? 'submitted' : 'draft'; r.submitted = no > 0 ? r.updated : '';
  write_('specials', rows); log_('管理者', j.award + '登録', before + ' → ' + (no > 0 ? d.name + ' No.' + no : '解除'));
  return { ok: true };
}
function adminSpecialLock_(req) {
  var year = str_(req.year) || cfgGet_('currentYear');
  cfgSet_('specialLocked|' + year, req.locked ? 'TRUE' : 'FALSE'); log_('管理者', req.locked ? '特別賞を確定(審査員の選び直しを停止)' : '特別賞の確定を解除', year);
  return { ok: true };
}
function adminSpecialReopen_(req) {
  var year = str_(req.year) || cfgGet_('currentYear'), rows = read_('specials'), r = rows.filter(function (x) { return str_(x.year) === year && x.judge === req.judge; })[0];
  if (!r || str_(r.status) !== 'submitted') return { ok: false, error: 'not_submitted' };
  r.status = 'draft'; r.submitted = ''; r.updated = now_(); write_('specials', rows); log_('管理者', '特別賞の再提出を許可', req.judge);
  return { ok: true };
}
function adminJudgeRegen_(req) {
  var rows = read_('judges'), j = rows.filter(function (x) { return x.id === req.id && str_(x.year) === str_(req.year); })[0];
  if (!j) return { ok: false, error: 'not_found' };
  j.token = newToken_('j'); write_('judges', rows); writeUrlSheet_(); log_('管理者', 'URL再発行', j.name);
  return { ok: true, token: j.token };
}
function adminJudgeDelete_(req) {
  var rows = read_('judges'), j = rows.filter(function (x) { return x.id === req.id && str_(x.year) === str_(req.year); })[0];
  if (!j) return { ok: false, error: 'not_found' };
  if (read_('scores').some(function (s) { return s.judge === j.id && str_(s.year) === str_(req.year); })) return { ok: false, error: 'has_scores' };
  write_('judges', rows.filter(function (x) { return x !== j; })); writeUrlSheet_(); log_('管理者', '審査員削除', j.name);
  return { ok: true };
}
function adminReopen_(req) {
  var rows = read_('scores'), s = findScore_(rows, str_(req.year), req.dept, req.judge);
  if (!s || s.status !== 'submitted') return { ok: false, error: 'not_submitted' };
  s.status = 'draft'; s.submitted = ''; s.updated = now_(); write_('scores', rows); clearNotified_(str_(req.year), req.dept);
  log_('管理者', '再提出を許可', req.judge + ' / ' + req.dept);
  return { ok: true };
}
/* 採点データのリセット: 採点・特別賞の選択・通知済みを消し、リセット番号を1つ上げる(端末に残った古い下書きを無効にする)。審査員・URL・部門・賞名・最終結果は消さない */
function adminReset_(req) {
  if (req.confirm !== 'RESET') return { ok: false, error: 'bad_request' };
  var year = str_(req.year), only = req.judge ? str_(req.judge) : '';
  var keep = function (x) { return !(str_(x.year) === year && (!only || str_(x.judge) === only)); };
  var n1 = read_('scores').length, n2 = read_('specials').length;
  write_('scores', read_('scores').filter(keep));
  write_('specials', read_('specials').filter(keep));
  write_('notified', read_('notified').filter(function (n) { return n.key.indexOf(year + '|') !== 0; }));
  var no = (parseInt(cfgGet_('resetNo') || '0', 10) || 0) + 1; cfgSet_('resetNo', String(no));
  log_('管理者', '採点データのリセット', (only || '全員') + ' / ' + year + ' (採点' + (n1 - read_('scores').length) + '件・特別賞' + (n2 - read_('specials').length) + '件) リセット番号' + no);
  return { ok: true, resetNo: no };
}
function adminScoreEdit_(req) {
  var year = str_(req.year), d = deptsOf_(year).filter(function (x) { return x.id === req.dept; })[0];
  if (!d) return { ok: false, error: 'unknown_dept' };
  var err = validatePicks_(req.picks, d, false); if (err) return { ok: false, error: err };
  var jd = read_('judges').filter(function (x) { return x.id === req.judge && str_(x.year) === year; })[0];
  if (!jd) return { ok: false, error: 'not_found' };
  var rows = read_('scores'), s = findScore_(rows, year, d.id, req.judge), before = s ? s.picks : '';
  if (!s) { s = { year: year, dept: d.id, judge: req.judge, picks: '', status: 'draft', updated: '', submitted: '' }; rows.push(s); }
  s.picks = req.picks.join(','); s.updated = now_();
  write_('scores', rows); log_('管理者', '採点修正', jd.name + ' / ' + d.name + ': [' + before + '] → [' + s.picks + ']');
  return { ok: true };
}
function adminFinalSave_(req) {
  var year = str_(req.year), rows = read_('finals'), f = rows.filter(function (x) { return str_(x.year) === year && x.dept === req.dept; })[0];
  if (!f) { f = { year: year, dept: req.dept }; rows.push(f); }
  f.ranking = (req.ranking || []).join(','); f.specials = JSON.stringify(req.specials || []); f.updated = now_();
  write_('finals', rows); log_('管理者', '最終結果登録', req.dept + ': ' + f.ranking);
  return { ok: true };
}
function adminDeptSave_(req) {
  var rows = read_('depts'), p = req.dept || {}, year = str_(req.year);
  var d = rows.filter(function (x) { return str_(x.year) === year && x.id === p.id; })[0];
  if (!d) { d = { year: year, id: p.id }; rows.push(d); }
  d.name = p.name; d.count = p.count; d.points = (p.points || DEFAULT_POINTS);
  write_('depts', rows); log_('管理者', '部門設定', JSON.stringify(p)); return { ok: true };
}
function adminYearCreate_(req) {
  var year = str_(req.year), from = str_(req.copyFrom) || cfgGet_('currentYear');
  if (!/^\d{4}$/.test(year)) return { ok: false, error: 'bad_year' };
  if (read_('depts').some(function (d) { return str_(d.year) === year; })) return { ok: false, error: 'exists' };
  var ds = read_('depts'), js = read_('judges');
  ds.filter(function (d) { return str_(d.year) === from; }).forEach(function (d) { ds.push({ year: year, id: d.id, name: d.name, count: d.count, points: d.points }); });
  var n = 0; js.forEach(function (x) { var m = /^J(\d+)$/.exec(x.id); if (m) n = Math.max(n, +m[1]); });
  js.filter(function (j) { return str_(j.year) === from && bool_(j.active); }).forEach(function (j) { n++; js.push({ id: 'J' + n, year: year, name: j.name, token: newToken_('j'), active: true, order: j.order, award: j.award || '' }); });
  write_('depts', ds); write_('judges', js); cfgSet_('currentYear', year); writeUrlSheet_(); log_('管理者', '年度作成', year + '(コピー元' + from + ')');
  return { ok: true };
}
/* 通知先は2件まで(カンマ区切りで保存)。不正なアドレスは保存しない */
function parseEmails_(v) {
  var a = str_(v).split(/[,\s;、]+/).filter(function (x) { return x; });
  if (a.length > 2) return null;
  for (var i = 0; i < a.length; i++) if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a[i])) return null;
  return a;
}
function adminConfigSave_(req) {
  if (req.adminEmail !== undefined) { var em = parseEmails_(req.adminEmail); if (!em) return { ok: false, error: 'bad_email' }; cfgSet_('adminEmail', em.join(',')); }
  if (req.mailEnabled !== undefined) cfgSet_('mailEnabled', req.mailEnabled ? 'TRUE' : 'FALSE');
  if (req.baseUrl !== undefined) cfgSet_('baseUrl', str_(req.baseUrl).trim());
  if (req.currentYear !== undefined) cfgSet_('currentYear', str_(req.currentYear));
  writeUrlSheet_(); log_('管理者', '設定変更', ''); return { ok: true };
}
