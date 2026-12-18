(function attachGameCatalog(windowObject) {
    const catalog = [
        {
            slug: "shanghai-monopoly",
            title: "上海大富翁 · 沪上风云",
            desc: "从老城厢到陆家嘴，掷骰穿行上海，买地、建设、交易，和对手争夺财富第一。",
            meta: { age: "all", device: "desktop" }
        },
        {
            slug: "today-letter",
            title: "今天还好吗",
            desc: "一段不必赶路的互动故事：走过八个场景，遇见路上的小插曲，留一封给自己的信。",
            meta: { age: "adult", device: "all" }
        },
        {
            slug: "2048",
            title: "2048",
            desc: "经典数字合成玩法，支持撤销和最高分记录。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "gomoku-advanced",
            title: "五子棋",
            desc: "基于 worker 的高阶 AI 五子棋版本，PC 端保留提示能力。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "tetris",
            title: "俄罗斯方块",
            desc: "原生实现的现代俄罗斯方块：SRS 旋转、暂存、落点投影与 T-spin 计分。",
            meta: { age: "all", device: "desktop" }
        },
        {
            slug: "maze",
            title: "迷宫冒险",
            desc: "回溯法生成迷宫的双端挑战，终点取路径最远格，关卡逐步扩张。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "color-challenge",
            title: "色觉挑战",
            desc: "色觉辨识挑战，找出唯一不同色并冲击最高分。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "sliding-puzzle",
            title: "数字华容道",
            desc: "数字滑块拼图，支持 3×3、4×4、5×5 和历史最优记录。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "hidden-cats",
            title: "找猫咪",
            desc: "在程序生成的素描画中找出隐藏的所有猫咪，关卡逐步升级。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "yibihua",
            title: "一笔画",
            desc: "经典欧拉路径挑战，一笔画完所有边不重复，50 关闯关递进。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "animal-flip-chess",
            title: "动物翻翻棋",
            desc: "人机对战暗棋：翻牌或移动动物棋子，大吃小、鼠吃象、同级同归于尽。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "pipes",
            title: "转管道",
            desc: "点击旋转管道，把水源接通到每个端点，生成树关卡必有解。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "lights-out",
            title: "点灯",
            desc: "点一盏灯翻转十字相邻，把整块灯板全部点亮，关卡必有解。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "minesweeper",
            title: "扫雷",
            desc: "经典扫雷轻量版，首点必安全，右键或长按插旗，三档难度记录用时。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "typing-cannon",
            title: "单词大炮",
            desc: "打字击碎掉落的单词，12 个主题关卡摘星，还有无尽模式与字母练习。",
            meta: { age: "adult", device: "all" }
        },
        {
            slug: "shanghai-estate",
            title: "沪上置业记",
            desc: "掷骰逛上海，买下街区，把石库门升成摩天楼。和 1～3 位电脑对手比拼 20 轮总资产。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "word-duel",
            title: "单词对决",
            desc: "选守护者或怪兽，答对单词放大招！双人键盘、人机对战和 50 关挑战，支持自建词表。",
            meta: { age: "all", device: "desktop" }
        },
        {
            slug: "math-hero",
            title: "数学小勇士",
            desc: "心算答案炮轰怪兽守护城堡，12 关口算递进，支持读题与每日挑战。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "zh-poem",
            title: "点字成诗",
            desc: "词语古诗缺一字，点中天上掉落的正确字牌，连击越高分越高。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "pinyin-typing",
            title: "拼音打字乐园",
            desc: "看汉字打拼音的儿童打字启蒙：5-8 岁三档难度，键位高亮、零失败、贴纸激励。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "tangram",
            title: "七巧板",
            desc: "点选七块板块填满剪影，从彩色提示到纯剪影，12 关空间想象闯关。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "clock-learning",
            title: "时钟认知",
            desc: "拨动时针分针读时间、按题拨时间，整点、半点到五分钟渐进练习。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "shopping-cashier",
            title: "购物小掌柜",
            desc: "点面额凑钱付款、多付了算算商家该退多少，从零食到家电的购物数学启蒙。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "pattern-quest",
            title: "图案找规律",
            desc: "找出图形与颜色序列的规律，从备选里挑出下一张卡片。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "code-robot",
            title: "编程小机器人",
            desc: "编排方向指令让小机器人走到终点，集宝石避墙壁，12 关编程启蒙。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "balance-scale",
            title: "天平称重",
            desc: "看天平算等量代换，推理 1 个水果等于几个柠檬，12 关递进。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "water-pour",
            title: "倒水谜题",
            desc: "用没有刻度的杯子量出目标水量，经典倒水谜题，BFS 保底有解。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "hanzi-parts",
            title: "汉字拼字",
            desc: "点选部件拼出汉字，日加月是明，部件组合识字启蒙题库。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "mini-sudoku",
            title: "儿童数独",
            desc: "动物图案 4×4 与 6×6 数独，行列宫不重复，唯一解生成。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "memory-match",
            title: "记忆翻牌",
            desc: "翻两张找同款的记忆配对挑战，卡阵逐关变大，主题图案轮换。",
            meta: { age: "kids", device: "all" }
        },
        {
            slug: "snake",
            title: "贪吃蛇",
            desc: "经典贪吃蛇：方向键或滑动转向吃果变长，逐渐提速冲击最高分。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "breakout",
            title: "打砖块",
            desc: "经典打砖块：控板反弹击碎砖阵，六关递进，反弹角随击点变化。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "math-24",
            title: "24 点",
            desc: "四张牌算出 24：两两合并触屏友好，分数精确求解保证必有解。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "nonogram",
            title: "数织",
            desc: "数织像素绘：按行列数字推理填格，唯一解生成，完成显现底图。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "sokoban",
            title: "推箱子",
            desc: "推箱子：Microban 60 关递进，推箱到目标点，支持撤销与最少步纪录。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "idiom-guess",
            title: "猜成语",
            desc: "汉兜式猜成语：九次机会按字色推理四字成语，附拼音释义出处。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "binghuo-shenmiao",
            title: "冰火神庙",
            desc: "森林冰火人四神庙复刻：火男水女双人协作闯关 158 关，钻石收集与进度存档。",
            meta: { age: "all", device: "desktop" }
        },
        {
            slug: "flappy-bird",
            title: "像素鸟",
            desc: "点击扇翅穿越管道缺口，碰地或撞管即失败，冲击最高分与奖牌。",
            meta: { age: "all", device: "all" }
        },
        {
            slug: "plane-battle",
            title: "飞机大战",
            desc: "纵版射击：四类敌机与等级成长，收集回血/清屏/护盾道具冲击最高分。",
            meta: { age: "all", device: "all" }
        }
    ];

    windowObject.GAME_CATALOG = Object.freeze(catalog);
})(window);
