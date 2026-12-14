/* 渲染与筛选。
   清单来自 tools/sync.mjs 生成的 sites.data.js —— 这里不发任何请求。

   版式是一份目录：12 行，每行一件作品，按更新时间倒序。
   右侧检视器是唯一的「图」，内容随悬停行切换；
   窄屏放不下检视器时，每行自带一枚缩略图。 */

(function () {
  "use strict";

  var CAT_META = {
    tool: { name: "工具" },
    atmosphere: { name: "氛围" },
    story: { name: "叙事" },
    game: { name: "游戏" }
  };

  var data = window.SITES_DATA;
  var list = document.getElementById("index-list");
  var empty = document.getElementById("empty");
  var buttons = Array.prototype.slice.call(
    document.querySelectorAll(".filters__btn")
  );
  var rows = [];
  var current = null;
  var currentLink = null;

  var inspector = {
    frame: document.getElementById("inspector-frame"),
    cover: document.getElementById("inspector-cover"),
    glyph: document.getElementById("inspector-glyph"),
    num: document.getElementById("inspector-num"),
    name: document.getElementById("inspector-name"),
    code: document.getElementById("inspector-code"),
    desc: document.getElementById("inspector-desc")
  };

  /* 低频播报：只在点击筛选后说一句，不挂在会频繁变化的区域上 */
  var status = document.createElement("p");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.appendChild(status);

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    return String(iso).slice(0, 10).replace(/-/g, ".");
  }

  function catName(key) {
    return CAT_META[key] ? CAT_META[key].name : key;
  }

  /* 整行就是一个链接；内部不放其他可交互元素 */
  function buildRow(site, index) {
    var link = el("a", "row");
    link.href = site.url;
    link.style.setProperty("--accent", site.accent);

    var num = el("span", "row__num", String(index + 1).padStart(2, "0"));
    num.setAttribute("aria-hidden", "true");

    var main = el("span", "row__main");
    main.appendChild(el("span", "row__name", site.name));
    main.appendChild(el("span", "row__code", site.code));
    main.appendChild(el("span", "row__desc", site.description));

    var thumb = el("span", "row__thumb");
    thumb.setAttribute("aria-hidden", "true");
    thumb.innerHTML = window.GLYPHS.render(site.glyph);

    var arrow = el("span", "row__arrow");
    arrow.setAttribute("aria-hidden", "true");

    /* 分类与日期包一层：宽屏用 display:contents 让它们各自占一列，
       窄屏则变成一行 flex —— 比靠 margin-left 错位稳，分类名变长也不会重叠 */
    var meta = el("span", "row__meta");
    meta.appendChild(el("span", "row__cat", catName(site.category)));
    var date = el("time", "row__date", fmtDate(site.updatedAt));
    if (site.updatedAt) date.dateTime = site.updatedAt;
    meta.appendChild(date);

    link.appendChild(num);
    link.appendChild(main);
    link.appendChild(thumb);
    link.appendChild(meta);
    link.appendChild(arrow);

    /* 鼠标与键盘走同一套反馈 */
    link.addEventListener("mouseenter", function () {
      show(site, index);
    });
    link.addEventListener("focus", function () {
      show(site, index);
    });

    var item = el("li");
    item.dataset.category = site.category;
    item._link = link;
    item.appendChild(link);
    return item;
  }

  function show(site, index) {
    if (current === site) return;
    current = site;

    if (currentLink) currentLink.classList.remove("is-current");
    currentLink = rows[index] ? rows[index]._link : null;
    if (currentLink) currentLink.classList.add("is-current");

    inspector.cover.style.setProperty("--accent", site.accent);
    inspector.glyph.innerHTML = window.GLYPHS.render(site.glyph);
    inspector.num.textContent = String(index + 1).padStart(2, "0");
    inspector.name.textContent = site.name;
    inspector.code.textContent = site.code + " · " + catName(site.category);
    inspector.desc.textContent = site.description;

    /* 重启淡入动画：先摘类再强制回流 */
    inspector.frame.classList.remove("is-swapping");
    void inspector.frame.offsetWidth;
    inspector.frame.classList.add("is-swapping");
  }

  function fillStats(sites) {
    var kinds = {};
    var newest = "";
    sites.forEach(function (s) {
      kinds[s.category] = true;
      if (s.updatedAt && s.updatedAt > newest) newest = s.updatedAt;
    });

    document.getElementById("stat-total").textContent = String(sites.length);
    document.getElementById("stat-kinds").textContent = String(
      Object.keys(kinds).length
    );
    document.getElementById("stat-updated").textContent = fmtDate(newest);
    document.getElementById("stat-online").textContent =
      sites.length + "/" + sites.length;

    var buildDate = document.getElementById("build-date");
    if (buildDate) {
      buildDate.textContent = String(data.generatedAt || "").slice(0, 4) || "—";
    }
    var stamp = document.getElementById("build-stamp");
    if (stamp) stamp.textContent = "清单生成于 " + fmtDate(data.generatedAt);

    buttons.forEach(function (btn) {
      var key = btn.dataset.filter;
      var n =
        key === "all"
          ? sites.length
          : sites.filter(function (s) {
              return s.category === key;
            }).length;
      var slot = btn.querySelector(".filters__count");
      if (slot) slot.textContent = String(n);
    });
  }

  function applyFilter(key, announce) {
    var shown = 0;
    rows.forEach(function (item) {
      var match = key === "all" || item.dataset.category === key;
      item.hidden = !match;
      if (match) shown += 1;
    });

    /* 检视器跟着筛选后的第一行，否则会停在一件已经被隐藏的作品上 */
    for (var i = 0; i < rows.length; i += 1) {
      if (!rows[i].hidden) {
        show(rows[i]._site, rows[i]._index);
        break;
      }
    }

    empty.hidden = shown !== 0 || key === "all";
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.filter === key));
    });

    if (announce) {
      status.textContent =
        (key === "all" ? "显示全部" : "只看" + catName(key)) +
        "，共 " + shown + " 件";
    }
  }

  function boot() {
    if (!data || !Array.isArray(data.sites) || data.sites.length === 0) {
      empty.hidden = false;
      empty.textContent = "清单还没生成。先跑 npm run sync。";
      return;
    }

    var sorted = data.sites.slice().sort(function (a, b) {
      return (
        String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
        a.id.localeCompare(b.id)
      );
    });

    var frag = document.createDocumentFragment();
    sorted.forEach(function (site, i) {
      var item = buildRow(site, i);
      item._site = site;
      item._index = i;
      rows.push(item);
      frag.appendChild(item);
    });
    list.appendChild(frag);

    fillStats(data.sites);

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyFilter(btn.dataset.filter, true);
      });
    });

    if (rows.length > 0) show(rows[0]._site, rows[0]._index);
    applyFilter("all", false);
  }

  boot();
})();
