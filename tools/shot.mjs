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

for (const s of shots) {
  await cdp.setViewport(s.width, s.height);
  await cdp.navigate(`http://127.0.0.1:${PORT}/index.html`);
  await sleep(700);
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: s.full
  });
  const file = join(OUT, `${s.name}.png`);
  await writeFile(file, Buffer.from(data, "base64"));
  console.log(`已保存 ${file}`);
}

await cdp.send("Browser.close").catch(() => {});
await sleep(200);
proc.kill();
server.kill();
await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
