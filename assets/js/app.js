/* 渲染与筛选。
   页面骨架由 tools/sync.mjs 生成的清单驱动 —— 这里不发任何请求，
   首屏必须是纯静态的。12 件作品按分类切成四段，编号全局连续。 */

(function () {
  "use strict";

  var CAT_META = {
    tool: { name: "工具", en: "Tools" },
    atmosphere: { name: "氛围", en: "Atmosphere" },
    story: { name: "叙事", en: "Narrative" },
    game: { name: "游戏", en: "Games" }
  };

  var data = window.SITES_DATA;
  var host = document.getElementById("groups");
  var empty = document.getElementById("empty");
  var buttons = Array.prototype.slice.call(
    document.querySelectorAll(".filters__btn")
  );
  var sections = [];

  /* 低频播报：只在点击筛选后说一句，不挂在会频繁变化区域上 */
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

  /* 一张卡片是完整的一个链接；内部不放其他可交互元素，
     否则键盘与读屏的层级会乱 */
  function buildCard(site, index) {
    var link = el("a", "card");
    link.href = site.url;
    link.style.setProperty("--accent", site.accent);

    var cover = el("div", "card__cover");
    cover.setAttribute("aria-hidden", "true");
    var glyph = el("span", "card__glyph");
    glyph.innerHTML = window.GLYPHS.render(site.glyph);
    cover.appendChild(glyph);
    cover.appendChild(
      el("span", "card__num", String(index + 1).padStart(2, "0"))
    );

    var body = el("div", "card__body");
    body.appendChild(el("h4", "card__name", site.name));
    body.appendChild(el("p", "card__code", site.code));
    body.appendChild(el("p", "card__desc", site.description));

    var foot = el("div", "card__foot");
    foot.appendChild(
      el("span", "card__cat", CAT_META[site.category]
        ? CAT_META[site.category].name
        : site.category)
    );
    foot.appendChild(el("span", "card__date", fmtDate(site.updatedAt)));

    link.appendChild(cover);
    link.appendChild(body);
    link.appendChild(foot);

    var item = el("li");
    item.appendChild(link);
    return item;
  }

  function buildGroup(key, items, startIndex) {
    var meta = CAT_META[key] || { name: key, en: "" };

    var section = el("section", "group");
    section.dataset.category = key;

    var head = el("h3", "group__head");
    head.appendChild(el("span", "group__name", meta.name));
    if (meta.en) head.appendChild(el("span", "group__en", meta.en));
    var rule = el("span", "group__line");
    rule.setAttribute("aria-hidden", "true");
    head.appendChild(rule);
    head.appendChild(el("span", "group__count", String(items.length)));
    section.appendChild(head);

    var list = el("ul", "grid");
    items.forEach(function (site, i) {
      list.appendChild(buildCard(site, startIndex + i));
    });
    section.appendChild(list);
    return section;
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
    sections.forEach(function (section) {
      var match = key === "all" || section.dataset.category === key;
      section.hidden = !match;
      if (match) shown += section.querySelectorAll(".grid > li").length;
    });

    empty.hidden = shown !== 0 || key === "all";
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.filter === key));
    });

    if (announce) {
      status.textContent =
        (key === "all" ? "显示全部" : "只看" + (CAT_META[key] ? CAT_META[key].name : key)) +
        "，共 " + shown + " 件";
    }
  }

  function boot() {
    if (!data || !Array.isArray(data.sites) || data.sites.length === 0) {
      empty.hidden = false;
      empty.textContent = "清单还没生成。先跑 npm run sync。";
      return;
    }

    /* sync 已按「分类顺序 + 组内更新时间倒序」排好，
       这里只需顺序切段，不重排 */
    var groups = [];
    var byKey = {};
    data.sites.forEach(function (site) {
      if (!byKey[site.category]) {
        byKey[site.category] = { key: site.category, items: [] };
        groups.push(byKey[site.category]);
      }
      byKey[site.category].items.push(site);
    });

    var frag = document.createDocumentFragment();
    var index = 0;
    groups.forEach(function (g) {
      frag.appendChild(buildGroup(g.key, g.items, index));
      index += g.items.length;
    });
    host.appendChild(frag);

    sections = Array.prototype.slice.call(host.querySelectorAll(".group"));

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
