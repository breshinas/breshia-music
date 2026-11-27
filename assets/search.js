/* Breshia — поиск по названиям песен в фиксированной шапке.
   Вариант A1: свёрнуто — лупа, клик — поле раскрывается, результаты карточкой под ним.
   Индекс строится из тех же данных, что рендерит сайт (window.BRESHIA), сервера нет:
   сайт открывается и двойным щелчком по файлу, где fetch() не работает.
   Клик по результату = клик по настоящей карточке трека (её обработчик уже умеет играть),
   поэтому новый путь воспроизведения здесь не изобретается. */
(function () {
  "use strict";

  var B = window.BRESHIA || {};
  var NEW = Array.isArray(B.new) ? B.new : [];
  var ARCH = Array.isArray(B.archive) ? B.archive : [];

  var topbar = document.getElementById("topbar");
  if (!topbar) return;
  var openBtn = document.getElementById("searchBtn");
  var input = document.getElementById("searchInput");
  var closeBtn = document.getElementById("searchX");
  var panel = document.getElementById("searchPanel");
  var list = document.getElementById("searchList");
  var foot = document.getElementById("searchFoot");
  if (!openBtn || !input || !panel || !list || !foot) return;

  var MAX_ROWS = 6;
  var items = [];
  var active = -1;

  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* подсветка совпадения: режем по нормализованной строке, но показываем исходную */
  function marked(title, q) {
    var src = String(title || "");
    var i = norm(src).indexOf(norm(q));
    if (i < 0 || !q) return esc(src);
    return esc(src.slice(0, i)) + "<mark>" + esc(src.slice(i, i + q.length)) + "</mark>" + esc(src.slice(i + q.length));
  }

  function plural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  function rank(t, nq) {
    var s = norm(t);
    return s.indexOf(nq) === 0 ? 0 : (s.indexOf(" " + nq) >= 0 ? 1 : 2);
  }

  function find(q) {
    var nq = norm(q);
    items = [];
    active = -1;
    if (!nq) return;
    NEW.forEach(function (t, i) {
      if (norm(t.title + " " + (t.feat || "")).indexOf(nq) >= 0) {
        items.push({ kind: "track", i: i, t: t, r: rank(t.title, nq), pos: norm(t.title).indexOf(nq) });
      }
    });
    ARCH.forEach(function (r, i) {
      if (norm(r.title).indexOf(nq) >= 0) {
        items.push({ kind: "rel", i: i, t: r, r: rank(r.title, nq), pos: norm(r.title).indexOf(nq) });
      }
    });
    items.sort(function (a, b) { return a.r - b.r || a.pos - b.pos; });
  }

  function rowHTML(it, idx, q) {
    var t = it.t;
    var sub = it.kind === "rel"
      ? [t.year, t.kind].filter(Boolean).join(" · ")
      : [t.year, t.album].filter(Boolean).join(" · ");
    var right = it.kind === "rel"
      ? '<span class="search-badge">архив</span>'
      : '<span class="search-dur">' + esc(t.durationText || "") + "</span>";
    return '<li class="search-item" role="option" id="searchOpt' + idx + '" data-idx="' + idx + '"' +
      (idx === active ? ' aria-selected="true"' : "") + ">" +
      '<img src="' + esc(t.cover) + '" alt="" width="44" height="44" loading="lazy" decoding="async">' +
      '<span class="search-txt"><span class="search-title">' + marked(t.title, q) + "</span>" +
      '<span class="search-sub">' + esc(sub) + "</span></span>" + right + "</li>";
  }

  function render(q) {
    var shown = items.slice(0, MAX_ROWS);
    if (!norm(q)) {
      panel.hidden = true;
      input.setAttribute("aria-expanded", "false");
      return;
    }
    if (!items.length) {
      list.innerHTML = '<li class="search-empty">Ничего не найдено — попробуй другое название</li>';
      foot.hidden = true;
    } else {
      list.innerHTML = shown.map(function (it, i) { return rowHTML(it, i, q); }).join("");
      foot.hidden = false;
      foot.innerHTML = "<span>" + items.length + " " + plural(items.length, "совпадение", "совпадения", "совпадений") +
        "</span><span>↑↓ выбрать · Enter — " + (items[0].kind === "rel" ? "открыть" : "играть") + "</span>";
    }
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function setActive(idx) {
    var rows = list.querySelectorAll(".search-item");
    if (!rows.length) return;
    active = (idx + rows.length) % rows.length;
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle("is-active", i === active);
      rows[i].setAttribute("aria-selected", i === active ? "true" : "false");
    }
    input.setAttribute("aria-activedescendant", "searchOpt" + active);
  }

  function activate(item) {
    if (!item) return;
    if (item.kind === "track") {
      var card = document.querySelector('#newList .track-card[data-i="' + item.i + '"]');
      if (card) {
        try { card.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { card.scrollIntoView(); }
        if (!card.classList.contains("is-active")) card.click();   /* её обработчик играет трек */
      }
    } else {
      var rels = document.querySelectorAll("#archiveList .rel");
      var wanted = norm(item.t.title);
      for (var i = 0; i < rels.length; i++) {
        var head = rels[i].querySelector(".rel-head");
        var title = rels[i].querySelector(".rel-title");
        if (title && norm(title.textContent) === wanted) {
          try { rels[i].scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e2) { rels[i].scrollIntoView(); }
          if (!rels[i].classList.contains("open") && head) head.click();
          break;
        }
      }
    }
    close();
  }

  function open() {
    topbar.classList.add("is-open");
    openBtn.setAttribute("aria-expanded", "true");
    setTimeout(function () { input.focus(); }, 0);
    if (input.value) render(input.value);
  }

  function close() {
    topbar.classList.remove("is-open");
    openBtn.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    panel.hidden = true;
    input.value = "";
    items = [];
    active = -1;
  }

  openBtn.addEventListener("click", open);
  if (closeBtn) closeBtn.addEventListener("click", close);

  input.addEventListener("input", function () {
    find(input.value);
    render(input.value);
  });

  input.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "Escape") { e.preventDefault(); close(); openBtn.focus(); return; }
    if (k === "ArrowDown") { e.preventDefault(); setActive(active + 1); return; }
    if (k === "ArrowUp") { e.preventDefault(); setActive(active - 1); return; }
    if (k === "Enter") {
      e.preventDefault();
      activate(items[active >= 0 ? active : 0]);
    }
  });

  list.addEventListener("click", function (e) {
    var row = e.target.closest ? e.target.closest(".search-item") : null;
    if (!row) return;
    activate(items[Number(row.getAttribute("data-idx"))]);
  });

  list.addEventListener("mousemove", function (e) {
    var row = e.target.closest ? e.target.closest(".search-item") : null;
    if (!row) return;
    var idx = Number(row.getAttribute("data-idx"));
    if (idx !== active) setActive(idx);
  });

  /* клик мимо шапки закрывает поиск (но не мешает карточкам и плееру) */
  document.addEventListener("click", function (e) {
    if (!topbar.classList.contains("is-open")) return;
    if (topbar.contains(e.target)) return;
    close();
  });

  /* «/» открывает поиск, как в почте; не мешает набору в полях и не срабатывает с модификаторами */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
    e.preventDefault();
    open();
  });
})();
