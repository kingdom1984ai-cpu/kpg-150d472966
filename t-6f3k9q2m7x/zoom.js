/* KPGZoom: 最大表示での拡大(スライダー・マウスホイール・ピンチ・ドラッグ移動)と、拡大時の高解像度画像への切り替え。
 * 公開ギャラリー(index.html)と採点画面(scoring.js)で共通に使う。 */
(function () {
  var css = ".kz-box{position:absolute;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:8;display:none;align-items:center;gap:10px;background:rgba(0,0,0,.62);color:#fff;padding:8px 14px;border-radius:24px;font:12px/1 sans-serif;letter-spacing:.06em;touch-action:none;user-select:none;-webkit-user-select:none}" +
    ".max .kz-box{display:flex}.kz-box input{width:min(46vw,260px);accent-color:#fff;height:28px;margin:0}.kz-box b{font-weight:400;font-size:18px;line-height:1;cursor:pointer;padding:2px 4px}.kz-box span{min-width:3.2em;text-align:right}.kz-zoomed .stage,.kz-zoomed img,.kz-zoomed #stage{cursor:grab!important}.kz-drag .stage,.kz-drag img,.kz-drag #stage{cursor:grabbing!important}.max .stage img,.max #stage img{-webkit-user-drag:none;user-select:none;-webkit-user-select:none}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  function hi(img) { /* 拡大時に高解像度へ切り替える(写真ごとに1回) */
    var id = img.dataset.id; if (!id || img.dataset.hid === id) return; img.dataset.hid = id;
    var im = new Image(); im.onload = function () { if (img.dataset.id === id) img.src = im.src; }; im.src = "https://lh3.googleusercontent.com/d/" + id + "=w4096";
  }
  function attach(o) {
    var stg = o.stage, img = o.img, host = o.host, MAX = o.max || 8, z = 1, tx = 0, ty = 0, ptr = {}, pinch = null, drag = null, moved = false;
    var sl = document.createElement("input"); sl.type = "range"; sl.min = 1; sl.max = MAX; sl.step = 0.05; sl.value = 1; sl.setAttribute("aria-label", "拡大率");
    var lab = document.createElement("span"), mi = document.createElement("b"), pl = document.createElement("b"); mi.textContent = "−"; pl.textContent = "+";
    var box = document.createElement("div"); box.className = "kz-box"; box.appendChild(mi); box.appendChild(sl); box.appendChild(pl); box.appendChild(lab);
    ["pointerdown", "pointerup", "pointermove", "click", "wheel", "touchstart"].forEach(function (ev) { box.addEventListener(ev, function (e) { e.stopPropagation(); }); });
        host.appendChild(box); img.style.transition = "none"; img.style.willChange = "transform"; img.draggable = false;
    stg.addEventListener("dragstart", function (e) { e.preventDefault(); }); stg.addEventListener("selectstart", function (e) { e.preventDefault(); });
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    /* 端を越えてドラッグしたとき、写真の外の余白(背景色)を少し(画面の約7%まで)見せる。離すと端にぴったり戻る */
    function rub(v, m, o) { return v > m ? m + Math.min(o, (v - m) * 0.55) : (v < -m ? -m - Math.min(o, (-m - v) * 0.55) : v); }
    function apply(soft) {
      var mx = Math.max(0, (img.offsetWidth * z - stg.clientWidth) / 2), my = Math.max(0, (img.offsetHeight * z - stg.clientHeight) / 2);
      if (soft && z > 1.02) { tx = rub(tx, mx, stg.clientWidth * 0.07); ty = rub(ty, my, stg.clientHeight * 0.07); } else { tx = clamp(tx, -mx, mx); ty = clamp(ty, -my, my); }
      img.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + z + ")"; sl.value = z; lab.textContent = Math.round(z * 100) + "%"; host.dataset.z = z; host.classList.toggle("kz-zoomed", z > 1.02);
      if (z > 1.3) hi(img);
    }
    function zoomAt(nz, cx, cy) {
      nz = clamp(nz, 1, MAX); var r = stg.getBoundingClientRect(), px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2);
      tx = px - (px - tx) * nz / z; ty = py - (py - ty) * nz / z; z = nz; if (z <= 1.001) { z = 1; tx = ty = 0; } apply();
    }
    function center(nz) { var r = stg.getBoundingClientRect(); zoomAt(nz, r.left + r.width / 2, r.top + r.height / 2); }
    sl.addEventListener("input", function () { center(+sl.value); });
    mi.addEventListener("click", function () { center(z / 1.4); }); pl.addEventListener("click", function () { center(z * 1.4); });
    stg.addEventListener("wheel", function (e) { if (!o.isActive()) return; e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * 0.0018), e.clientX, e.clientY); }, { passive: false });
    function dist() { var k = Object.keys(ptr); var a = ptr[k[0]], b = ptr[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
    stg.addEventListener("pointerdown", function (e) {
      if (!o.isActive() || e.target.closest(".kz-box")) return; if (!Object.keys(ptr).length) moved = false;
      ptr[e.pointerId] = { x: e.clientX, y: e.clientY }; img.style.transition = "none";
      try { stg.setPointerCapture(e.pointerId); } catch (x) {}
      if (Object.keys(ptr).length === 2) { pinch = { d: dist(), z: z }; drag = null; moved = true; } else if (z > 1) { drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty }; host.classList.add("kz-drag"); e.preventDefault(); }
    });
    stg.addEventListener("pointermove", function (e) {
      if (!ptr[e.pointerId]) return; ptr[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch && Object.keys(ptr).length === 2) { var k = Object.keys(ptr), a = ptr[k[0]], b = ptr[k[1]]; zoomAt(pinch.z * dist() / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); moved = true; }
      else if (drag) { var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; tx = drag.tx + dx; ty = drag.ty + dy; img.style.transition = "none"; apply(true); }
    });
    function settle() { img.style.transition = "transform .22s ease-out"; apply(false); clearTimeout(settle.t); settle.t = setTimeout(function () { img.style.transition = "none"; }, 280); }
    function up(e) { host.classList.remove("kz-drag"); delete ptr[e.pointerId]; if (Object.keys(ptr).length < 2) pinch = null; if (!Object.keys(ptr).length) drag = null; else if (z > 1) { var k = Object.keys(ptr)[0]; drag = { x: ptr[k].x, y: ptr[k].y, tx: tx, ty: ty }; } if (!Object.keys(ptr).length && z > 1.02) settle(); }
    stg.addEventListener("pointerup", up); stg.addEventListener("pointercancel", up);
    return {
      reset: function () { z = 1; tx = ty = 0; pinch = drag = null; ptr = {}; host.classList.remove("kz-drag"); apply(); },
      busy: function () { return z > 1.02 || moved || !!pinch; }, /* 拡大中・ドラッグ後は、スワイプ(次の写真)やクリック(閉じる)を無効にする */
      moved: function () { return moved; },
      zoomed: function () { return z > 1.02; }
    };
  }
  window.KPGZoom = { attach: attach, hi: hi };
})();
