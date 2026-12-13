/**
 * 截图工具：改完样式后用来目视自查。
 *
 * 用法：
 *   node tools/shot.mjs            桌面 1440 整页
 *   node tools/shot.mjs --mobile   追加 390 宽窄屏
 *
 * 输出到 tools/shots/。注意必须先关闭缓存，否则改完 CSS 截到的还是旧图。
 */

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CDP, sleep } from "./cdp-lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT ?? 8092);
const DEBUG_PORT = Number(process.env.CDP_PORT ?? 9367);
const CHROME =
  process.env.CHROME_PATH ??
  "C:/Users/LSH/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe";

const OUT = join(ROOT, "tools/shots");
await mkdir(OUT, { recursive: true });

const server = spawn(process.execPath, [join(ROOT, "tools/serve.mjs")], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore"
});
for (let i = 0; i < 100; i += 1) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORT}/index.html`)).ok) break;
  } catch {
    /* 等待 */
  }
  await sleep(100);
}

const userDataDir = await mkdtemp(join(tmpdir(), "hub-shot-"));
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
    if ((await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).ok) break;
  } catch {
    /* 等待 */
  }
  await sleep(100);
}

const cdp = await CDP.connectPage(DEBUG_PORT);
await cdp.send("Page.enable");
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
await cdp.send("Runtime.enable");

const shots = [{ name: "desktop", width: 1440, height: 1000, full: true }];
if (process.argv.includes("--mobile")) {
  // 移动端只截首屏：整页长图缩放后细节全糊，看不出问题
  shots.push({ name: "mobile", width: 390, height: 844, full: false });
}
if (process.argv.includes("--fold")) {
  // 桌面首屏 1:1：整页图会被压缩到四分之一，字号和间距的判断必须靠这张
  shots.push({ name: "desktop-fold", width: 1440, height: 900, full: false });
  // 卡片细节：滚到内容区再截，看字距、行高、页脚对齐
  shots.push({ name: "desktop-detail", width: 1440, height: 760, full: false, clip: 560 });
}

// --hover=N：把指针移到第 N 行再截，用来验证检视器切换与行高亮
const hoverArg = process.argv.find((a) => a.startsWith("--hover="));
const hoverIndex = hoverArg ? Number(hoverArg.split("=")[1]) : 0;

for (const s of shots) {
  await cdp.setViewport(s.width, s.height);
  await cdp.navigate(`http://127.0.0.1:${PORT}/index.html`);
  await sleep(700);
  if (hoverIndex > 0 && s.width >= 1080) {
    await cdp.eval(
      `document.querySelectorAll('.row')[${hoverIndex - 1}].scrollIntoView({block:'center'})`
    );
    await sleep(150);
    // .row 是 li 里唯一的 a，nth-of-type 在这里数不到第 N 个，必须从 li 数
    await cdp.mouseMoveTo(`.index > li:nth-child(${hoverIndex}) .row`);
    await sleep(900);
  }
  // clip 是文档坐标，必须同时打开 captureBeyondViewport，否则视口外的部分截成空白
  const opts = { format: "png", captureBeyondViewport: s.full || Boolean(s.clip) };
  if (s.clip) opts.clip = { x: 0, y: s.clip, width: s.width, height: s.height, scale: 1 };
  const { data } = await cdp.send("Page.captureScreenshot", opts);
  const file = join(OUT, `${s.name}.png`);
  await writeFile(file, Buffer.from(data, "base64"));
  console.log(`已保存 ${file}`);
}

await cdp.send("Browser.close").catch(() => {});
await sleep(200);
proc.kill();
server.kill();
await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
