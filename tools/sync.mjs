#!/usr/bin/env node
/**
 * 清单同步。
 *
 * 事实来自网络，表达来自 catalog.mjs，两者合并后生成页面用的数据。
 * 纪律：任何一个站在线探测不过，就不写盘并退出非零 ——
 * 宁可让 hub 停在上一次的已知良好状态，也不要把死链挂到首页。
 *
 * 用法：
 *   node tools/sync.mjs           生成并写入
 *   node tools/sync.mjs --check   只校验，不写盘（CI / 提交前）
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG, CATEGORY_ORDER, ORIGIN, OWNER } from "../data/catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TIMEOUT = 25_000;
const CHECK_ONLY = process.argv.includes("--check");

const failures = [];
const warnings = [];

async function fetchOwnerRepos() {
  const headers = { "User-Agent": "x-lsh-hub-sync", Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const url = `https://api.github.com/users/${OWNER}/repos?per_page=100&type=owner&sort=pushed`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText}`);

  const list = await res.json();
  const map = new Map();
  for (const r of list) {
    map.set(r.name, { hasPages: Boolean(r.has_pages), pushedAt: r.pushed_at });
  }
  return map;
}

async function probe(url) {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { "User-Agent": "x-lsh-hub-sync" }
  });
  const contentType = res.headers.get("content-type") || "";
  const body = await res.text();
  const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ""])[1]
    .replace(/\s+/g, " ")
    .trim();
  return { status: res.status, contentType, title, finalUrl: res.url };
}

function catWeight(category) {
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? 99 : i;
}

async function main() {
  console.log(`同步 ${OWNER} 的 Pages 站点…\n`);

  const repos = await fetchOwnerRepos();
  const catalogued = new Set(CATALOG.map((s) => s.repo));

  // 一、编目了但线上不该存在的（仓库没了 / Pages 关了）
  for (const site of CATALOG) {
    const meta = repos.get(site.repo);
    if (!meta) failures.push(`${site.repo}：仓库不存在或已改名`);
    else if (!meta.hasPages) failures.push(`${site.repo}：仓库没有开启 Pages`);
  }

  // 二、开了 Pages 却没编目的（下次会漏掉它）
  for (const [name, meta] of repos) {
    if (meta.hasPages && !catalogued.has(name)) {
      warnings.push(`未编目：${name} 已开启 Pages，但没有写进 data/catalog.mjs`);
    }
  }

  // 三、逐站探测：标题、状态码、内容类型
  const rows = [];
  for (const site of CATALOG) {
    const url = `${ORIGIN}/${site.repo}/`;
    try {
      const p = await probe(url);
      if (p.status !== 200) {
        failures.push(`${site.repo}：HTTP ${p.status}`);
        continue;
      }
      if (!/text\/html/i.test(p.contentType)) {
        failures.push(`${site.repo}：content-type 是 ${p.contentType || "空"}，不是 HTML`);
        continue;
      }
      if (!p.title) failures.push(`${site.repo}：页面没有 <title>`);

      rows.push({
        id: site.repo,
        name: site.name,
        code: site.code,
        description: site.description,
        category: site.category,
        accent: site.accent,
        glyph: site.glyph,
        url,
        updatedAt: (repos.get(site.repo)?.pushedAt || "").slice(0, 10),
        _title: p.title
      });
    } catch (err) {
      failures.push(`${site.repo}：探测失败 ${err.message}`);
    }
  }

  if (failures.length > 0) {
    console.error("同步中止，未写入任何文件：");
    for (const f of failures) console.error(`  × ${f}`);
    if (warnings.length) {
      console.error("\n另外：");
      for (const w of warnings) console.error(`  · ${w}`);
    }
    process.exit(1);
  }

  rows.sort(
    (a, b) =>
      catWeight(a.category) - catWeight(b.category) ||
      b.updatedAt.localeCompare(a.updatedAt) ||
      a.id.localeCompare(b.id)
  );

  const payload = {
    generatedAt: new Date().toISOString(),
    origin: ORIGIN,
    sites: rows.map(({ _title, ...rest }) => rest)
  };

  // 人读表
  for (const r of rows) {
    console.log(
      [
        "✓",
        r.updatedAt,
        r.category.padEnd(10),
        r.id.padEnd(20),
        r._title.slice(0, 34)
      ].join("  ")
    );
  }

  console.log(`\n共 ${rows.length} 站，全部 200。`);

  if (warnings.length) {
    console.log("\n提醒：");
    for (const w of warnings) console.log(`  · ${w}`);
  }

  if (CHECK_ONLY) {
    console.log("\n--check 模式：未写盘。");
    return;
  }

  const pretty = JSON.stringify(payload, null, 2);
  const generated = new Date().toISOString().replace("T", " ").slice(0, 19);

  writeFileSync(join(ROOT, "data/sites.json"), pretty + "\n", "utf8");
  writeFileSync(
    join(ROOT, "assets/js/sites.data.js"),
    `/* 由 tools/sync.mjs 于 ${generated} 生成，请勿手改。源数据见 data/sites.json */\n` +
      `window.SITES_DATA = ${pretty};\n`,
    "utf8"
  );

  console.log("\n已写入 data/sites.json 与 assets/js/sites.data.js");
}

main().catch((err) => {
  console.error(`同步失败：${err.message}`);
  process.exit(1);
});
