const ark = require('./arknights.json');
const wh = require('./wh40k.json');
const ff = require('./ff14.json');

module.exports = {
  arknights: {
    heading: '泰拉旧事',
    paths: [
      { label: '故事卷宗', title: '曼斯菲尔德越狱案', text: '安东尼手里的旧图纸上，有几处监狱早已废弃的设施。', href: './arknights-stories.html#mansfield' },
      { label: '泰拉历', title: '龙门，凌晨四点二十一分', text: '陈在近卫局楼顶迎战浮士德和梅菲斯特。此时，煌正随罗德岛的队伍从 14 号废墟赶来。', href: './arknights-chronicle.html#evt-518' },
      { label: '人物与组织', title: '查找相关记录', text: '搜「临光姐妹」能找到玛嘉烈夺冠的那一届，也能找到妹妹玛莉娅的第一场比赛。', href: './search.html?world=arknights' },
    ],
    scope: ark.archive.coverage.scope,
    checked: ark.archive.coverage.updatedAt,
    gaps: ark.archive.coverage.knownGaps,
    more: '沿着人物读',
    highlights: [{ text: '霜星在切城的四个半小时', href: './arknights-stories.html#frostnova' }, { text: '克丽斯腾与万星园', href: './arknights-stories.html#lone-trail' }, { text: '斯卡蒂与黄金舰队', href: './arknights-stories.html#stultifera' }],
  },
  wh40k: {
    heading: '战史档案',
    paths: [
      { label: '参战势力', title: '交战记录', text: '选定两个阵营，列出双方都参与过的战役。', href: './wh40k-factions.html' },
      { label: '战争纪年', title: '泰拉围城', text: '荷鲁斯兵临泰拉。围城战结束后，帝皇被送上金座。', href: './wh40k-chronicle.html#wh-013' },
      { label: '情报检索', title: '军团、指挥官与战区', text: '搜「阿米吉多顿」可查历次战事，搜「亚瑞克」可查他的参战记录。', href: './search.html?world=wh40k' },
    ],
    scope: wh.archive.coverage.scope,
    checked: wh.archive.coverage.asOf,
    gaps: ['各战区记到所附战报的最后一场交锋。', '年代或出处有争议的记录另列于附录。搜索结果也会标明争议。'],
    more: '前线追踪',
    highlights: [{ text: '死亡泥沼为何打成平手', href: './wh40k-war-zones.html?zone=death-mire#death-mire' }, { text: '纳赫蒙德走廊再燃', href: './wh40k-chronicle.html#wh-118' }],
  },
  ff14: {
    heading: '旅途手记',
    paths: [
      { label: '重游故地', title: '历代冒险', text: '八段旅途按版本分列。3.x 从伊修加德讲起，4.x 的故事发生在阿拉米格和多玛。', href: './ff14-journeys.html' },
      { label: '星海编年', title: '古代人的亚马乌罗提', text: '世界尚未分裂时，亚马乌罗提的居民用创造魔法把构想变成实物。', href: './ff14-chronicle.html' },
      { label: '故人与地名', title: '伊修加德旧事', text: '搜「伊修加德」，可同时查阅主线里的龙诗战争和秘话中的皇都见闻。', href: './search.html?world=ff14' },
    ],
    scope: ff.archive.coverage.scope,
    checked: ff.archive.coverage.asOf,
    gaps: ['十个镜像世界目前只列编号，尚无单独的编年记录。', '历史资料汇编仍在逐条校对引文。'],
    more: '星盘指引',
    highlights: [{ text: '第一世界的百年永昼', href: './ff14-reflections.html?reflection=reflection-1#reflection-1' }, { text: '第十三世界与虚无界', href: './ff14-reflections.html?reflection=reflection-13#reflection-13' }],
  },
};
