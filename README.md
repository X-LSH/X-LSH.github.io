# x-lsh.github.io

GitHub Pages 根站点：把所有散落在 `/repo/` 下的项目收成一张索引页。

- 线上地址：<https://x-lsh.github.io/>
- 形态：零构建、零运行时依赖、纯静态。改完代码直接就是线上内容。
- 定位：让访问者在 3 秒内知道这里有什么，并点进去。

## 目录

```
index.html            页面骨架（列表由脚本渲染，这里只有容器）
assets/css/           tokens → base → layout → cards 四层
assets/js/glyphs.js   12 个 48×48 标记，统一笔触
assets/js/app.js      渲染、筛选、统计
assets/js/sites.data.js   生成产物，勿手改
data/catalog.mjs      人工编目：名字、分类、配色、图案（唯一需要人写的地方）
data/sites.json       生成产物，勿手改
tools/sync.mjs        拉 GitHub → 探测线上 → 生成清单
tools/smoke.mjs       真实 Chrome 冒烟
tools/shot.mjs        改样式后目视自查
tools/serve.mjs       本地静态服务
```

## 加一个作品

1. 项目已部署到 `https://x-lsh.github.io/<repo>/`，且仓库开启了 Pages。
2. 在 `data/catalog.mjs` 里加一条，填 `repo / name / code / category / accent / glyph / description`。
3. `npm run sync` —— 它会去 GitHub 核对 Pages 状态、探测线上是否 200，然后把清单写出来。
4. `npm run smoke` —— 确认真实浏览器里卡片数、顺序、链接、筛选都对。
5. 提交推送。GitHub Pages 直接发布，没有构建步骤。

`glyph` 必须是 `assets/js/glyphs.js` 里已有的键。写错了不会报错，卡片会退化成没有图案的空框 —— 所以 `smoke` 会逐个检查每张卡片的图案是否画出来了。

## 为什么同步失败就不写盘

`sync` 的三条规矩：

- 编目了但线上打不开 → 报错并退出，不写文件。
- 仓库开了 Pages 却没编目 → 只警告（提醒你补一条）。
- 任何一个站探测不通 → 整个同步失败。

宁可让首页停在上一次的已知良好状态，也不要挂一条死链上去。这条规矩和 sun-globe 的 `build-data`、excel-lab 的 `validate` 是同一个思路：**能自动检查的事，不靠人记得**。

## 几个刻意的取舍

**视觉是「展览图录」，不是「卡片列表」。** 三个层次撑起结构：巨型标题立骨架、分类章节切段落、每张卡片上半部的色域承载作品。hub 自己的颜色退回中性灰阶，把颜色让给作品 —— 但每块色域只给 18% 的强度，多了 12 种颜色就会互相打架。

**每张封面右下那个出界的巨大序号是压到 10% 不透明度的。** 它第一版设成 22%，结果读者先看到 01、02、03，再看到作品名 —— 顺序反了。纹理和元素是两种东西，字号再大也不该越权。

**配色是手写的，不是自动抓取的。** 抓 `<meta name="theme-color">` 得到的是页面底色（大多是 `#0b1020` 这类深蓝黑），做成标记色会 12 个卡片全部一个颜色。所以 `accent` 由人指定，取值时保证对封面底色 `#181b21` 的对比度 ≥ 3:1（图形元素标准）。**同时避开紫粉系** —— 这是明确的偏好，不是审美随机。

**「最近更新」用的是仓库 `pushed_at`。** 这是最后一次 push 的时间，不是站点内容的发布时间。作为"最近动过"的代理够用，但不要当成发布日期看。

## 部署

仓库名必须是 `X-LSH.github.io`，Pages 来源设为 `main` 分支根目录。
换仓库名会丢掉根域名，变成 `/xxx/` 子路径。
