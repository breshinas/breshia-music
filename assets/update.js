/* Breshia — автообновление. Сверяет версию сборки (build.txt) со своей (?v= в адресе скрипта)
   и, если на сервере уже лежит другая версия, обновляет вкладку без Ctrl+F5.
   ES5, без библиотек. Работает и на главной, и на страницах /t/<slug>/ (они без плеера). */
(function () {
  "use strict";

  if (location.protocol === "file:") { return; }   /* локальный двойной щелчок не трогаем */

  /* ---------- свой id: из адреса самого скрипта (?v=<id>) ---------- */
  var me = document.currentScript;
  if (!me) { me = document.querySelector('script[src*="update.js"]'); }
  var src = (me && me.src) || "";
  var mv = /[?&]v=([^&#]+)/.exec(src);
  var MY = mv ? mv[1] : "";
  if (!MY) { return; }                              /* без версии сверять нечего */

  /* build.txt лежит в корне сайта: от каталога скрипта (…/assets/) шаг вверх */
  var BASE = "/";
  var slash = src.replace(/[?#].*$/, "").lastIndexOf("/");
  if (slash > 0) { BASE = src.slice(0, slash + 1).replace(/assets\/$/, ""); }
  var BUILD_URL = BASE + "build.txt";

  var KEY = "breshia.reloadFor";       /* под какой id уже перезагружались (защита от цикла) */
  var EVERY = 60 * 1000;               /* опрос раз в минуту */
  var GRACE = 1400;                    /* пауза перед авто-переходом, чтобы не рвать хвост звука */

  var pending = "";                    /* id, который ждёт применения */
  var busy = false;
  var timer = 0, graceTimer = 0, toast = null;

  /* ---------- звук: не рвать воспроизведение ---------- */
  function audioEls() {
    var ids = ["audio", "hookAudio"], out = [], i, el;
    for (i = 0; i < ids.length; i++) {
      el = document.getElementById(ids[i]);
      if (el) { out.push(el); }
    }
    return out;
  }

  function isPlaying() {
    var els = audioEls(), i, el;
    for (i = 0; i < els.length; i++) {
      el = els[i];
      if (el && !el.paused && !el.ended) { return true; }
    }
    return false;
  }

  /* ---------- адрес с подменённым / добавленным ?v=<id> ---------- */
  function urlFor(id) {
    var href = String(location.href), hash = "", query = "", qi, hi;
    hi = href.indexOf("#");
    if (hi >= 0) { hash = href.slice(hi); href = href.slice(0, hi); }
    qi = href.indexOf("?");
    if (qi >= 0) { query = href.slice(qi + 1); href = href.slice(0, qi); }
    var parts = [], found = false, arr = query ? query.split("&") : [], i, item;
    for (i = 0; i < arr.length; i++) {
      item = arr[i];
      if (!item) { continue; }
      if (/^v=/.test(item)) { parts.push("v=" + id); found = true; }
      else { parts.push(item); }
    }
    if (!found) { parts.push("v=" + id); }
    return href + "?" + parts.join("&") + hash;
  }

  function reloadedFor(id) {
    try { return (sessionStorage.getItem(KEY) || "") === id; } catch (e) { return false; }
  }

  function markReloaded(id) {
    try { sessionStorage.setItem(KEY, id); } catch (e) {}
  }

  /* ---------- плашка «Вышло обновление» ---------- */
  function buildToast() {
    if (toast) { return toast; }
    var box = document.createElement("div");
    box.className = "bu-toast";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    box.hidden = true;
    var txt = document.createElement("span");
    txt.className = "bu-txt";
    txt.textContent = "Вышло обновление";
    var btn = document.createElement("button");
    btn.className = "bu-btn";
    btn.type = "button";
    btn.textContent = "Обновить";
    btn.addEventListener("click", function () { apply(true); });
    box.appendChild(txt);
    box.appendChild(btn);
    /* на страницах /t/<slug>/ style.css не подключён — минимальная подложка, чтобы плашка читалась */
    if (!window.getComputedStyle || !String(window.getComputedStyle(document.body).getPropertyValue("--bar-h") || "").trim()) {
      box.style.cssText = "position:fixed;left:12px;right:12px;bottom:14px;z-index:60;display:flex;" +
        "gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;" +
        "background:#151517;color:#F1F2F4;border:1px solid #3A3A40;box-shadow:0 8px 28px rgba(0,0,0,.45);" +
        "font:13px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:520px;margin:0 auto";
      btn.style.cssText = "flex:0 0 auto;padding:8px 14px;border-radius:999px;border:0;cursor:pointer;" +
        "background:#C8F13A;color:#0B0B0D;font:600 12px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
    }
    document.body.appendChild(box);
    toast = box;
    return box;
  }

  function showToast() {
    var box = buildToast();
    box.hidden = false;
    box.className = "bu-toast bu-on";
  }

  function hideToast() {
    if (!toast) { return; }
    toast.hidden = true;
    toast.className = "bu-toast";
  }

  /* ---------- применение обновления ---------- */
  function apply(force) {
    if (!pending) { return; }
    if (!force && isPlaying()) {          /* музыка играет — ждём паузу, не рвём звук */
      showToast();
      return;
    }
    if (reloadedFor(pending)) {          /* под этот id уже перезагружались — только плашка */
      showToast();
      return;
    }
    markReloaded(pending);
    location.replace(urlFor(pending));
  }

  function armGrace() {
    if (!pending || graceTimer) { return; }
    graceTimer = window.setTimeout(function () {
      graceTimer = 0;
      if (!isPlaying()) { apply(false); }
    }, GRACE);
  }

  function onNew(id) {
    pending = id;
    if (isPlaying()) { showToast(); armGrace(); return; }
    apply(false);
  }

  function onAudioState() {
    if (!pending) { return; }
    if (isPlaying()) { hideToast(); return; }
    armGrace();
  }

  /* ---------- опрос build.txt ---------- */
  function check() {
    if (busy || document.hidden || !window.fetch) { return; }
    busy = true;
    var url = BUILD_URL + (BUILD_URL.indexOf("?") >= 0 ? "&" : "?") + "t=" + (new Date().getTime());
    var p;
    try { p = window.fetch(url, { cache: "no-store" }); } catch (e) { busy = false; return; }
    if (!p || !p.then) { busy = false; return; }
    p.then(function (r) {
      if (!r || !r.ok) { return null; }
      return r.text();
    }).then(function (txt) {
      busy = false;
      if (!txt) { return; }
      var id = String(txt).replace(/\s+/g, "");
      if (!id) { return; }
      if (id === MY) {
        /* сервер догнал нас: ждать больше нечего */
        if (pending === MY) { pending = ""; hideToast(); }
        return;
      }
      onNew(id);
    })["catch"](function () { busy = false; });   /* сеть/404 — молча */
  }

  function schedule() {
    if (timer) { window.clearInterval(timer); }
    timer = window.setInterval(check, EVERY);
  }

  function now() {
    if (document.hidden) { return; }
    schedule();
    check();
  }

  /* ---------- подписки ---------- */
  var els = audioEls(), i;
  for (i = 0; i < els.length; i++) {
    els[i].addEventListener("pause", onAudioState);
    els[i].addEventListener("ended", onAudioState);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { now(); }
  });
  window.addEventListener("focus", now);
  window.addEventListener("online", now);
  window.addEventListener("pageshow", function (e) { if (e && e.persisted) { now(); } });

  schedule();
  check();
})();
