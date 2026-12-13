/* 渲染与筛选。
   页面骨架由 tools/sync.mjs 生成的清单驱动 —— 这里不发任何请求。
   版式：最新的一件单独提为特稿，其余按分类切成章节，编号全局连续。 */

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
  var featureSection = document.getElementById("feature");
  var featureSlot = document.getElementById("feature-slot");
  var buttons = Array.prototype.slice.call(
    document.querySelectorAll(".filters__btn")
  );
  var sections = [];
  var featureSite = null;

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

  /* 一张卡片是完整的一个链接，内部不放其他可交互元素 */
  function buildCard(site, index, variant) {
    var link = el("a", "card" + (variant ? " card--" + variant : ""));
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
    foot.appendChild(el("span", "card__cat", catName(site.category)));
    foot.appendChild(el("span", "card__date", fmtDate(site.updatedAt)));

    link.appendChild(cover);
    link.appendChild(body);
    link.appendChild(foot);

    var item = el("li");
    item.dataset.category = site.category;
    item.appendChild(link);
    return item;
  }

  function sectionHead(name, en, count) {
    var head = el("h3", "section-head");
    var tick = el("span", "section-head__tick");
    tick.setAttribute("aria-hidden", "true");
    head.appendChild(tick);
    head.appendChild(el("span", "section-head__name", name));
    if (en) head.appendChild(el("span", "section-head__en", en));
    var line = el("span", "section-head__line");
    line.setAttribute("aria-hidden", "true");
    head.appendChild(line);
    if (count != null) {
      head.appendChild(el("span", "section-head__count", String(count)));
    }
    return head;
  }

  function buildGroup(key, items, startIndex) {
    var meta = CAT_META[key] || { name: key, en: "" };

    var section = el("section", "group");
    section.dataset.category = key;
    section.appendChild(sectionHead(meta.name, meta.en, items.length));

    var list = el("ul", "grid");
    items.forEach(function (site, i) {
      list.appendChild(buildCard(site, startIndex + i));
    });
    section.appendChild(list);
    return section;
  }

  function renderFeature(site) {
    featureSite = site;
    featureSection.hidden = false;
    featureSection.dataset.category = site.category;

    var list = el("ul", "grid");
    list.className = "grid grid--feature";
    list.appendChild(buildCard(site, 0, "feature"));
    featureSlot.appendChild(list);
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

    if (featureSite) {
      var showFeature = key === "all" || featureSite.category === key;
      featureSection.hidden = !showFeature;
      if (showFeature) shown += 1;
    }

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

    /* 特稿 = 最近更新的那一件。自动选而不是写死，
       否则每次同步后都要记得手动改一次。 */
    var showcase = data.sites.reduce(function (best, s) {
      return !best || s.updatedAt > best.updatedAt ? s : best;
    }, null);
    renderFeature(showcase);

    var rest = data.sites.filter(function (s) {
      return s !== showcase;
    });

    /* sync 已按「分类顺序 + 组内更新时间倒序」排好，这里只顺序切段 */
    var groups = [];
    var byKey = {};
    rest.forEach(function (site) {
      if (!byKey[site.category]) {
        byKey[site.category] = { key: site.category, items: [] };
        groups.push(byKey[site.category]);
      }
      byKey[site.category].items.push(site);
    });

    var frag = document.createDocumentFragment();
    var index = 1; // 01 已被特稿占用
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
