/* KINGDOM PHOTO CONTEST — 採点(審査員画面・管理者画面)
 * 専用URL(#/judge/<token> または #/admin/<token>)で開いたときだけ読み込まれる。
 * 採点データはすべて Apps Script(非公開スプレッドシート)に保存され、このファイルには何も含まれない。 */
(function () {
"use strict";
var BUILD = "20261224d";
var CFG = window.SCORING_CONFIG || {}, G = window.GALLERY_DATA;
var M = location.hash.match(/^#\/(judge|admin)\/([A-Za-z0-9]+)/);
if (!M) return;
var MODE = M[1], TOKEN = M[2];
var $app;

/* ---------- util ---------- */
function h(tag, props) {
  var e = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
  Object.keys(props || {}).forEach(function (k) {
    var v = props[k];
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v;
    else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
    else if (v === false || v === null || v === undefined) return; else e.setAttribute(k, v === true ? "" : v);
  });
  kids.forEach(function add(c) { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) return c.forEach(add); e.appendChild(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
function pad(n) { return n < 10 ? "0" + n : "" + n; }
function api(action, body) {
  if (!CFG.endpoint) return Promise.reject(new Error("no_endpoint"));
  return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, redirect: "follow",
    body: JSON.stringify(Object.assign({ action: action, token: TOKEN }, body || {})) })
    .then(function (r) { return r.json(); });
}
var ERR = { bad_email: "メールアドレスの形式が正しくありません(通知先は2件までです)。", unauthorized: "このURLは無効です。管理者にご確認ください。", already_submitted: "すでに提出済みです。", duplicate: "同じ作品が重複しています。", need_8: "8作品を選んでください。",
  out_of_range: "作品番号が正しくありません。", too_many: "選べる作品数を超えています。", not_found: "対象が見つかりません。", has_scores: "採点済みの審査員は削除できません(無効化してください)。",
  name_required: "氏名を入力してください。", exists: "その年度はすでにあります。", bad_year: "年度は4桁の数字で入力してください。", not_submitted: "提出済みではありません。", no_award: "この審査員には特別賞の選択がありません。", locked: "特別賞は確定されたため、変更できません。", no_selection: "先に特別賞の作品を選んでください。" };
function errText(r) { return (r && ERR[r.error]) || (r && /^need_/.test(r.error || "") ? "すべての順位を選んでください。" : "通信に失敗しました。もう一度お試しください。"); }
function edition(year) { for (var i = 0; i < G.editions.length; i++) if (G.editions[i].year === String(year)) return G.editions[i]; return G.editions[0]; }
function photoId(year, dept, no) {
  var ed = edition(year), d = null; ed.departments.forEach(function (x) { if (x.id === dept) d = x; });
  var p = d && d.photos[no - 1]; return p ? (typeof p === "string" ? p : p.id) : null;
}
function setImg(img, id, w) {
  var i = 0, src = [function () { return "https://lh3.googleusercontent.com/d/" + id + "=w" + w; }, function () { return "https://drive.google.com/thumbnail?id=" + id + "&sz=w" + w; }];
  img.onerror = function () { if (++i < src.length) img.src = src[i](); else img.onerror = null; };
  img.src = src[0]();
}
/* 読むだけの拡大表示(確認画面・管理者画面用)。items = [{ label, id }]。クリックで最大表示 */
function attachZoom(ov, img) {
  return window.KPGZoom ? KPGZoom.attach({ stage: ov.querySelector(".stage"), img: img, host: ov, isActive: function () { return ov.classList.contains("max"); } }) : null;
}
function openPlain(items, start) {
  var idx = start, X0 = null, img = h("img", { alt: "" }), cnt = h("span"), ov, Z = null;
  function show(n) {
    idx = (n + items.length) % items.length; var it = items[idx]; cnt.textContent = it.label + "  (" + (idx + 1) + " / " + items.length + ")"; img.removeAttribute("src"); img.dataset.k = idx; img.dataset.id = it.id || ""; img.dataset.hid = ""; if (Z) Z.reset();
    if (it.id) { setImg(img, it.id, 800); var hi = new Image(); hi.onload = function () { if (img.dataset.k == idx) img.src = hi.src; }; hi.src = "https://lh3.googleusercontent.com/d/" + it.id + "=w1800"; }
  }
  function onKey(e) { if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowRight") { show(idx + 1); e.preventDefault(); } else if (e.key === "ArrowLeft") { show(idx - 1); e.preventDefault(); }
    else if (e.key === "Escape") { if (ov.classList.contains("max")) { ov.classList.remove("max"); if (Z) Z.reset(); } else close(); e.preventDefault(); } }
  document.addEventListener("keydown", onKey);
  function close() { document.removeEventListener("keydown", onKey); ov.remove(); document.body.style.overflow = ""; }
  var dn = null, mv = false;
  ov = h("div", { class: "sc-view", style: "--rh:0px", onpointerdown: function (e) { if (e.target.closest("button")) return; X0 = e.clientX; }, onpointerup: function (e) {
    if (X0 === null) return; var dx = e.clientX - X0; X0 = null; if (Math.abs(dx) > 50 && !(Z && Z.busy())) show(idx + (dx < 0 ? 1 : -1)); } },
    h("div", { class: "top" }, cnt, h("button", { "aria-label": "閉じる", text: "✕", onclick: close })), h("div", { class: "stage" }, img),
    h("button", { class: "nv l", "aria-label": "前へ", text: "‹", onclick: function () { show(idx - 1); } }), h("button", { class: "nv r", "aria-label": "次へ", text: "›", onclick: function () { show(idx + 1); } }));
  Z = attachZoom(ov, img);
  var stg = ov.querySelector(".stage");
  stg.addEventListener("pointerdown", function (e) { dn = e.clientX; mv = false; });
  stg.addEventListener("pointermove", function (e) { if (dn !== null && Math.abs(e.clientX - dn) > 10) mv = true; });
  stg.addEventListener("click", function () { if (mv || (Z && Z.moved())) { mv = false; return; } if (!ov.classList.toggle("max") && Z) Z.reset(); });
  document.body.appendChild(ov); document.body.style.overflow = "hidden"; show(idx);
}
function toast(msg, ms) { var t = h("div", { class: "sc-toast", text: msg }); document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 3200); }
function dialog(title, body, buttons) {
  var ov = h("div", { class: "sc-ov" }), box = h("div", { class: "sc-dlg" }, h("h3", { text: title }), typeof body === "string" ? h("p", { text: body }) : body,
    h("div", { class: "sc-row end" }, buttons.map(function (b) { return h("button", { class: "sc-btn" + (b.primary ? " primary" : ""), text: b.label, onclick: function () { ov.remove(); b.fn && b.fn(); } }); })));
  function dk(e) { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); gone(); } else if (e.key === "Enter") { var pb = box.querySelector(".sc-btn.primary"); if (pb) { e.preventDefault(); e.stopImmediatePropagation(); pb.click(); } } }
  function gone() { document.removeEventListener("keydown", dk, true); ov.remove(); }
  document.addEventListener("keydown", dk, true);
  box.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".sc-btn")) document.removeEventListener("keydown", dk, true); });
  ov.appendChild(box); document.body.appendChild(ov); return ov;
}

/* ---------- style ---------- */
var css = document.createElement("style");
css.textContent =
"body.sc header.top,body.sc .bar,body.sc main,body.sc footer,body.sc #lb{display:none!important}" +
"#sc{font-family:var(--sans);color:var(--ink);min-height:100vh;padding-bottom:120px}" +
".sc-head{text-align:center;padding:30px 16px 14px}.sc-head .y{font:11px/1 var(--sans);letter-spacing:.5em;color:var(--mute);padding-left:.5em}" +
".sc-head h1{font:400 clamp(20px,5vw,34px)/1.2 var(--serif);letter-spacing:.2em;margin:12px 0 8px;padding-left:.2em}.sc-head .who{font-size:13px;letter-spacing:.12em;color:#444}" +
".sc-tabs{display:flex;gap:8px;padding:0 12px;border-top:1px solid var(--ink);border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff;z-index:20}" +
".sc-tab{flex:1;appearance:none;background:none;border:0;border-top:3px solid #a3182a;margin-top:-1px;cursor:pointer;padding:12px 6px;font:11px/1.4 var(--sans);letter-spacing:.14em;color:#555}" +
".sc-tab[aria-selected=true]{background:#a3182a;color:#fff}.sc-tab small{display:block;font-size:10px;letter-spacing:.06em;margin-top:4px}" +
".sc-tabs.admin .sc-tab{flex:none;padding:12px 16px}" +
".sc-guide{max-width:760px;margin:18px auto 6px;padding:0 16px;font-size:13px;line-height:1.8;color:#333}" +
".sc-grid{display:grid;grid-template-columns:repeat(var(--sc-cols,2),minmax(0,1fr));gap:10px;padding:12px;max-width:1500px;margin:0 auto;align-items:start}" +
".sc-work{position:relative;cursor:pointer;background:#fff}.sc-work .ph{display:block;background:#f3f3f3;aspect-ratio:4/5}.sc-work .ph.ld{aspect-ratio:auto;background:none}.sc-work img{display:block;width:100%;height:auto}" +
".sc-work .no{font:600 15px/1 var(--serif);letter-spacing:.12em;color:#a3182a;padding:9px 0 4px}" +
".sc-badge{position:absolute;top:8px;left:8px;min-width:34px;height:34px;border-radius:17px;background:#a3182a;color:#fff;font:700 16px/34px var(--sans);text-align:center;padding:0 8px;box-shadow:0 1px 6px rgba(0,0,0,.4)}.sc-badge small{font-size:10px;font-weight:400;margin-left:3px}" +
".sc-start{max-width:760px;margin:14px auto 4px;padding:16px 14px;background:#fbeff1;border:2px solid #a3182a;text-align:center}.sc-start p{margin:0 0 12px;font:13px/1.6 var(--sans);color:#333}.sc-btn.big{width:100%;font-size:18px;font-weight:700;padding:17px 12px;letter-spacing:.12em;box-shadow:0 2px 10px rgba(163,24,42,.35)}.sc-bar .sc-btn.big{box-shadow:none}.sc-work .sc-sub{font:11px/1.3 var(--sans);color:#777;padding:0 0 8px}.sc-work.on{outline:3px solid #a3182a;outline-offset:-3px}" +
".sc-bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--ink);padding:8px 10px calc(8px + env(safe-area-inset-bottom));z-index:30;display:flex;gap:8px;align-items:center}" +
".sc-slots{flex:1;display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}.sc-slot{flex:none;min-width:46px;border:1px solid #ccc;text-align:center;padding:4px 2px;font:11px/1.2 var(--sans);color:#999}.sc-slot b{display:block;font:600 14px/1.3 var(--serif);color:#999}.sc-slot.f{border-color:#a3182a;color:#a3182a}.sc-slot.f b{color:#a3182a}" +
".sc-btn{appearance:none;border:1px solid var(--ink);background:#fff;color:var(--ink);padding:12px 16px;font:13px/1 var(--sans);letter-spacing:.1em;cursor:pointer}.sc-btn.primary{background:#a3182a;border-color:#a3182a;color:#fff}.sc-btn[disabled]{opacity:.35;cursor:default}.sc-btn.sm{padding:7px 10px;font-size:12px}" +
".sc-save{position:fixed;top:8px;right:10px;font-size:11px;color:#777;letter-spacing:.1em;z-index:40;background:rgba(255,255,255,.9);padding:3px 6px}" +
".sc-view{position:fixed;inset:0;background:#000;z-index:100;touch-action:none;user-select:none;-webkit-user-select:none;color:#fff}.sc-view .stage{position:absolute;inset:72px 0 var(--rh,150px) 0;display:flex;align-items:center;justify-content:center;overflow:hidden}" +
".sc-view.max .stage{inset:0}.sc-view.max .sc-rank{display:none!important}.sc-view.max .top,.sc-view.max .nv{display:none}.sc-view img{cursor:zoom-in;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;transition:transform .2s}.sc-view .top{z-index:5;position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font:600 20px/1 var(--serif);letter-spacing:.14em}" +
".sc-view .top button,.sc-view .nv{appearance:none;background:none;border:0;color:#fff;font-size:24px;cursor:pointer;padding:10px}.sc-view .nv{z-index:5;position:absolute;top:40%;font-size:30px;opacity:.7}.sc-view .nv.l{left:0}.sc-view .nv.r{right:0}" +
".sc-rank{z-index:5;position:absolute;left:0;right:0;bottom:0;height:var(--rh,150px);background:#111;padding:10px 8px calc(10px + env(safe-area-inset-bottom));text-align:center}.sc-rank p{font-size:12px;letter-spacing:.1em;color:#ccc;margin-bottom:8px}" +
".sc-rank .rr{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;max-width:640px;margin:0 auto}.sc-rb{appearance:none;border:1px solid #666;background:#000;color:#fff;padding:7px 0;font:600 15px/1.1 var(--sans);cursor:pointer}.sc-rb small{display:block;font:10px/1.4 var(--sans);color:#f6d98f;margin-top:2px}.sc-rb.cur{background:#a3182a;border-color:#a3182a}.sc-rb.cur small{color:#fff}.sc-rb.used{background:#2a1215;border-color:#a3182a;border-style:dashed}.sc-rb.used small{color:#ff9aa6;font-size:10px;white-space:nowrap}.sc-undo{display:block;margin:8px auto 0;background:none;border:1px solid #888;color:#fff;padding:7px 14px;font-size:12px;cursor:pointer}" +
".sc-rank .clr{margin-top:8px;font-size:12px;color:#ccc;background:none;border:1px solid #555;padding:6px 12px;cursor:pointer}" +
".sc-cols{display:flex;align-items:center;justify-content:flex-end;gap:4px;max-width:1500px;margin:6px auto 0;padding:0 12px}.sc-cols span{font:10px/1 var(--sans);letter-spacing:.2em;color:#8a8a8a;margin-right:8px}.sc-cols button{appearance:none;background:none;border:1px solid transparent;width:34px;height:34px;cursor:pointer;font:13px/1 var(--sans);color:#8a8a8a}.sc-cols button[aria-pressed=true]{color:#111;border-color:#111}" +
".sc-star{position:absolute;top:8px;right:8px;background:#b7791f;color:#fff;font:700 12px/1 var(--sans);padding:6px 8px;box-shadow:0 1px 6px rgba(0,0,0,.4)}.sc-awardbar{max-width:760px;margin:10px auto 0;padding:10px 14px;border:1px solid #b7791f;background:#fff8e8;font-size:13px;line-height:1.7;color:#5b4310}.sc-award{display:block;width:92%;max-width:420px;margin:0 auto 8px;appearance:none;border:2px solid #f6d98f;background:#b7791f;color:#fff;padding:12px 14px;font:700 15px/1.2 var(--sans);letter-spacing:.06em;cursor:pointer}.sc-award.on{background:#fff;color:#8a5a00;border-color:#b7791f}.sc-award[disabled]{opacity:.6}.sc-sp{border:1px solid #b7791f;background:#fff8e8;padding:12px 14px;margin:14px 0}.sc-sp h2{margin-top:0}" +
".sc-list{max-width:760px;margin:0 auto;padding:8px 14px}.sc-li{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}.sc-li .rk{width:64px;font:600 22px/1.1 var(--serif);color:#a3182a}.sc-li .rk small{display:block;font:11px/1.3 var(--sans);color:#777}" +
".sc-li img{width:56px;height:70px;object-fit:contain;background:#f3f3f3}.sc-li .nm{flex:1;font:600 16px/1 var(--serif);letter-spacing:.12em}.sc-li .ct button{margin-left:4px}" +
".sc-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.sc-row.end{justify-content:flex-end;margin-top:16px}.sc-center{text-align:center;padding:40px 18px}.sc-done h2{font:400 24px/1.4 var(--serif);letter-spacing:.2em;margin-bottom:14px}" +
".sc-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px}.sc-dlg{background:#fff;max-width:460px;width:100%;padding:22px}.sc-dlg h3{font:600 18px/1.4 var(--serif);margin-bottom:10px}.sc-dlg p{font-size:14px;line-height:1.8}" +
".sc-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#111;color:#fff;padding:10px 16px;font-size:13px;z-index:300;max-width:90%}" +
".sc-wrap{max-width:1100px;margin:0 auto;padding:14px 14px 60px}.sc-wrap h2{font:600 17px/1.4 var(--serif);letter-spacing:.12em;margin:22px 0 8px}" +
"table.sc-t{border-collapse:collapse;width:100%;font-size:13px}table.sc-t th,table.sc-t td{border:1px solid var(--line);padding:7px 8px;text-align:center}table.sc-t th{background:#f6f6f6;font-weight:600}table.sc-t td.l{text-align:left}" +
".sc-chip{display:inline-block;padding:3px 8px;font-size:12px;border:1px solid #ccc;color:#666}.sc-chip.ok{background:#1b6b3a;border-color:#1b6b3a;color:#fff}.sc-chip.dr{border-color:#b7791f;color:#b7791f}" +
"tr.tie td{background:#fff4d6}tr.top3 td:first-child{font-weight:700;color:#a3182a}.sc-in{border:1px solid #bbb;padding:7px 8px;font:14px var(--sans);width:100%}.sc-in.s{width:70px;text-align:center}.sc-note{font-size:12px;color:#666;line-height:1.7;margin:6px 0}" +
".sc-url{font:12px/1.4 monospace;word-break:break-all;color:#555}@media (max-width:640px){table.sc-t{font-size:12px}.sc-li .rk{width:54px}}";
document.head.appendChild(css);

/* 古い画面を開いたままのとき(スマホのタブを開きっぱなしなど)は、新しい版があれば自動で読み込み直す */
function checkBuild() {
  fetch("scoring.js?x=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
    var m = /var BUILD = "([0-9a-z]+)"/.exec(t); if (m && m[1] !== BUILD) location.reload();
  }).catch(function () {});
}
document.addEventListener("visibilitychange", function () { if (!document.hidden) checkBuild(); });
function boot() {
  checkBuild();
  document.body.classList.add("sc"); document.documentElement.style.scrollBehavior = "auto";
  $app = h("div", { id: "sc" }); document.body.appendChild($app);
  if (!CFG.endpoint) { $app.appendChild(h("div", { class: "sc-center", text: "採点システムは準備中です。" })); return; }
  $app.appendChild(h("div", { class: "sc-center", text: "読み込み中…" }));
  (MODE === "judge" ? judgeMain : adminMain)();
}

/* =====================================================================
 *  審査員画面
 * ===================================================================== */
function judgeMain() {
  var S = { data: null, year: "", cur: 0, cols: 0, slots: {}, hist: {}, mode: "browse", view: "grid", saveT: null, saveMsg: "" };
  function lsKey(d) { return "kpgj:" + TOKEN.slice(0, 12) + ":" + S.year + ":" + d; }
  api("judge.get").then(function (r) {
    if (!r.ok) { $app.innerHTML = ""; $app.appendChild(h("div", { class: "sc-center", text: errText(r) })); return; }
    S.data = r; S.year = r.year;
    r.depts.forEach(function (d) {
      var s = []; for (var i = 0; i < d.points.length; i++) s.push(d.picks[i] || 0);
      if (d.status !== "submitted" && !s.some(Boolean)) { try { var l = JSON.parse(localStorage.getItem(lsKey(d.id)) || "null"); /* 下書きは「リセット番号」が今と同じときだけ復元する(管理者がデータを消した後は、端末の古い下書きを捨てる) */ if (l && l.rv === String(r.resetNo || "0") && l.s && l.s.length === s.length) s = l.s; else localStorage.removeItem(lsKey(d.id)); } catch (e) {} }
      S.slots[d.id] = s;
    });
    /* すでに採点を始めている(または提出済みの)ときは、最初から採点画面を開く */
    if (r.depts.some(function (d) { return d.status !== "none" || S.slots[d.id].some(Boolean); }) || r.special) S.mode = "score";
    render();
  }).catch(function () { $app.innerHTML = ""; $app.appendChild(h("div", { class: "sc-center", text: "通信に失敗しました。電波の良い場所で再読み込みしてください。" })); });

  function dept() { return S.data.depts[S.cur]; }
  function slots() { return S.slots[dept().id]; }
  function locked() { return dept().status === "submitted"; }
  function count() { return slots().filter(Boolean).length; }
  function setSaveMsg(m) { S.saveMsg = m; var e = document.getElementById("sc-save"); if (e) e.textContent = m; }
  function changed() {
    var d = dept(); try { localStorage.setItem(lsKey(d.id), JSON.stringify({ rv: String(S.data.resetNo || "0"), s: slots() })); } catch (e) {}
    setSaveMsg("保存中…"); clearTimeout(S.saveT);
    S.saveT = setTimeout(function () { save(d, true); }, 700);
  }
  function save(d, quiet) {
    return api("judge.save", { dept: d.id, picks: S.slots[d.id].slice() }).then(function (r) {
      if (r.ok) { d.status = "draft"; setSaveMsg("一時保存しました ✓"); } else { setSaveMsg("保存できていません"); if (!quiet) toast(errText(r)); }
      return r;
    }).catch(function () { setSaveMsg("保存できていません(通信エラー)"); return { ok: false }; });
  }
  function snap() { var k = dept().id; (S.hist[k] = S.hist[k] || []).push(slots().slice()); if (S.hist[k].length > 40) S.hist[k].shift(); }
  function canUndo() { return !locked() && (S.hist[dept().id] || []).length > 0; }
  function undo(cb) { var h_ = S.hist[dept().id]; if (!h_ || !h_.length) return; S.slots[dept().id] = h_.pop(); changed(); toast("直前の操作を元に戻しました"); cb && cb(); }
  function doAssign(no, rank) { snap(); var s = slots(); for (var i = 0; i < s.length; i++) if (s[i] === no) s[i] = 0; if (rank > 0) s[rank - 1] = no; changed(); }
  function assign(no, rank, cb) { /* rank: 1-based、0=解除。すでに他の作品がその順位のときは確認を出す */
    var s = slots(), other = rank > 0 ? s[rank - 1] : 0;
    if (other && other !== no) {
      dialog("順位の入れ替え", "No. " + pad(other) + " が現在 " + rank + "位 です。この写真(No. " + pad(no) + ")を " + rank + "位 にすると、No. " + pad(other) + " は「未選択」になります。入れ替えますか?(あとで「元に戻す」で戻せます)",
        [{ label: "やめる" }, { label: "入れ替える", primary: true, fn: function () { doAssign(no, rank); cb && cb(); } }]);
      return;
    }
    doAssign(no, rank); cb && cb();
  }
  function rankOf(no) { return slots().indexOf(no) + 1; }
  function awardName() { return S.data.award || ""; }
  function allSubmitted() { return S.data.depts.every(function (x) { return x.status === "submitted"; }); }
  /* 特別賞は、2部門の採点を提出した後に選ぶ */
  function awardAvail() { return !!awardName() && allSubmitted(); }
  function spLocked() { return !!S.data.awardLocked || !!S.data.specialSubmitted; }
  function spIs(dId, no) { var sp = S.data.special; return !!(sp && sp.dept === dId && sp.no === no); }
  function spDeptName() { var sp = S.data.special, n = ""; if (sp) S.data.depts.forEach(function (x) { if (x.id === sp.dept) n = x.name; }); return n; }
  function setSpecial(dId, no) {
    var prev = S.data.special; S.data.special = no ? { dept: dId, no: no } : null;
    return api("judge.special", { dept: dId, no: no }).then(function (r) { if (!r.ok) { S.data.special = prev; toast(errText(r), 5000); } return r; })
      .catch(function () { S.data.special = prev; toast("通信に失敗しました。", 4000); return { ok: false }; });
  }
  function submitSpecial() {
    dialog("特別賞の提出", awardName() + "として " + spDeptName() + " No. " + pad(S.data.special.no) + " を提出します。提出後は変更できません(変更には管理者の修正が必要です)。よろしいですか?", [{ label: "戻る" }, { label: "提出する", primary: true, fn: function () {
      toast("提出しています…", 6000); api("judge.special.submit").then(function (r) { if (r.ok) { S.data.specialSubmitted = true; toast(awardName() + "を提出しました"); render(); } else toast(errText(r), 5000); }).catch(function () { toast("通信に失敗しました。", 4000); }); } }]);
  }
  function awardNote(B) { if (!awardName()) return null;
    var sp = S.data.special, box = h("div", { class: "sc-awardbar" }, h("b", { text: "★ " + awardName() }), "(2部門の全作品から1作品)", h("br"));
    if (S.data.specialSubmitted) box.appendChild(h("span", {}, "提出済み: " + spDeptName() + " No. " + pad(sp.no) + "(変更できません。変更が必要な場合は管理者に連絡してください)"));
    else if (S.data.awardLocked) box.appendChild(h("span", {}, "特別賞は確定されたため、変更できません。"));
    else if (!allSubmitted()) box.appendChild(h("span", {}, "2部門の採点を提出すると、続けてこの賞を選べます。まずは採点を進めてください。"));
    else if (S.view === "special") box.appendChild(h("span", {}, "1位〜8位に選んだ作品の中から、1つ選んでください。"));
    else if (sp) { box.appendChild(h("span", {}, "選択中(未提出): " + spDeptName() + " No. " + pad(sp.no) + " 。")); box.appendChild(h("br")); box.appendChild(h("button", { class: "sc-award on", text: awardName() + "を選び直す・提出する →", onclick: function () { S.view = "special"; render(); window.scrollTo(0, 0); } })); }
    else { box.appendChild(h("span", {}, "1位〜8位に選んだ作品(最大16点)の中から、1つ選びます。")); box.appendChild(h("br")); box.appendChild(h("button", { class: "sc-award", text: "★ " + awardName() + "を選ぶ →", onclick: function () { S.view = "special"; render(); window.scrollTo(0, 0); } })); }
    return box; }
  function statusChip(d) { return d.status === "submitted" ? "提出済み" : (S.slots[d.id].some(Boolean) ? S.slots[d.id].filter(Boolean).length + "/" + d.points.length + " 選択中" : "未採点"); }

  function render() {
    $app.innerHTML = "";
    var d = dept();
    $app.appendChild(h("div", { class: "sc-head" }, h("div", { class: "y", text: S.year }), h("h1", { text: "KINGDOM PHOTO CONTEST" }), h("div", { class: "who", text: S.data.judge.name + " 審査員" })));
    $app.appendChild(h("div", { class: "sc-tabs" }, S.data.depts.map(function (x, i) {
      return h("button", { class: "sc-tab", "aria-selected": i === S.cur ? "true" : "false", onclick: function () { S.cur = i; S.view = "grid"; render(); window.scrollTo(0, 0); } },
        h("span", { text: (x.name) }), h("small", { text: statusChip(x) }));
    })));
    $app.appendChild(h("div", { id: "sc-save", class: "sc-save", text: S.saveMsg }));
    if (S.view === "done") return renderDone();
    if (S.view === "review") return renderReview();
    if (S.view === "special" && awardAvail()) return renderSpecial();
    renderGrid();
  }
  function renderGrid() {
    var d = dept(), L = d.points.length, B = S.mode === "browse";
    var an = awardNote(B); if (an) $app.appendChild(an);
    var startLabel = locked() ? "提出内容を見る →" : (S.data.depts.some(function (x) { return S.slots[x.id].some(Boolean); }) ? "採点を続ける →" : "採点をはじめる →");
    function startScoring() { S.mode = "score"; render(); window.scrollTo(0, 0); }
    if (B) $app.appendChild(h("div", { class: "sc-start" }, h("p", { text: "まず写真をご覧ください。順位をつけるときは、次のボタンを押します。" }), h("button", { class: "sc-btn primary big", text: startLabel, onclick: startScoring })));
    $app.appendChild(h("div", { class: "sc-guide" }, B ? "写真を見る画面です(通常のギャラリーと同じ見え方です)。採点するときは、「採点をはじめる」を押してください。" : locked() ? "この部門は提出済みです。選んだ順位は次のとおりです(変更できません)。" :
      "写真をタップして拡大し、順位(1位〜" + L + "位)を選んでください。選んだ内容は自動で保存されます。"));
    var mob = window.matchMedia("(max-width:640px)").matches, maxc = mob ? 3 : 6;
    if (!S.cols) { var sv = 0; try { sv = +localStorage.getItem("kpg-cols" + (mob ? "-m" : "")); } catch (e) {} S.cols = sv >= 1 && sv <= maxc ? sv : (mob ? 2 : 4); }
    if (S.cols > maxc) S.cols = maxc;
    var cb = h("div", { class: "sc-cols", "aria-label": "列数" }, h("span", { text: "COLUMNS" }));
    for (var cn = 1; cn <= maxc; cn++) (function (cn) { cb.appendChild(h("button", { "aria-label": cn + "列", "aria-pressed": S.cols === cn ? "true" : "false", text: cn, onclick: function () {
      S.cols = cn; try { localStorage.setItem("kpg-cols" + (mob ? "-m" : ""), cn); } catch (e) {} var y = window.scrollY; render(); window.scrollTo(0, y); } })); })(cn);
    $app.appendChild(cb);
    var grid = h("div", { class: "sc-grid", style: "--sc-cols:" + S.cols });
    for (var no = 1; no <= d.count; no++) (function (no) {
      var id = photoId(S.year, d.id, no), r = rankOf(no), img = h("img", { alt: "No. " + pad(no), loading: "lazy" }), ph = h("span", { class: "ph" }, img);
      img.addEventListener("load", function () { ph.classList.add("ld"); });
      if (id) setImg(img, id, S.cols <= 1 ? 1000 : (S.cols >= 5 ? 400 : 700));
      grid.appendChild(h("div", { class: "sc-work" + (!B && r ? " on" : ""), onclick: function () { openViewer(no, B); } },
        ph, !B && spIs(d.id, no) ? h("span", { class: "sc-star", text: "★" + awardName() }) : null, !B && r ? h("span", { class: "sc-badge" }, r + "位", h("small", { text: d.points[r - 1] + "点" })) : null, h("div", { class: "no", text: "No. " + pad(no) })));
    })(no);
    $app.appendChild(grid);
    if (B) { $app.appendChild(h("div", { class: "sc-bar" }, h("button", { class: "sc-btn primary big", style: "flex:1", text: startLabel, onclick: startScoring }))); return; }
    var s = slots(), bar = h("div", { class: "sc-bar" }, h("div", { class: "sc-slots" }, s.map(function (no, i) {
      return h("div", { class: "sc-slot" + (no ? " f" : "") }, h("b", { text: no ? pad(no) : "—" }), (i + 1) + "位");
    })), h("button", { class: "sc-btn primary", text: locked() ? "結果を見る" : (count() === L ? "確認して提出" : "確認(" + count() + "/" + L + ")"), onclick: function () { S.view = "review"; render(); window.scrollTo(0, 0); } }));
    $app.appendChild(bar);
  }
  /* 特別賞の選択画面: 本人が1位〜8位に選んだ作品(最大16点)だけが候補 */
  function renderSpecial() {
    var an = awardNote(); if (an) $app.appendChild(an);
    var lk = spLocked(), grid = h("div", { class: "sc-grid", style: "--sc-cols:" + (window.matchMedia("(max-width:640px)").matches ? 2 : 4) });
    var items = []; S.data.depts.forEach(function (d) { S.slots[d.id].forEach(function (no, i) { if (no) items.push({ d: d, no: no, rank: i + 1 }); }); });
    items.forEach(function (it) {
      var d = it.d, no = it.no, i = it.rank - 1;
      {
        var id = photoId(S.year, d.id, no), img = h("img", { alt: "No. " + pad(no), loading: "lazy" }), ph = h("span", { class: "ph" }, img), on = spIs(d.id, no);
        img.addEventListener("load", function () { ph.classList.add("ld"); });
        if (id) setImg(img, id, 700);
        grid.appendChild(h("div", { class: "sc-work" + (on ? " on" : ""), onclick: function () { openSpecialViewer(items, items.indexOf(it)); } },
          ph, on ? h("span", { class: "sc-star", text: "★" + awardName() }) : null,
          h("span", { class: "sc-badge" }, (i + 1) + "位", h("small", { text: d.points[i] + "点" })),
          h("div", { class: "no", text: "No. " + pad(no) }), h("div", { class: "sc-sub", text: d.name })));
      }
    });
    $app.appendChild(grid);
    var sp = S.data.special;
    $app.appendChild(h("div", { class: "sc-bar" }, h("button", { class: "sc-btn", text: "← 戻る", onclick: function () { S.view = "grid"; render(); window.scrollTo(0, 0); } }),
      lk ? null : h("button", { class: "sc-btn primary", style: "flex:1", disabled: !sp, text: sp ? "★" + awardName() + "を提出する" : "作品を選んでください", onclick: submitSpecial })));
  }
  /* 写真をクリック: 1枚表示 ⇔ 画面いっぱいの最大表示(順位パネルを隠す)。スワイプ後のクリックは無視する */
  function bindMax(ov, img, Z) {
    var dn = null, mv = false;
    var stg = ov.querySelector(".stage"); /* ポインターが捕捉されるため、クリックは写真ではなく表示領域(stage)で受ける */
    stg.addEventListener("pointerdown", function (e) { dn = e.clientX; mv = false; });
    stg.addEventListener("pointermove", function (e) { if (dn !== null && Math.abs(e.clientX - dn) > 10) mv = true; });
    stg.addEventListener("click", function () { if (mv || (Z && Z.moved())) { mv = false; return; } var on = ov.classList.toggle("max"); if (!on && Z) Z.reset(); img.style.cursor = on ? "zoom-out" : "zoom-in"; });
  }
  /* 特別賞の候補(順位をつけた作品)を拡大して見る。ここに「選ぶ」ボタンを置く */
  function openSpecialViewer(items, start) {
    var idx = start, X0 = null, img = h("img", { alt: "" }), cnt = h("span"), box = h("div", { class: "sc-rank" }), ov, Z = null;
    function show(n) {
      idx = (n + items.length) % items.length; var it = items[idx];
      cnt.textContent = (idx + 1) + " / " + items.length + "  ·  " + it.d.name + " No. " + pad(it.no);
      var id = photoId(S.year, it.d.id, it.no); img.removeAttribute("src"); img.dataset.k = idx; img.dataset.id = id || ""; img.dataset.hid = ""; if (Z) Z.reset();
      if (id) { setImg(img, id, 800); var hi = new Image(); hi.onload = function () { if (img.dataset.k == idx) img.src = hi.src; }; hi.src = "https://lh3.googleusercontent.com/d/" + id + "=w1800"; }
      draw();
    }
    function draw() {
      var it = items[idx], on = spIs(it.d.id, it.no); box.innerHTML = "";
      box.appendChild(h("p", { text: it.d.name + " No. " + pad(it.no) + "(" + it.rank + "位・" + it.d.points[it.rank - 1] + "点)" }));
      box.appendChild(h("button", { class: "sc-award" + (on ? " on" : ""), disabled: spLocked(), text: spLocked() ? "★" + awardName() + "は提出済み(または確定済み)のため変更できません" : (on ? "★ " + awardName() + " に選択中(押すと解除)" : "★ " + awardName() + "に選ぶ"),
        onclick: function () { var pr = setSpecial(it.d.id, on ? 0 : it.no); draw(); pr.then(draw); } }));
    }
    function onKey(e) { if (document.querySelector(".sc-ov") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight") { show(idx + 1); e.preventDefault(); } else if (e.key === "ArrowLeft") { show(idx - 1); e.preventDefault(); }
      else if (e.key === "Escape") { if (ov.classList.contains("max")) { ov.classList.remove("max"); if (Z) Z.reset(); } else close(); e.preventDefault(); } }
    document.addEventListener("keydown", onKey);
    function close() { document.removeEventListener("keydown", onKey); ov.remove(); document.body.style.overflow = ""; render(); }
    ov = h("div", { class: "sc-view", style: "--rh:150px", onpointerdown: function (e) { if (e.target.closest("button")) return; X0 = e.clientX; }, onpointerup: function (e) {
      if (X0 === null) return; var dx = e.clientX - X0; X0 = null; if (Math.abs(dx) > 50 && !(Z && Z.busy())) show(idx + (dx < 0 ? 1 : -1)); } },
      h("div", { class: "top" }, cnt, h("button", { "aria-label": "閉じる", text: "✕", onclick: close })), h("div", { class: "stage" }, img),
      h("button", { class: "nv l", "aria-label": "前へ", text: "‹", onclick: function () { show(idx - 1); } }), h("button", { class: "nv r", "aria-label": "次へ", text: "›", onclick: function () { show(idx + 1); } }), box);
    Z = attachZoom(ov, img); bindMax(ov, img, Z); document.body.appendChild(ov); document.body.style.overflow = "hidden"; show(idx);
  }
  function openViewer(start, browse) {
    var d = dept(), L = d.points.length, no = start, X0 = null, Z = null;
    var img = h("img", { alt: "" }), cnt = h("span"), rankBox = h("div", { class: "sc-rank" }), ov;
    function show(n) {
      no = (n - 1 + d.count) % d.count + 1; cnt.textContent = "No. " + pad(no) + "  / " + pad(d.count);
      var id = photoId(S.year, d.id, no); img.removeAttribute("src"); img.dataset.id = id || ""; img.dataset.hid = ""; if (Z) Z.reset(); if (id) { setImg(img, id, 800); var hi = new Image(); hi.onload = function () { if (img.dataset.no == no) img.src = hi.src; }; hi.src = "https://lh3.googleusercontent.com/d/" + id + "=w1800"; }
      img.dataset.no = no; drawRank();
    }
    function drawRank() {
      rankBox.innerHTML = "";
      if (browse) { ov && ov.style.setProperty("--rh", "0px"); rankBox.style.display = "none"; return; }
      ov && ov.style.setProperty("--rh", "230px");
      if (false) { var on = spIs(d.id, no); rankBox.appendChild(h("button", { class: "sc-award" + (on ? " on" : ""), disabled: spLocked(), text: spLocked() ? "★" + awardName() + "は提出済み(または確定済み)のため変更できません" : (on ? "★ " + awardName() + " に選択中(押すと解除)" : "★ " + awardName() + "に選ぶ" + (S.data.special && !on ? "(いまの選択は変更されます)" : "")),
        onclick: function () { var pr = setSpecial(d.id, on ? 0 : no); drawRank(); /* 押した瞬間に画面を切り替える(サーバーの返事は待たない。失敗したら元に戻す) */ pr.then(function () { drawRank(); }); } })); }
      if (locked()) { rankBox.appendChild(h("p", { text: "提出済みのため、順位は変更できません。" + (rankOf(no) ? "(この作品:" + rankOf(no) + "位)" : "") })); return; }
      var cur = rankOf(no), s = slots();
      rankBox.appendChild(h("p", { text: cur ? "No. " + pad(no) + " は " + cur + "位 です。変更するには別の順位を選んでください。" : "No. " + pad(no) + " に付ける順位を選んでください。" }));
      var rr = h("div", { class: "rr" }); for (var i = 1; i <= L; i++) (function (i) {
        var used = s[i - 1] && s[i - 1] !== no;
        rr.appendChild(h("button", { class: "sc-rb" + (cur === i ? " cur" : "") + (used ? " used" : ""), onclick: function () { assign(no, cur === i ? 0 : i, drawRank); } }, i + "位", h("small", { text: used ? "No." + pad(s[i - 1]) : d.points[i - 1] + "点" })));
      })(i);
      rankBox.appendChild(rr);
      if (cur) rankBox.appendChild(h("button", { class: "clr", text: "この作品の順位を外す", onclick: function () { assign(no, 0, drawRank); } }));
      if (canUndo()) rankBox.appendChild(h("button", { class: "sc-undo", text: "↩ 直前の操作を元に戻す", onclick: function () { undo(drawRank); } }));
    }
    function onKey(e) {
      if (document.querySelector(".sc-ov")) return; /* 確認ダイアログが出ているときは何もしない */
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key;
      if (k === "ArrowRight") { show(no + 1); e.preventDefault(); }
      else if (k === "ArrowLeft") { show(no - 1); e.preventDefault(); }
      else if (k === "Escape") { if (ov.classList.contains("max")) { ov.classList.remove("max"); if (Z) Z.reset(); } else close(); e.preventDefault(); }
      else if (!browse && !locked() && /^[1-9]$/.test(k) && +k <= L) { /* 数字キー: 順位を付ける(すでに同じ順位ならそのまま。別の写真に付いている順位は確認が出る) */
        if (rankOf(no) !== +k) assign(no, +k, drawRank); e.preventDefault(); }
    }
    document.addEventListener("keydown", onKey);
    function close() { document.removeEventListener("keydown", onKey); ov.remove(); document.body.style.overflow = ""; render(); }
    ov = h("div", { class: "sc-view", onpointerdown: function (e) { if (e.target.closest("button")) return; X0 = e.clientX; }, onpointerup: function (e) {
      if (X0 === null) return; var dx = e.clientX - X0; X0 = null; if (Math.abs(dx) > 50 && !(Z && Z.busy())) show(no + (dx < 0 ? 1 : -1)); } },
      h("div", { class: "top" }, cnt, h("button", { "aria-label": "閉じる", text: "✕", onclick: close })), h("div", { class: "stage" }, img),
      h("button", { class: "nv l", "aria-label": "前へ", text: "‹", onclick: function () { show(no - 1); } }), h("button", { class: "nv r", "aria-label": "次へ", text: "›", onclick: function () { show(no + 1); } }), rankBox);
    Z = attachZoom(ov, img); bindMax(ov, img, Z); document.body.appendChild(ov); document.body.style.overflow = "hidden"; show(no);
  }
  function renderReview() {
    var d = dept(), L = d.points.length, s = slots(), an = awardNote(); if (an) $app.appendChild(an);
    $app.appendChild(h("div", { class: "sc-guide" }, locked() ? "提出済みの内容です。" : "順位の入れ替えは ↑↓ で行います。内容を確認し、よろしければ「提出する」を押してください。"));
    var list = h("div", { class: "sc-list" });
    s.forEach(function (no, i) {
      var img = h("img", { alt: "", style: "cursor:zoom-in", onclick: function () { var its = []; s.forEach(function (n2, k) { if (n2) its.push({ label: (k + 1) + "位  No. " + pad(n2), id: photoId(S.year, d.id, n2), no: n2 }); }); openPlain(its, its.map(function (x) { return x.no; }).indexOf(no)); } }); if (no) setImg(img, photoId(S.year, d.id, no), 300);
      list.appendChild(h("div", { class: "sc-li" }, h("div", { class: "rk" }, (i + 1) + "位", h("small", { text: d.points[i] + "点" })),
        no ? img : h("div", { style: "width:56px" }), h("div", { class: "nm", text: no ? "No. " + pad(no) : "未選択" }),
        locked() ? null : h("div", { class: "ct" }, no ? [
          h("button", { class: "sc-btn sm", text: "↑", disabled: i === 0, onclick: function () { snap(); var t = s[i - 1]; s[i - 1] = s[i]; s[i] = t; changed(); render(); } }),
          h("button", { class: "sc-btn sm", text: "↓", disabled: i === L - 1, onclick: function () { snap(); var t = s[i + 1]; s[i + 1] = s[i]; s[i] = t; changed(); render(); } }),
          h("button", { class: "sc-btn sm", text: "外す", onclick: function () { snap(); s[i] = 0; changed(); render(); } })] :
          h("button", { class: "sc-btn sm", text: "選びに戻る", onclick: function () { S.view = "grid"; render(); } }))));
    });
    $app.appendChild(list);
    if (canUndo()) $app.appendChild(h("div", { class: "sc-center", style: "padding:10px" }, h("button", { class: "sc-btn", text: "↩ 直前の操作を元に戻す", onclick: function () { undo(function () { render(); }); } })));
    var full = count() === L;
    $app.appendChild(h("div", { class: "sc-bar" }, h("button", { class: "sc-btn", text: "作品を見直す", onclick: function () { S.view = "grid"; render(); } }), locked() ? null :
      h("button", { class: "sc-btn primary", style: "flex:1", text: full ? "この内容で提出する" : "あと " + (L - count()) + " 作品選んでください", disabled: !full, onclick: confirmSubmit })));
  }
  function confirmSubmit() {
    var d = dept();
    dialog("提出の確認", d.name + "部門の採点を提出します。提出後は変更できません(変更には管理者の許可が必要です)。よろしいですか?", [
      { label: "戻る" }, { label: "提出する", primary: true, fn: function () {
        clearTimeout(S.saveT);
        /* 押した瞬間に完了画面へ切り替える(サーバーの記録は裏で行い、結果が来るまで「記録しています」と表示する。失敗したら確認画面に戻す) */
        var prev = d.status; d.status = "submitted"; S.sending = true; S.view = "done"; render(); window.scrollTo(0, 0);
        function fail(msg) { S.sending = false; d.status = prev; S.view = "review"; render(); toast(msg, 6000); }
        api("judge.submit", { dept: d.id, picks: slots().slice() }).then(function (r) {
          if (r.ok) { try { localStorage.removeItem(lsKey(d.id)); } catch (e) {} S.sending = false; render(); }
          else if (r.error === "already_submitted") { S.sending = false; render(); }
          else fail(errText(r));
        }).catch(function () { fail("通信に失敗しました。提出は完了していません。もう一度、提出してください。"); });
      } }]);
  }
  function renderDone() {
    var d = dept(), other = S.data.depts.filter(function (x) { return x.id !== d.id && x.status !== "submitted"; })[0];
    if (S.sending) { $app.appendChild(h("div", { class: "sc-center sc-done" }, h("h2", { text: "提出しています…" }), h("p", { text: d.name + "部門の採点を記録しています。そのままお待ちください(画面を閉じないでください)。" }))); return; }
    $app.appendChild(h("div", { class: "sc-center sc-done" }, h("h2", { text: S.sending ? "提出しています…" : "提出が完了しました" }), h("p", { text: S.sending ? d.name + "部門の採点を記録しています。そのままお待ちください(画面を閉じないでください)。" : d.name + "部門の採点を受け付けました。ありがとうございました。" }),
      other ? h("p", { style: "margin-top:12px;color:#a3182a", text: "「" + other.name + "」部門は、まだ提出されていません。" }) : h("p", { style: "margin-top:12px", text: "すべての部門の提出が完了しました。" + (awardAvail() && !spLocked() ? "続けて、" + awardName() + "を選んでください。" : "") }),
      (!other && awardAvail() && !spLocked()) ? h("button", { class: "sc-btn primary", style: "margin-top:16px", text: "★ " + awardName() + "を選ぶ →", onclick: function () { S.view = "special"; render(); window.scrollTo(0, 0); } }) : null,
      h("div", { class: "sc-row", style: "justify-content:center;margin-top:24px" },
        h("button", { class: "sc-btn", text: "提出内容を見る", onclick: function () { S.view = "review"; render(); } }),
        other ? h("button", { class: "sc-btn primary", text: other.name + "へ進む", onclick: function () { S.cur = S.data.depts.indexOf(other); S.view = "grid"; render(); window.scrollTo(0, 0); } }) : null)));
  }
}

/* =====================================================================
 *  管理者画面
 * ===================================================================== */
function adminMain() {
  var S = { o: null, tab: "status", year: "", showAll: false };
  function load(year) {
    return api("admin.overview", { year: year || S.year || undefined }).then(function (r) {
      if (!r.ok) { $app.innerHTML = ""; $app.appendChild(h("div", { class: "sc-center", text: errText(r) })); return; }
      S.o = r; S.year = r.year; render();
    }).catch(function () { $app.innerHTML = ""; $app.appendChild(h("div", { class: "sc-center", text: "通信に失敗しました。再読み込みしてください。" })); });
  }
  load();
  function act(action, body, okMsg) {
    return api(action, Object.assign({ year: S.year }, body)).then(function (r) { if (r.ok) { if (okMsg) toast(okMsg); return load(); } toast(errText(r), 5000); return r; })
      .catch(function () { toast("通信に失敗しました。", 4000); });
  }
  function scoreOf(j, d) { return S.o.scores.filter(function (s) { return s.judge === j && s.dept === d; })[0]; }
  function activeJudges() { return S.o.judges.filter(function (j) { return j.active; }); }
  function render() {
    var o = S.o; $app.innerHTML = "";
    var yearSel = h("select", { class: "sc-in", style: "width:auto;display:inline-block", onchange: function (e) { load(e.target.value); } }, o.years.map(function (y) { return h("option", { value: y, selected: y === S.year, text: y + "年度" }); }));
    $app.appendChild(h("div", { class: "sc-head" }, h("div", { class: "y", text: "ADMIN" }), h("h1", { text: "KINGDOM PHOTO CONTEST" }), h("div", { class: "who" }, "管理者画面 ", yearSel)));
    var tabs = [["status", "提出状況"], ["total", "集計"], ["judges", "審査員"], ["final", "最終結果"], ["log", "履歴"], ["conf", "設定"]];
    $app.appendChild(h("div", { class: "sc-tabs admin" }, tabs.map(function (t) { return h("button", { class: "sc-tab", "aria-selected": S.tab === t[0] ? "true" : "false", onclick: function () { S.tab = t[0]; render(); } }, t[1]); })));
    var w = h("div", { class: "sc-wrap" }); $app.appendChild(w);
    ({ status: tStatus, total: tTotal, judges: tJudges, final: tFinal, log: tLog, conf: tConf })[S.tab](w);
  }

  function tStatus(w) {
    var o = S.o, aj = activeJudges();
    w.appendChild(h("h2", { text: "部門別の提出状況" }));
    o.depts.forEach(function (d) {
      var done = aj.filter(function (j) { var s = scoreOf(j.id, d.id); return s && s.status === "submitted"; }).length;
      w.appendChild(h("p", {}, h("b", { text: d.name + ":" }), " " + done + " / " + aj.length + " 名が提出済み", done === aj.length && aj.length ? " ✓ 完了" : ""));
    });
    var tb = h("table", { class: "sc-t" }, h("tr", {}, h("th", { text: "審査員" }), o.depts.map(function (d) { return h("th", { text: d.name }); })));
    aj.forEach(function (j) {
      tb.appendChild(h("tr", {}, h("td", { class: "l", text: j.name }), o.depts.map(function (d) {
        var s = scoreOf(j.id, d.id), n = s ? s.picks.filter(Boolean).length : 0, c;
        if (s && s.status === "submitted") c = [h("span", { class: "sc-chip ok", text: "提出済み" }), h("div", { class: "sc-note", text: s.submitted }),
          h("button", { class: "sc-btn sm", text: "再提出を許可", onclick: function () { dialog("再提出の許可", j.name + "さんの「" + d.name + "」を再提出できる状態に戻します。よろしいですか?", [{ label: "やめる" }, { label: "許可する", primary: true, fn: function () { act("admin.reopen", { judge: j.id, dept: d.id }, "再提出を許可しました"); } }]); } })];
        else c = [h("span", { class: "sc-chip" + (n ? " dr" : ""), text: n ? "一時保存 " + n + "/" + d.points.length : "未採点" })];
        c.push(h("div", {}, h("button", { class: "sc-btn sm", style: "margin-top:4px", text: "修正", onclick: function () { editDialog(j, d, s); } })));
        return h("td", {}, c);
      })));
    });
    w.appendChild(tb);
    w.appendChild(h("p", { class: "sc-note", text: "全審査員が部門を提出すると、設定したメールアドレスに通知が届きます。" + (o.mailEnabled && o.adminEmail ? "(通知先: " + o.adminEmail.replace(",", "、") + ")" : "(メール送信は停止中です)") }));
  }
  function editDialog(j, d, s) {
    var L = d.points.length, inputs = [], cur = s ? s.picks : [], box = h("div", {}, h("p", { class: "sc-note", text: "順位ごとの作品番号を入力します(空欄は未選択)。修正内容は履歴に残ります。" }));
    for (var i = 0; i < L; i++) { var inp = h("input", { class: "sc-in s", type: "number", min: 1, max: d.count, value: cur[i] ? cur[i] : "" }); inputs.push(inp); box.appendChild(h("div", { class: "sc-row", style: "margin:4px 0" }, h("span", { style: "width:80px", text: (i + 1) + "位(" + d.points[i] + "点)" }), inp)); }
    dialog(j.name + " / " + d.name + " の採点修正", box, [{ label: "やめる" }, { label: "修正を保存", primary: true, fn: function () {
      var picks = inputs.map(function (x) { return x.value === "" ? 0 : parseInt(x.value, 10); }); act("admin.score.edit", { judge: j.id, dept: d.id, picks: picks }, "修正しました"); } }]);
  }

  /* 集計 */
  function compute(d) {
    var aj = activeJudges(), tot = {}, per = {};
    S.o.scores.filter(function (s) { return s.dept === d.id && aj.some(function (j) { return j.id === s.judge; }); }).forEach(function (s) {
      s.picks.forEach(function (no, k) { if (!no) return; var p = d.points[k] || 0; tot[no] = (tot[no] || 0) + p; (per[no] = per[no] || {})[s.judge] = p; });
    });
    var rows = Object.keys(tot).map(function (n) { return { no: +n, total: tot[n], per: per[n] }; }).sort(function (a, b) { return b.total - a.total || a.no - b.no; });
    rows.forEach(function (r, i) { r.rank = i && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1; r.tie = rows.filter(function (x) { return x.total === r.total; }).length > 1; });
    var submitted = S.o.scores.filter(function (s) { return s.dept === d.id && s.status === "submitted" && aj.some(function (j) { return j.id === s.judge; }); }).length;
    return { rows: rows, sum: rows.reduce(function (a, r) { return a + r.total; }, 0), submitted: submitted, per: d.points.reduce(function (a, b) { return a + b; }, 0) };
  }
  function deptName(id) { var n = id; S.o.depts.forEach(function (d) { if (d.id === id) n = d.name; }); return n; }
  function awardSummary(w) {
    var o = S.o, box = h("div", { class: "sc-sp" }, h("h2", { text: "表彰対象(優勝・2位・特別賞)" }));
    var tb = h("table", { class: "sc-t" }, h("tr", {}, ["区分", "作品", "備考"].map(function (t) { return h("th", { text: t }); })));
    function row(label, dId, no, note) {
      var img = h("img", { style: "width:36px;height:45px;object-fit:contain;vertical-align:middle;margin-right:8px;background:#f3f3f3;cursor:zoom-in", onclick: function () { openPlain([{ label: deptName(dId) + " No. " + pad(no), id: photoId(S.year, dId, no) }], 0); } }); var id = no ? photoId(S.year, dId, no) : null; if (id) setImg(img, id, 120);
      tb.appendChild(h("tr", {}, h("td", { class: "l", text: label }), h("td", { class: "l" }, no ? [img, deptName(dId) + " No. " + pad(no)] : "—"), h("td", { text: note || "" })));
    }
    o.depts.forEach(function (d) {
      var c = compute(d), done = c.submitted === activeJudges().length && c.submitted > 0;
      [1, 2].forEach(function (k) {
        var rs = c.rows.filter(function (r) { return r.rank === k; });
        if (!rs.length) return row(d.name + " " + (k === 1 ? "優勝" : "2位"), d.id, 0, "該当なし(同点の上位がいる場合を含む)");
        rs.forEach(function (r) { row(d.name + " " + (k === 1 ? "優勝" : "2位"), d.id, r.no, r.total + "点" + (r.tie ? "・同点(管理者が決定)" : "") + (done ? "" : "・提出途中")); });
      });
    });
    activeJudges().filter(function (j) { return j.award; }).forEach(function (j) {
      var sp = o.specials.filter(function (x) { return x.judge === j.id; })[0];
      row("★" + j.award + "(" + j.name + ")", sp ? sp.dept : "", sp ? sp.no : 0, sp ? (sp.status === "submitted" ? "提出済み・" : "選択中(未提出)・") + "合計点には入りません" : "まだ選ばれていません");
      if (sp && sp.status === "submitted") tb.lastChild.lastChild.appendChild(h("button", { class: "sc-btn sm", style: "margin-left:6px", text: "再提出を許可", onclick: function () { dialog("特別賞の再提出", j.name + "さんが" + j.award + "を選び直せる状態に戻します。よろしいですか?", [{ label: "やめる" }, { label: "許可する", primary: true, fn: function () { act("admin.special.reopen", { judge: j.id }, "再提出を許可しました"); } }]); } }));
    });
    box.appendChild(h("div", { class: "sc-row", style: "margin-bottom:8px" }, h("span", { class: "sc-chip" + (o.specialLocked ? " ok" : ""), text: o.specialLocked ? "特別賞: 確定済み(審査員は変更できません)" : "特別賞: 審査員が選び直せます" }),
      h("button", { class: "sc-btn sm", text: o.specialLocked ? "確定を解除" : "特別賞を確定する", onclick: function () { act("admin.special.lock", { locked: !o.specialLocked }, o.specialLocked ? "確定を解除しました" : "特別賞を確定しました"); } })));
    box.appendChild(tb); box.appendChild(h("p", { class: "sc-note", text: "優勝・2位は部門ごとの合計点の順位です。特別賞は審査員が2部門の全作品から1作品を選んだもので、順位の合計点には含まれません。" })); w.appendChild(box);
  }
  function tTotal(w) {
    var aj = activeJudges(); awardSummary(w);
    w.appendChild(h("div", { class: "sc-row" }, h("button", { class: "sc-btn sm", text: "集計をCSVで保存", onclick: function () { csvTotal(); } }), h("button", { class: "sc-btn sm", text: "審査員別の得点をCSVで保存", onclick: function () { csvJudges(); } }),
      h("label", { class: "sc-note" }, h("input", { type: "checkbox", checked: S.showAll, onchange: function (e) { S.showAll = e.target.checked; render(); } }), " 得点のない作品も表示")));
    S.o.depts.forEach(function (d) {
      var c = compute(d), awj = aj.filter(function (j) { return j.award; });
      w.appendChild(h("h2", { text: d.name + "部門(1名あたり" + c.per + "点)" }));
      var tb = h("table", { class: "sc-t" }, h("tr", {}, h("th", { text: "順位" }), h("th", { text: "作品" }), aj.map(function (j) { return h("th", { text: j.name }); }), h("th", { text: "合計" }), h("th", { text: "備考" }), awj.length ? h("th", { text: "特別賞に選ぶ" }) : null));
      var rows = c.rows.slice(); if (S.showAll) for (var n = 1; n <= d.count; n++) if (!rows.some(function (r) { return r.no === n; })) rows.push({ no: n, total: 0, per: {}, rank: "-", tie: false });
      rows.forEach(function (r) {
        var img = h("img", { style: "width:36px;height:45px;object-fit:contain;vertical-align:middle;margin-right:8px;background:#f3f3f3;cursor:zoom-in", onclick: function () { openPlain(rows.map(function (x) { return { label: d.name + " No. " + pad(x.no), id: photoId(S.year, d.id, x.no) }; }), rows.indexOf(r)); } }); var id = photoId(S.year, d.id, r.no); if (id) setImg(img, id, 120);
        tb.appendChild(h("tr", { class: (r.tie ? "tie " : "") + (typeof r.rank === "number" && r.rank <= 3 ? "top3" : "") }, h("td", { text: r.rank }), h("td", {}, img, "No. " + pad(r.no)),
          aj.map(function (j) { return h("td", { text: r.per[j.id] || "" }); }), h("td", { text: r.total, style: "font-weight:700" }), h("td", { text: r.tie ? "同点" : (typeof r.rank === "number" && r.rank <= 3 ? "上位3" : "") }),
          awj.length ? h("td", {}, awj.map(function (j) { var sp = S.o.specials.filter(function (x) { return x.judge === j.id; })[0], on = !!(sp && sp.dept === d.id && sp.no === r.no);
            return h("button", { class: "sc-btn sm" + (on ? " primary" : ""), style: "margin:2px", text: (on ? "★" : "") + j.award, onclick: function () { act("admin.special.set", { judge: j.id, dept: d.id, no: on ? 0 : r.no }, on ? j.award + "を解除しました" : j.award + "を登録しました"); } }); })) : null));
      });
      w.appendChild(tb);
      w.appendChild(h("p", { class: "sc-note", text: "提出済み " + c.submitted + "/" + aj.length + " 名。得点の合計 " + c.sum + " 点" + (c.submitted === aj.length && aj.length ? "(期待値 " + (c.per * aj.length) + " 点:" + (c.sum === c.per * aj.length ? "一致 ✓" : "不一致!確認してください") + ")" : "(提出完了後は " + c.per * aj.length + " 点になります)") + "。同点の作品は黄色で表示します(最終判断は管理者)。" }));
    });
  }
  function download(name, rows) {
    var txt = "\ufeff" + rows.map(function (r) { return r.map(function (x) { x = String(x === undefined ? "" : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(","); }).join("\r\n");
    var a = h("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })), download: name }); document.body.appendChild(a); a.click(); a.remove();
  }
  function csvTotal() {
    var aj = activeJudges(), rows = [["年度", "部門", "順位", "作品No", "合計"].concat(aj.map(function (j) { return j.name; })).concat(["同点"])];
    S.o.depts.forEach(function (d) { compute(d).rows.forEach(function (r) { rows.push([S.year, d.name, r.rank, r.no, r.total].concat(aj.map(function (j) { return r.per[j.id] || 0; })).concat([r.tie ? "同点" : ""])); }); });
    download("photocon_total_" + S.year + ".csv", rows);
  }
  function csvJudges() {
    var rows = [["年度", "部門", "審査員", "状態", "順位", "作品No", "得点"]];
    S.o.depts.forEach(function (d) { activeJudges().forEach(function (j) { var s = scoreOf(j.id, d.id); if (!s) return; s.picks.forEach(function (no, k) { if (no) rows.push([S.year, d.name, j.name, s.status === "submitted" ? "提出済み" : "一時保存", k + 1, no, d.points[k]]); }); }); });
    download("photocon_by_judge_" + S.year + ".csv", rows);
  }

  /* 審査員 */
  function judgeUrl(j) { return (S.o.baseUrl || location.href.split("#")[0]) + "#/judge/" + j.token; }
  function copy(text, msg) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast(msg || "コピーしました"); }, function () { window.prompt("コピーしてください", text); }); }
  function tJudges(w) {
    w.appendChild(h("h2", { text: "審査員と専用URL" }));
    w.appendChild(h("p", { class: "sc-note", text: "専用URLは審査員ご本人にだけ渡してください(他の人に見せない)。流出した場合は「URL再発行」で古いURLを無効にできます。" }));
    var tb = h("table", { class: "sc-t" }, h("tr", {}, ["氏名", "有効", "特別賞名(空=なし)", "専用URL", "操作"].map(function (t) { return h("th", { text: t }); })));
    S.o.judges.forEach(function (j) {
      var name = h("input", { class: "sc-in", value: j.name }), awd = h("input", { class: "sc-in", value: j.award || "", placeholder: "例: 幸田賞" }), act_ = h("input", { type: "checkbox", checked: j.active });
      tb.appendChild(h("tr", {}, h("td", {}, name), h("td", {}, act_), h("td", {}, awd), h("td", { class: "l" }, h("div", { class: "sc-url", text: judgeUrl(j) }), h("button", { class: "sc-btn sm", text: "URLをコピー", onclick: function () { copy(judgeUrl(j)); } })),
        h("td", {}, h("button", { class: "sc-btn sm", text: "保存", onclick: function () { act("admin.judge.save", { judge: { id: j.id, name: name.value, active: act_.checked, award: awd.value } }, "保存しました"); } }), " ",
          h("button", { class: "sc-btn sm", text: "URL再発行", onclick: function () { dialog("URLの再発行", j.name + "さんの専用URLを新しくします。古いURLは使えなくなります。", [{ label: "やめる" }, { label: "再発行する", primary: true, fn: function () { act("admin.judge.regen", { id: j.id }, "再発行しました"); } }]); } }), " ",
          h("button", { class: "sc-btn sm", text: "削除", onclick: function () { dialog("審査員の削除", j.name + "さんを削除します。(採点済みの場合は削除できません。その場合は「有効」を外してください)", [{ label: "やめる" }, { label: "削除する", primary: true, fn: function () { act("admin.judge.delete", { id: j.id }, "削除しました"); } }]); } }))));
    });
    w.appendChild(tb);
    var rs = h("select", { class: "sc-in", style: "max-width:220px" }, h("option", { value: "", text: "全員" })); S.o.judges.forEach(function (j) { rs.appendChild(h("option", { value: j.id, text: j.name })); });
    w.appendChild(h("h2", { text: "採点データのリセット" }));
    w.appendChild(h("p", { class: "sc-note", text: "選んだ審査員(または全員)の、採点・特別賞の選択・通知の記録を消します。審査員の登録、専用URL、部門、賞名、最終結果は消えません。審査員の端末に残った古い下書きも、使われなくなります。元に戻せません。" }));
    w.appendChild(h("div", { class: "sc-row" }, rs, h("button", { class: "sc-btn", text: "データを消す(リセット)", onclick: function () { var who = rs.value ? rs.options[rs.selectedIndex].text + "さん" : "全員"; dialog("採点データのリセット", who + "の採点・特別賞の選択を、すべて消します。元に戻せません。よろしいですか?", [{ label: "やめる" }, { label: "消す", primary: true, fn: function () { act("admin.reset", { judge: rs.value, confirm: "RESET" }, "リセットしました"); } }]); } })));
    var nn = h("input", { class: "sc-in", placeholder: "新しい審査員の氏名", style: "max-width:280px" });
    w.appendChild(h("h2", { text: "審査員を追加" })); w.appendChild(h("div", { class: "sc-row" }, nn, h("button", { class: "sc-btn", text: "追加", onclick: function () { act("admin.judge.save", { judge: { name: nn.value } }, "追加しました"); } })));
  }

  /* 最終結果 */
  function tFinal(w) {
    w.appendChild(h("p", { class: "sc-note", text: "最終投票の運用方法は管理者の確認後に確定します。ここでは、最終順位と特別賞を登録できます。" }));
    S.o.depts.forEach(function (d) {
      var f = S.o.finals[d.id] || { ranking: [], specials: [] }, c = compute(d), top = c.rows.slice(0, 3);
      w.appendChild(h("h2", { text: d.name + "部門" }));
      w.appendChild(h("p", { class: "sc-note", text: "採点の上位3作品: " + (top.length ? top.map(function (r) { return "No." + pad(r.no) + "(" + r.total + "点" + (r.tie ? "・同点" : "") + ")"; }).join(" / ") : "まだありません") }));
      var rk = [1, 2, 3].map(function (i) { return h("input", { class: "sc-in s", type: "number", min: 1, max: d.count, value: f.ranking[i - 1] || "" }); });
      var spBox = h("div"), sp = (f.specials || []).slice();
      function drawSp() { spBox.innerHTML = ""; sp.forEach(function (x, i) {
        var a = h("input", { class: "sc-in", placeholder: "賞名", value: x.name || "", oninput: function (e) { x.name = e.target.value; } }), b = h("input", { class: "sc-in s", type: "number", placeholder: "No.", value: x.work || "", oninput: function (e) { x.work = e.target.value; } }), m = h("input", { class: "sc-in", placeholder: "メモ", value: x.note || "", oninput: function (e) { x.note = e.target.value; } });
        spBox.appendChild(h("div", { class: "sc-row", style: "margin:4px 0" }, a, b, m, h("button", { class: "sc-btn sm", text: "削除", onclick: function () { sp.splice(i, 1); drawSp(); } }))); }); }
      drawSp();
      w.appendChild(h("div", { class: "sc-row" }, [1, 2, 3].map(function (i) { return h("label", { class: "sc-note" }, i + "位 No. ", rk[i - 1]); })));
      w.appendChild(h("h2", { text: "特別賞", style: "font-size:14px" })); w.appendChild(spBox);
      w.appendChild(h("div", { class: "sc-row", style: "margin-top:8px" }, h("button", { class: "sc-btn sm", text: "特別賞を追加", onclick: function () { sp.push({ name: "", work: "", note: "" }); drawSp(); } }),
        h("button", { class: "sc-btn primary", text: "この部門の最終結果を保存", onclick: function () {
          var ranking = rk.map(function (x) { return parseInt(x.value, 10); }).filter(function (x) { return x > 0; });
          if (ranking.length !== new Set(ranking).size) return toast("同じ作品が重複しています。");
          act("admin.final.save", { dept: d.id, ranking: ranking, specials: sp.filter(function (x) { return x.name || x.work; }) }, "保存しました"); } })));
    });
  }
  function tLog(w) {
    w.appendChild(h("h2", { text: "操作・修正の履歴(新しい順)" }));
    var tb = h("table", { class: "sc-t" }, h("tr", {}, ["日時", "操作者", "操作", "内容"].map(function (t) { return h("th", { text: t }); })));
    S.o.log.forEach(function (l) { tb.appendChild(h("tr", {}, h("td", { text: l.time }), h("td", { text: l.actor }), h("td", { text: l.action }), h("td", { class: "l", text: l.detail }))); });
    w.appendChild(tb);
  }
  function tConf(w) {
    var o = S.o, ems = (o.adminEmail || "").split(",").filter(Boolean), em1 = h("input", { class: "sc-in", value: ems[0] || "", placeholder: "通知先メールアドレス1" }), em2 = h("input", { class: "sc-in", value: ems[1] || "", placeholder: "通知先メールアドレス2(任意)" }), bu = h("input", { class: "sc-in", value: o.baseUrl || "" });
    var mon = h("input", { type: "checkbox", checked: !!o.mailEnabled }), mailTxt = h("span", { text: " メールを送信する(オフの間は、通知メールは一切送られません)" });
    w.appendChild(h("h2", { text: "通知・URL" }));
    w.appendChild(h("div", {}, h("label", { class: "sc-note", text: "採点完了の通知先メールアドレス(2件まで)" }), em1, em2,
      h("label", { class: "sc-note", style: "display:block;margin:10px 0" }, mon, mailTxt),
      h("p", { class: "sc-note", text: "現在の状態: " + (o.mailEnabled ? "メール送信オン" : "メール送信オフ(停止中)") }),
      h("label", { class: "sc-note", text: "ギャラリーのURL(専用URLの前半部分)" }), bu,
      h("div", { class: "sc-row end" }, h("button", { class: "sc-btn primary", text: "保存", onclick: function () {
        var list = [em1.value.trim(), em2.value.trim()].filter(Boolean).join(",");
        act("admin.config.save", { adminEmail: list, mailEnabled: mon.checked, baseUrl: bu.value }, "保存しました"); } }))));
    w.appendChild(h("h2", { text: "部門の設定(作品数・配点)" }));
    o.depts.forEach(function (d) {
      var nm = h("input", { class: "sc-in", value: d.name }), ct = h("input", { class: "sc-in s", type: "number", value: d.count }), pt = h("input", { class: "sc-in", value: d.points.join(",") });
      w.appendChild(h("div", { class: "sc-row", style: "margin:6px 0" }, nm, h("span", { class: "sc-note", text: "作品数" }), ct, h("span", { class: "sc-note", text: "配点(1位から)" }), pt,
        h("button", { class: "sc-btn sm", text: "保存", onclick: function () { act("admin.dept.save", { dept: { id: d.id, name: nm.value, count: parseInt(ct.value, 10), points: pt.value.replace(/\s/g, "") } }, "保存しました"); } })));
    });
    w.appendChild(h("p", { class: "sc-note", text: "作品数・配点を変えると、すでに提出された採点の扱いに影響します。審査前に設定してください。写真の追加は photos.js の更新も必要です。" }));
    var ny = h("input", { class: "sc-in s", style: "width:90px", placeholder: "2027" });
    w.appendChild(h("h2", { text: "新しい年度を作る" }));
    w.appendChild(h("div", { class: "sc-row" }, ny, h("button", { class: "sc-btn", text: "前年度の部門・審査員をコピーして作成", onclick: function () {
      dialog("新年度の作成", ny.value + "年度を作成します(部門と有効な審査員をコピー。審査員の専用URLは新しく発行されます)。", [{ label: "やめる" }, { label: "作成する", primary: true, fn: function () { api("admin.year.create", { year: ny.value, copyFrom: S.year }).then(function (r) { if (r.ok) { toast("作成しました"); S.year = ny.value; load(ny.value); } else toast(errText(r), 5000); }); } }]); } })));
    w.appendChild(h("p", { class: "sc-note", text: "新年度の作品は photos.js に年度ブロックを追加してください(README参照)。過去年度の結果は年度を切り替えて見られます。" }));
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
