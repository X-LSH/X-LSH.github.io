/**
 * 浏览器冒烟：在真实 Chrome 里加载页面，把「渲染出来的东西」读回来断言。
 *
 * 这里验的不是 CSS 好不好看，而是那些肉眼看不出来的事：
 * 行数是否等于清单数、排序对不对、检视器是否真的跟着悬停切、
 * 筛选后可见数与检视器内容是否一致、窄屏有没有横向溢出。
 * 设计稿再漂亮，少一行也是坏页面。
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

const readRows = `JSON.stringify(Array.from(document.querySelectorAll('.index > li')).map(function(li){
  var a = li.querySelector('a.row');
  var r = a.getBoundingClientRect();
  return {
    href: a.getAttribute('href'),
    name: a.querySelector('.row__name').textContent.trim(),
    code: a.querySelector('.row__code').textContent.trim(),
    desc: a.querySelector('.row__desc').textContent.trim(),
    cat: a.querySelector('.row__cat').textContent.trim(),
    date: a.querySelector('.row__date').textContent.trim(),
    num: a.querySelector('.row__num').textContent.trim(),
    thumbShapes: a.querySelectorAll('.row__thumb svg path, .row__thumb svg circle, .row__thumb svg rect, .row__thumb svg ellipse').length,
    visible: !li.hidden,
    top: Math.round(r.top),
    height: Math.round(r.height)
  };
}))`;

const readInspector = `JSON.stringify({
  name: document.getElementById('inspector-name').textContent.trim(),
  num: document.getElementById('inspector-num').textContent.trim(),
  code: document.getElementById('inspector-code').textContent.trim(),
  desc: document.getElementById('inspector-desc').textContent.trim(),
  glyphShapes: document.querySelectorAll('#inspector-glyph svg path, #inspector-glyph svg circle, #inspector-glyph svg rect, #inspector-glyph svg ellipse').length,
  accent: getComputedStyle(document.getElementById('inspector-cover')).getPropertyValue('--accent').trim(),
  shown: getComputedStyle(document.querySelector('.inspector')).display !== 'none'
})`;

const visibleRows = `Array.from(document.querySelectorAll('.index > li')).filter(function(li){ return !li.hidden; }).length`;

try {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.setViewport(1440, 900);
  await cdp.navigate(APP_URL);

  // 一、页面本身没有跑错
  check("无 JS 异常", cdp.exceptions.length === 0, cdp.exceptions.join(" | ").slice(0, 120));
  check("无控制台错误", cdp.consoleErrors.length === 0, cdp.consoleErrors.join(" | ").slice(0, 120));

  // 二、行数与可见性
  const rows = JSON.parse(await cdp.eval(readRows));
  check("行数 = 清单数", rows.length === expectedSites.length, `${rows.length} vs ${expectedSites.length}`);
  check("全部行可见", rows.every((r) => r.visible));

  // 三、行与清单一一对应
  const wantHrefs = expectedSites.map((s) => s.url);
  const gotHrefs = rows.map((r) => r.href);
  const missing = wantHrefs.filter((h) => !gotHrefs.includes(h));
  const extra = gotHrefs.filter((h) => !wantHrefs.includes(h));
  const dup = gotHrefs.filter((h, i) => gotHrefs.indexOf(h) !== i);
  check("行与清单一一对应", missing.length === 0 && extra.length === 0 && dup.length === 0, `缺 ${missing.length} 多 ${extra.length} 重 ${dup.length}`);

  const badHost = rows.filter((r) => !/^https:\/\/x-lsh\.github\.io\/[a-z0-9-]+\/$/.test(r.href));
  check("链接都是合法站点地址", badHost.length === 0, badHost.map((r) => r.href).join(", ").slice(0, 100));

  // 四、文本都渲染出来了
  const badText = rows.filter(
    (r) =>
      !r.name || r.name === "—" || !r.code || r.desc.length < 8 ||
      !/^\d{4}\.\d{2}\.\d{2}$/.test(r.date) ||
      /undefined|NaN/.test(r.name + r.code + r.desc)
  );
  check("名称 / 英文 / 描述 / 日期都渲染出来", badText.length === 0, badText.map((r) => r.name).join(", ").slice(0, 100));

  // 五、编号连续，且按更新时间倒序
  const wantNums = expectedSites.map((_, i) => String(i + 1).padStart(2, "0"));
  const gotNums = rows.map((r) => r.num);
  check("编号连续无重复", gotNums.join() === wantNums.join(), gotNums.join(","));

  const sorted = expectedSites
    .slice()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  check(
    "按更新时间倒序",
    rows.every((r, i) => r.href === sorted[i].url),
    `${rows[0] && rows[0].href} vs ${sorted[0] && sorted[0].url}`
  );

  // 六、每行都有缩略图图形（窄屏才显示，但 DOM 里必须画好）
  const badThumb = rows.filter((r) => r.thumbShapes === 0);
  check("每行缩略图都有图形元素", badThumb.length === 0, badThumb.map((r) => r.name).join(",").slice(0, 80));

  // 七、检视器：默认显示第一行
  const insp0 = JSON.parse(await cdp.eval(readInspector));
  check("检视器可见", insp0.shown === true);
  check("检视器默认显示第一行", insp0.name === rows[0].name && insp0.num === "01", `${insp0.name} / ${insp0.num}`);
  check("检视器描述与第一行一致", insp0.desc === rows[0].desc);
  check("检视器图案已渲染", insp0.glyphShapes > 0, String(insp0.glyphShapes));
  check("检视器带主题色", /^#[0-9a-f]{6}$/i.test(insp0.accent), insp0.accent);

  // 八、鼠标悬停切换
  //     先滚动再移动指针：headless 下不先滚动的话，CDP 的 mouseMoved 有时不派发
  //     mouseenter（浏览器输入管道尚未被激活），这与页面逻辑无关。
  await cdp.eval(
    "document.querySelectorAll('.row')[3].scrollIntoView({ block: 'center' })"
  );
  await sleep(150);
  await cdp.mouseMoveTo(".index > li:nth-child(4) .row");
  await sleep(350);
  const inspHover = JSON.parse(await cdp.eval(readInspector));
  check("悬停第 4 行后检视器切换", inspHover.name === rows[3].name && inspHover.num === "04", `${inspHover.name} / ${inspHover.num}`);
  check("悬停后主题色跟着换", inspHover.accent !== insp0.accent, `${insp0.accent} → ${inspHover.accent}`);

  // 九、键盘聚焦也能切换（鼠标不是唯一入口）
  await cdp.eval("document.querySelectorAll('a.row')[6].focus()");
  await sleep(250);
  const inspFocus = JSON.parse(await cdp.eval(readInspector));
  check("键盘聚焦第 7 行后检视器切换", inspFocus.name === rows[6].name && inspFocus.num === "07", `${inspFocus.name} / ${inspFocus.num}`);

  // 十、统计口径
  const stats = JSON.parse(
    await cdp.eval(
      `JSON.stringify({
        total: document.getElementById('stat-total').textContent.trim(),
        kinds: document.getElementById('stat-kinds').textContent.trim(),
        updated: document.getElementById('stat-updated').textContent.trim(),
        online: document.getElementById('stat-online').textContent.trim(),
        buildDate: document.getElementById('build-date').textContent.trim(),
        stamp: document.getElementById('build-stamp').textContent.trim(),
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

  // 十一、筛选：数量正确，且检视器跟到筛选后的第一行
  //      先把指针挪到页眉空白处：上一段悬停测试把指针留在了第 4 行，
  //      筛选后浏览器会重算 hover 目标并再次切换检视器，污染这里的断言。
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
  await sleep(150);

  const byCat = expectedSites.reduce((acc, s) => {
    acc[s.category] = (acc[s.category] || 0) + 1;
    return acc;
  }, {});

  for (const [cat, n] of Object.entries(byCat)) {
    await cdp.click(`.filters__btn[data-filter="${cat}"]`);
    await sleep(120);
    const state = JSON.parse(
      await cdp.eval(
        `JSON.stringify({
          visible: ${visibleRows},
          pressed: document.querySelector('.filters__btn[data-filter="${cat}"]').getAttribute('aria-pressed'),
          others: Array.from(document.querySelectorAll('.filters__btn')).filter(function(b){return b.dataset.filter!=='${cat}';}).every(function(b){return b.getAttribute('aria-pressed')==='false';}),
          firstVisible: (function(){
            var li = Array.from(document.querySelectorAll('.index > li')).find(function(x){return !x.hidden;});
            return li ? li.querySelector('.row__name').textContent.trim() : '';
          })()
        })`
      )
    );
    const insp = JSON.parse(await cdp.eval(readInspector));
    check(
      `筛选「${cat}」得到 ${n} 件`,
      state.visible === n && state.pressed === "true" && state.others,
      `visible=${state.visible} pressed=${state.pressed}`
    );
    check(
      `筛选「${cat}」后检视器跟到首个可见行`,
      insp.name === state.firstVisible,
      `${insp.name} vs ${state.firstVisible}`
    );
  }

  await cdp.click('.filters__btn[data-filter="all"]');
  await sleep(120);
  const backAll = await cdp.eval(visibleRows);
  check("回到全部恢复完整列表", backAll === expectedSites.length, String(backAll));

  // 十二、桌面无横向滚动
  const overflow = await cdp.eval(
    `document.documentElement.scrollWidth - document.documentElement.clientWidth`
  );
  check("桌面端无横向溢出", overflow <= 0, `溢出 ${overflow}px`);

  // 十三、窄屏：检视器让位，缩略图补位，仍不溢出
  await cdp.setViewport(390, 844);
  await sleep(250);
  const mobile = JSON.parse(
    await cdp.eval(
      `JSON.stringify({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        inspectorShown: getComputedStyle(document.querySelector('.inspector')).display !== 'none',
        thumbShown: getComputedStyle(document.querySelector('.row__thumb')).display !== 'none',
        thumbSize: Math.round(document.querySelector('.row__thumb').getBoundingClientRect().width),
        rowWidth: Math.round(document.querySelector('a.row').getBoundingClientRect().width),
        listWidth: Math.round(document.getElementById('index-list').getBoundingClientRect().width)
      })`
    )
  );
  check("窄屏检视器隐藏", mobile.inspectorShown === false);
  check("窄屏缩略图补位", mobile.thumbShown === true && mobile.thumbSize >= 40, `宽 ${mobile.thumbSize}`);
  check("窄屏无横向溢出", mobile.overflow <= 0, `溢出 ${mobile.overflow}px`);
  check("行撑满列表宽度", mobile.rowWidth === mobile.listWidth, `${mobile.rowWidth} vs ${mobile.listWidth}`);

  await cdp.eval("window.scrollTo(0, 0)");
  await sleep(150);
  const mobileFold = await cdp.eval(
    `Math.round(document.querySelector('a.row').getBoundingClientRect().top)`
  );
  check("窄屏首屏露出第一行", mobileFold > 200 && mobileFold < 844, `y=${mobileFold}（视口 844）`);

  // 十四、键盘可达：第一个 Tab 落在跳过链接上
  await cdp.setViewport(1440, 900);
  await cdp.navigate(APP_URL);
  await cdp.eval("document.body.focus(); document.activeElement.blur();");
  await cdp.pressKey("Tab", "Tab", 9);
  await sleep(80);
  const firstFocus = await cdp.eval(
    `(document.activeElement && (document.activeElement.className || document.activeElement.tagName)) || 'none'`
  );
  check("首个 Tab 落在跳过链接", String(firstFocus).includes("skip"), String(firstFocus));

  // 十五、行可被指针命中（先滚到视口中央再取点）
  await cdp.eval("document.querySelector('a.row').scrollIntoView({ block: 'center' })");
  await sleep(150);
  const hit = await cdp.eval(
    `(function(){
      var a = document.querySelector('a.row');
      var r = a.getBoundingClientRect();
      var top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!(top && top.closest('a.row'));
    })()`
  );
  check("行中心可点击", hit === true, String(hit));

  // 十六、首屏就要露出目录
  await cdp.navigate(APP_URL);
  await cdp.eval("window.scrollTo(0, 0)");
  await sleep(200);
  const fold = await cdp.eval(`Math.round(document.querySelector('a.row').getBoundingClientRect().top)`);
  check("桌面首屏露出第一行", fold > 200 && fold < 900, `y=${fold}（视口 900）`);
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
