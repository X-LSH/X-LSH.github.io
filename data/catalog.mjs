/**
 * 人工编目层。
 *
 * 分工很明确：
 *   - 机器负责事实 —— 哪些仓库开了 Pages、线上是不是 200、最后一次 push 是哪天；
 *   - 本文件负责表达 —— 它叫中文名什么、归哪一类、配什么颜色、用哪个图形。
 *
 * 后两项无法从任何 API 推断出来，所以必须写在这里。
 * 新增作品时只改本文件，然后 `npm run sync`。
 */

export const OWNER = "X-LSH";
export const ORIGIN = "https://x-lsh.github.io";

/** 分类顺序即页面上分组的先后：先工具，后氛围，再叙事与游戏 */
export const CATEGORY_ORDER = ["tool", "atmosphere", "story", "game"];

export const CATALOG = [
  {
    repo: "loan-lab",
    name: "房贷测算台",
    code: "Loan Lab",
    category: "tool",
    accent: "#4a8fe0",
    glyph: "loan-columns",
    description: "等额本息、等额本金、组合贷与提前结清，一张表算清全周期支出。"
  },
  {
    repo: "excel-lab",
    name: "Excel 函数实验室",
    code: "Excel Lab",
    category: "tool",
    accent: "#3e9b6b",
    glyph: "sheet-grid",
    description: "按需求反查函数，公式由自研求值引擎实时演算并配分步动画。"
  },
  {
    repo: "sun-globe",
    name: "日照地球",
    code: "Sun Globe",
    category: "tool",
    accent: "#e0a458",
    glyph: "sphere",
    description: "三维地球上查任意坐标今日的日出日落与晨昏线。"
  },
  {
    repo: "rubik-solver",
    name: "魔方复原教练",
    code: "Rubik Solver",
    category: "tool",
    accent: "#c9564e",
    glyph: "cube-nine",
    description: "手绘 54 面状态，五种解法逐步演示到复原。"
  },
  {
    repo: "klotski-lab",
    name: "华容道实验室",
    code: "Klotski Lab",
    category: "tool",
    accent: "#5b8fd6",
    glyph: "sliding-blocks",
    description: "华容道求解器，BFS / A* / IDA* 搜索树实时可观测。"
  },
  {
    repo: "algorithm-theater",
    name: "算法剧场",
    code: "Algorithm Theater",
    category: "tool",
    accent: "#7ba8d8",
    glyph: "node-graph",
    description: "十八个算法的执行过程，可回放、可分享、可逐帧观察。"
  },
  {
    repo: "pixel-radar",
    name: "像素航班雷达",
    code: "Pixel Radar",
    category: "atmosphere",
    accent: "#3fa45b",
    glyph: "sweep",
    description: "一块老式 CRT 屏，实时追踪机场周边空域的 ADS-B 航班。"
  },
  {
    repo: "pixel-weather",
    name: "天台",
    code: "Pixel Weather",
    category: "atmosphere",
    accent: "#7d94a8",
    glyph: "roof",
    description: "一幅随所在地实时天气与昼夜自动变化的像素风景画。"
  },
  {
    repo: "synthwave-forge",
    name: "合成波工坊",
    code: "Synthwave Forge",
    category: "atmosphere",
    accent: "#d9784a",
    glyph: "horizon",
    description: "程序化生成霓虹地平线，参数可调，可导出 PNG。"
  },
  {
    repo: "cipher-theater",
    name: "密码剧场",
    code: "Cipher Theater",
    category: "story",
    accent: "#b08a3e",
    glyph: "substitute",
    description: "频率分析、凯撒、维吉尼亚、XOR，四幕交互式破译实录。"
  },
  {
    repo: "neon-void",
    name: "霓虹虚空",
    code: "Neon Void",
    category: "game",
    accent: "#d8574b",
    glyph: "darts",
    description: "霓虹赛博朋克纵向下卷弹幕射击，零构建纯静态。"
  },
  {
    repo: "neon-leap",
    name: "霓虹跃迁",
    code: "Neon Leap",
    category: "game",
    accent: "#5ac8e8",
    glyph: "leap",
    description: "十五关手工关卡，Celeste 式手感的精确平台跳跃。"
  }
];
