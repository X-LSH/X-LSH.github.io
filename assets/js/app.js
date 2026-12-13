/* 渲染与筛选。清单来自 tools/sync.mjs 生成的 sites.data.js，
   这里不做任何网络请求 —— 首屏必须是纯静态的。 */

(function () {
  "use strict";

  var CAT_LABEL = {
    tool: "工具",
    atmosphere: "氛围",
    game: "游戏",
    story: "叙事"
  };

  var data = window.SITES_DATA;
  var grid = document.getElementById("grid");
  var empty = document.getElementById("empty");
  var buttons = Array.prototype.slice.call(
    document.querySelectorAll(".filters__btn")
  );

  /* 低频状态播报：只在点击筛选后说一句话，不绑在高频区域上 */
  var status = document.createElement("p");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.appendChild(status);

  function fmtDate(iso) {
    if (!iso) return "—";
    return String(iso).slice(0, 10).replace(/-/g, ".");
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* 一件作品 = 一张完整的可点击卡片；内部不放任何别的可交互元素，
     否则嵌套交互会让键盘与读屏都变乱 */
  function buildCard(site, index) {
    var link = el("a", "card");
    link.href = site.url;
    link.style.setProperty("--accent", site.accent);
    link.dataset.category = site.category;

    var num = el("span", "card__index", String(index + 1).padStart(2, "0"));
    num.setAttribute("aria-hidden", "true");

    var glyph = el("span", "card__glyph");
    glyph.innerHTML = window.GLYPHS.render(site.glyph);
    if (!glyph.firstChild) {
      glyph.hidden = true; // 图案名拼错时不留空框
    }

    var foot = el("span", "card__foot");
    foot.appendChild(el("span", "card__cat", CAT_LABEL[site.category] || site.category));
    foot.appendChild(el("span", "card__date", fmtDate(site.updatedAt)));

    link.appendChild(num);
    link.appendChild(glyph);
    link.appendChild(el("h2", "card__name", site.name));
    if (site.code) link.appendChild(el("p", "card__code", site.code));
    link.appendChild(el("p", "card__desc", site.description));
    link.appendChild(foot);

    var item = el("li");
    item.dataset.category = site.category;
    item.appendChild(link);
    return item;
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

    var stamp = document.getElementById("build-stamp");
    if (stamp) {
      stamp.textContent = "清单生成于 " + fmtDate(data.generatedAt);
    }
  }

  function applyFilter(key, announce) {
    var shown = 0;
    Array.prototype.forEach.call(grid.children, function (item) {
      var match = key === "all" || item.dataset.category === key;
      item.hidden = !match;
      if (match) shown += 1;
    });

    empty.hidden = shown !== 0 || key === "all";
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.filter === key));
    });
    if (announce) {
      status.textContent =
        (key === "all" ? "显示全部" : "只看" + (CAT_LABEL[key] || key)) +
        "，共 " + shown + " 件";
    }
  }

  function boot() {
    if (!data || !Array.isArray(data.sites) || data.sites.length === 0) {
      empty.hidden = false;
      empty.textContent = "清单还没生成。先跑 npm run sync。";
      return;
    }

    var frag = document.createDocumentFragment();
    data.sites.forEach(function (site, i) {
      frag.appendChild(buildCard(site, i));
    });
    grid.appendChild(frag);

    fillStats(data.sites);

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyFilter(btn.dataset.filter, true);
      });
    });

    applyFilter("all", false);
  }

  boot();
})();
