/* 每件作品的标记 —— 48×48 网格，统一 stroke 规则，颜色继承卡片的 accent。
   这里刻意不用图标库：12 个图形要能被同一种笔触画出来，
   混进外部图标的粗细差异会立刻看得出来。 */

(function () {
  "use strict";

  var GLYPHS = {
    /* 四根月供柱 + 一条上扬的余额曲线 */
    "loan-columns":
      '<path d="M9 40V29M19 40V24M29 40V33M39 40V16"/>' +
      '<path d="M9 22l10-4 10 6 10-11" opacity=".5"/>',

    /* 单元格网格 + 一道分隔 */
    "sheet-grid":
      '<rect x="9" y="11" width="30" height="26" rx="2.5"/>' +
      '<path d="M9 19.5h30M9 28h30M20 11v26"/>',

    /* 球体：赤道 + 一条经线 */
    "sphere":
      '<circle cx="24" cy="24" r="14"/>' +
      '<path d="M10 24h28"/>' +
      '<ellipse cx="24" cy="24" rx="6" ry="14"/>',

    /* 3×3 还原态 */
    "cube-nine":
      '<rect x="10" y="10" width="28" height="28" rx="3"/>' +
      '<path d="M19.3 10v28M28.6 10v28M10 19.3h28M10 28.6h28"/>',

    /* 华容道：一大两小 */
    "sliding-blocks":
      '<rect x="7" y="7" width="18" height="27" rx="2.5"/>' +
      '<rect x="28" y="7" width="13" height="12" rx="2.5"/>' +
      '<rect x="28" y="22" width="13" height="19" rx="2.5"/>',

    /* 搜索节点与边 */
    "node-graph":
      '<circle cx="12" cy="34" r="4"/>' +
      '<circle cx="24" cy="13" r="4"/>' +
      '<circle cx="37" cy="30" r="4"/>' +
      '<path d="M15.2 31.2 20.8 16M27.4 16.4l6.4 11"/>',

    /* 扫描扇区 */
    "sweep":
      '<path d="M24 24V9a15 15 0 0 1 10.6 4.4Z" fill="currentColor" stroke="none" opacity=".22"/>' +
      '<circle cx="24" cy="24" r="15"/>' +
      '<circle cx="24" cy="24" r="7.5"/>' +
      '<path d="M24 24V9"/>',

    /* 屋顶轮廓 */
    "roof":
      '<path d="M5 23 24 8l19 15"/>' +
      '<path d="M11 22v18h26V22"/>' +
      '<rect x="20" y="28" width="8" height="12" rx="1.5"/>',

    /* 地平线 + 半轮太阳 */
    "horizon":
      '<path d="M4 29h40"/>' +
      '<path d="M15 29a9 9 0 0 1 18 0"/>' +
      '<path d="M8 36h32M14 43h20"/>',

    /* 替换：明文框 → 密文框 */
    "substitute":
      '<rect x="6" y="15" width="13" height="15" rx="2.5"/>' +
      '<rect x="29" y="18" width="13" height="15" rx="2.5"/>' +
      '<path d="M21 22h6M24 19l3 3-3 3"/>',

    /* 下落弹幕 + 飞船 */
    "darts":
      '<path d="M15 7v9M24 5v12M33 7v9"/>' +
      '<path d="M24 28l6 13-6-3.5-6 3.5z"/>',

    /* 抛物跳跃与两侧平台 */
    "leap":
      '<path d="M6 37h9M33 37h9"/>' +
      '<path d="M15 37c3-15 15-15 18 0"/>' +
      '<circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/>'
  };

  /* 统一包一层 svg，保证线宽与端点一致 */
  function render(key) {
    var body = GLYPHS[key];
    if (!body) return "";
    return (
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' +
      body +
      "</svg>"
    );
  }

  window.GLYPHS = { keys: Object.keys(GLYPHS), render: render };
})();
