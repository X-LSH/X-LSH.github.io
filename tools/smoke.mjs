/**
 * 浏览器冒烟：在真实 Chrome 里加载页面，把「渲染出来的东西」读回来断言。
 *
 * 这里验的不是 CSS 好不好看，而是那些肉眼看不出来的事：
 * 卡片数是否等于清单数、顺序是否一致、图案有没有渲染、筛选后可见数对不对、
 * 窄屏有没有横向溢出。设计稿再漂亮，少一张卡片也是坏页面。
 *
 * 用法：
 *   node tools/smoke.mjs                     本地起服务并测试
 *   APP_URL=https://x-lsh.github.io/ node tools/smoke.mjs   对线上跑
 */

import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CDP, sleep } from "./cdp-lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT ?? 8091);
const APP_URL = process.env.APP_URL ?? `http://127.0.0.1:${PORT}/index.html`;
const ONLINE = Boolean(process.env.APP_URL);
const DEBUG_PORT = Number(process.env.CDP_PORT ?? 9366);
const CHROME =
  process.env.CHROME_PATH ??
  "C:/Users/LSH/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function waitForServer(url, tries = 100) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(800) });
      if (res.ok) return;
    } catch {
      /* 还没起来 */
    }
    await sleep(100);
  }
  throw new Error("本地服务在 10 秒内未就绪");
}

async function launchBrowser() {
  const userDataDir = await mkdtemp(join(tmpdir(), "hub-"));
  const proc = spawn(
    CHROME,
    [
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--disable-dev-shm-usage",
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  for (let i = 0; i < 150; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) return { proc, userDataDir };
    } catch {
      /* 继续等 */
    }
    await sleep(100);
  }
  throw new Error("浏览器在 15 秒内未就绪");
}

const expected = JSON.parse(
  await readFile(join(ROOT, "data/sites.json"), "utf8")
);
const expectedSites = expected.sites;

let server = null;
if (!ONLINE) {
  server = spawn(process.execPath, [join(ROOT, "tools/serve.mjs")], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: "ignore"
  });
  await waitForServer(`http://127.0.0.1:${PORT}/index.html`);
}

const { proc, userDataDir } = await launchBrowser();
const cdp = await CDP.connectPage(DEBUG_PORT);

const readCards = `JSON.stringify(Array.from(document.querySelectorAll('.grid > li')).map(function(li){
  var a = li.querySelector('a.card');
  var r = a.getBoundingClientRect();
  var cover = a.querySelector('.card__cover');
  return {
    href: a.getAttribute('href'),
    name: a.querySelector('.card__name').textContent.trim(),
    desc: a.querySelector('.card__desc').textContent.trim(),
    glyphShapes: a.querySelectorAll('.card__cover svg path, .card__cover svg circle, .card__cover svg rect, .card__cover svg ellipse').length,
    num: a.querySelector('.card__num').textContent.trim(),
    coverH: cover ? Math.round(cover.getBoundingClientRect().height) : 0,
    accent: getComputedStyle(a).getPropertyValue('--accent').trim(),
    visible: !(li.closest('.group') || li.closest('.feature')).hidden,
    width: Math.round(r.width)
  };
}))`;

const readGroups = `JSON.stringify(Array.from(document.querySelectorAll('.group')).map(function(s){
  return {
    key: s.dataset.category,
    name: (s.querySelector('.section-head__name') || {}).textContent || '',
    count: Number((s.querySelector('.section-head__count') || {}).textContent),
    cards: s.querySelectorAll('.grid > li').length
  };
}))`;

const visibleCards = `Array.from(document.querySelectorAll('.grid > li')).filter(function(li){ var sec = li.closest('.group') || li.closest('.feature'); return sec && !sec.hidden; }).length`;

try {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.setViewport(1440, 900);
  await cdp.navigate(APP_URL);

  // 一、页面本身没有跑错
  check(
    "无 JS 异常",
    cdp.exceptions.length === 0,
    cdp.exceptions.join(" | ").slice(0, 120)
  );
  check(
    "无控制台错误",
    cdp.consoleErrors.length === 0,
    cdp.consoleErrors.join(" | ").slice(0, 120)
  );

  // 二、卡片数量与清单一致
  const cards = JSON.parse(await cdp.eval(readCards));
  check("卡片数 = 清单数", cards.length === expectedSites.length, `${cards.length} vs ${expectedSites.length}`);
  check("全部卡片可见", cards.every((c) => c.visible));

  // 三、卡片与清单一一对应。特稿被提到最前，所以只校验集合与唯一性
  const wantHrefs = expectedSites.map((s) => s.url);
  const gotHrefs = cards.map((c) => c.href);
  const missing = wantHrefs.filter((h) => !gotHrefs.includes(h));
  const extra = gotHrefs.filter((h) => !wantHrefs.includes(h));
  const dup = gotHrefs.filter((h, i) => gotHrefs.indexOf(h) !== i);
  check(
    "卡片与清单一一对应",
    missing.length === 0 && extra.length === 0 && dup.length === 0,
    `缺 ${missing.length} 多 ${extra.length} 重 ${dup.length}`
  );
  const badHost = cards.filter((c) => !/^https:\/\/x-lsh\.github\.io\/[a-z0-9-]+\/$/.test(c.href));
  check("链接都是合法站点地址", badHost.length === 0, badHost.map((c) => c.href).join(", ").slice(0, 100));

  // 四、文本非空且不是占位符
  const badText = cards.filter(
    (c) => !c.name || c.name === "—" || c.desc.length < 8 || /undefined|NaN/.test(c.name + c.desc)
  );
  check("名称与描述都渲染出来", badText.length === 0, badText.map((c) => c.name).join(", ").slice(0, 100));

  // 五、每个图案真的画出来了（图案名拼错会退化成空框）
  const badGlyph = cards.filter((c) => c.glyphShapes === 0);
  check("每个封面都有图形元素", badGlyph.length === 0, badGlyph.map((c) => c.href).join(", ").slice(0, 100));

  const badAccent = cards.filter((c) => !/^#[0-9a-f]{6}$/i.test(c.accent));
  check("每张卡都带上了主题色", badAccent.length === 0, badAccent.map((c) => c.accent).join(",").slice(0, 80));

  const badCover = cards.filter((c) => c.coverH < 100);
  check("封面区高度生效", badCover.length === 0, badCover.map((c) => c.coverH).join(",").slice(0, 80));

  // 六、编号从 01 连续到 N，不重不漏（特稿占 01）
  const gotNums = cards.map((c) => c.num).sort();
  const wantNums = expectedSites.map((_, i) => String(i + 1).padStart(2, "0")).sort();
  check("图录编号连续无重复", gotNums.join() === wantNums.join(), gotNums.join(","));

  // 七、特稿必须是最近更新的那一件，且横向铺开
  const newest = expectedSites.reduce(
    (best, s) => (!best || s.updatedAt > best.updatedAt ? s : best),
    null
  );
  const feat = JSON.parse(
    await cdp.eval(
      `JSON.stringify((function(){
        var a = document.querySelector('.card--feature');
        if (!a) return null;
        var r = a.getBoundingClientRect();
        var c = a.querySelector('.card__cover').getBoundingClientRect();
        return { href: a.href, w: Math.round(r.width), coverW: Math.round(c.width),
                 num: a.querySelector('.card__num').textContent.trim() };
      })())`
    )
  );
  check("特稿存在", Boolean(feat && feat.href), feat ? feat.href : "none");
  check("特稿是最近更新的作品", feat && feat.href === newest.url, `${feat && feat.href} vs ${newest.url}`);
  check("特稿编号为 01", feat && feat.num === "01", feat && feat.num);
  check(
    "特稿横向铺开（封面不足一半宽）",
    feat && feat.w > 900 && feat.coverW < feat.w * 0.5,
    feat ? `卡宽 ${feat.w} 封面 ${feat.coverW}` : "none"
  );

  // 八、分组：数量、标题、组内计数三者一致
  const groups = JSON.parse(await cdp.eval(readGroups));
  const groupKeys = expectedSites.reduce((acc, s) => {
    if (!acc.includes(s.category)) acc.push(s.category);
    return acc;
  }, []);
  check(
    "分组数 = 清单的分类数",
    groups.length === groupKeys.length,
    `${groups.length} vs ${groupKeys.length}`
  );
  check(
    "分组顺序与清单一致",
    groups.map((g) => g.key).join(",") === groupKeys.join(","),
    groups.map((g) => g.key).join(",")
  );
  const badGroups = groups.filter(
    (g) => !g.name || g.count !== g.cards || g.cards === 0
  );
  check("每组标题、计数、卡片数一致", badGroups.length === 0, JSON.stringify(badGroups).slice(0, 120));
  check(
    "组内卡片数之和 + 特稿 = 总数",
    groups.reduce((a, g) => a + g.cards, 0) + 1 === expectedSites.length,
    `${groups.reduce((a, g) => a + g.cards, 0)} + 1 vs ${expectedSites.length}`
  );

  // 九、统计口径
  const stats = JSON.parse(
    await cdp.eval(
      `JSON.stringify({
        total: document.getElementById('stat-total').textContent.trim(),
        kinds: document.getElementById('stat-kinds').textContent.trim(),
        updated: document.getElementById('stat-updated').textContent.trim(),
        online: document.getElementById('stat-online').textContent.trim(),
        buildDate: document.getElementById('build-date').textContent.trim(),
        stamp: document.getElementById('build-stamp').textContent.trim(),
        counts: Array.from(document.querySelectorAll('.filters__count')).map(function(n){return n.textContent.trim();}),
        sum: Array.from(document.querySelectorAll('.filters__count')).slice(1).reduce(function(a,n){return a+Number(n.textContent);},0)
      })`
    )
  );
  check("作品数正确", stats.total === String(expectedSites.length), stats.total);
  check("分类计数之和 = 作品数", stats.sum === expectedSites.length, `${stats.sum} vs ${expectedSites.length}`);
  check("最近更新有日期", /^\d{4}\.\d{2}\.\d{2}$/.test(stats.updated), stats.updated);
  check("在线计数等于总数", stats.online === `${expectedSites.length}/${expectedSites.length}`, stats.online);
  check("报头年份已填", /^\d{4}$/.test(stats.buildDate), stats.buildDate);
  check("生成时间已展示", /清单生成于 \d{4}\.\d{2}\.\d{2}/.test(stats.stamp), stats.stamp);

  // 十、筛选真的起作用
  const byCat = expectedSites.reduce((acc, s) => {
    acc[s.category] = (acc[s.category] || 0) + 1;
    return acc;
  }, {});

  for (const [cat, n] of Object.entries(byCat)) {
    await cdp.click(`.filters__btn[data-filter="${cat}"]`);
    await sleep(80);
    const state = JSON.parse(
      await cdp.eval(
        `JSON.stringify({
          visible: ${visibleCards},
          sections: Array.from(document.querySelectorAll('.group')).filter(function(s){return !s.hidden;}).length,
          pressed: document.querySelector('.filters__btn[data-filter="${cat}"]').getAttribute('aria-pressed'),
          others: Array.from(document.querySelectorAll('.filters__btn')).filter(function(b){return b.dataset.filter!=='${cat}';}).every(function(b){return b.getAttribute('aria-pressed')==='false';})
        })`
      )
    );
    check(
      `筛选「${cat}」得到 ${n} 件`,
      state.visible === n && state.sections === 1 && state.pressed === "true" && state.others,
      `visible=${state.visible} sections=${state.sections} pressed=${state.pressed}`
    );
  }

  await cdp.click('.filters__btn[data-filter="all"]');
  await sleep(80);
  const backAll = await cdp.eval(visibleCards);
  check("回到全部恢复完整列表", backAll === expectedSites.length, String(backAll));

  // 八、首屏无横向滚动
  const overflow = await cdp.eval(
    `document.documentElement.scrollWidth - document.documentElement.clientWidth`
  );
  check("桌面端无横向溢出", overflow <= 0, `溢出 ${overflow}px`);

  // 九、窄屏：单列且仍不溢出
  await cdp.setViewport(390, 844);
  await sleep(200);
  const mobile = JSON.parse(
    await cdp.eval(
      `JSON.stringify({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        widths: Array.from(document.querySelectorAll('.grid > li')).map(function(li){return Math.round(li.getBoundingClientRect().width);}),
        gridWidth: Math.round(document.querySelector('.grid').getBoundingClientRect().width)
      })`
    )
  );
  const singleColumn = new Set(mobile.widths).size === 1;
  check("窄屏单列排版", singleColumn, `宽度种类 ${new Set(mobile.widths).size}`);
  check("窄屏无横向溢出", mobile.overflow <= 0, `溢出 ${mobile.overflow}px`);
  check("卡片撑满网格宽度", mobile.widths[0] === mobile.gridWidth, `${mobile.widths[0]} vs ${mobile.gridWidth}`);

  // 窄屏同样要在首屏见到第一张卡片，否则用户以为下面是空的
  const mobileFold = await cdp.eval(
    `(function(){
      window.scrollTo(0, 0);
      var a = document.querySelector('a.card');
      return Math.round(a.getBoundingClientRect().top);
    })()`
  );
  check("窄屏首屏露出第一张卡片", mobileFold > 200 && mobileFold < 844, `y=${mobileFold}（视口 844）`);

  // 十、键盘可达：第一个 Tab 落在跳过链接上
  await cdp.setViewport(1440, 900);
  await cdp.navigate(APP_URL);
  await cdp.eval("document.body.focus(); document.activeElement.blur();");
  await cdp.pressKey("Tab", "Tab", 9);
  await sleep(80);
  const firstFocus = await cdp.eval(
    `(document.activeElement && (document.activeElement.className || document.activeElement.tagName)) || 'none'`
  );
  check("首个 Tab 落在跳过链接", String(firstFocus).includes("skip"), String(firstFocus));

  // 十一、卡片可被指针命中（无覆盖物挡住）
  //     先滚到视口中央再取点：elementFromPoint 对屏幕外坐标一律返回 null
  await cdp.eval(
    "document.querySelector('a.card').scrollIntoView({ block: 'center' })"
  );
  await sleep(150);
  const hit = await cdp.eval(
    `(function(){
      var a = document.querySelector('a.card');
      var r = a.getBoundingClientRect();
      var top = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
      return !!(top && top.closest('a.card'));
    })()`
  );
  check("卡片中心可点击", hit === true, String(hit));

  // 十二、首屏就能看到作品：报头不能高到把内容全推到折叠线以下
  await cdp.navigate(APP_URL);
  await cdp.eval("window.scrollTo(0, 0)");
  await sleep(200);
  const aboveFold = await cdp.eval(
    `(function(){
      var a = document.querySelector('a.card');
      var r = a.getBoundingClientRect();
      return Math.round(r.top);
    })()`
  );
  check(
    "首屏露出第一张卡片",
    aboveFold > 200 && aboveFold < 900,
    `首卡顶部 y=${aboveFold}（视口 900）`
  );
} finally {
  try {
    await cdp.send("Browser.close");
  } catch {
    /* 忽略 */
  }
  await sleep(200);
  proc.kill();
  await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  if (server) server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("失败项：" + failed.map((r) => r.name).join("、"));
  process.exit(1);
}
