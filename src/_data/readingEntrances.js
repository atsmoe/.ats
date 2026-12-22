const ark = require('./arknights.json');
const wh = require('./wh40k.json');
const ff = require('./ff14.json');

module.exports = {
  arknights: {
    heading: '泰拉旧事',
    paths: [
      { label: '故事卷宗', title: '曼斯菲尔德越狱案', text: '安东尼手里的旧图纸上，有几处监狱早已废弃的设施。', href: './arknights-stories.html#mansfield' },
      { label: '泰拉历', title: '龙门，凌晨四点二十一分', text: '陈在近卫局楼顶迎战浮士德和梅菲斯特。此时，煌正随罗德岛的队伍从 14 号废墟赶来。', href: './arknights-chronicle.html#evt-518' },
      { label: '按剧情查找', title: '零号公路为什么断了联络？', text: '从开拓者修路到塔妮搭车离家，沿着《直到大地变成一颗酸橙》的九条记录往回看。', href: './arknights-chronicle.html?work=直到大地变成一颗酸橙' },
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
      { label: '参战势力', title: '从交火到停战', text: '选人类帝国和太空死灵，查查盖亨纳的两支军队为什么突然停火。', href: './wh40k-factions.html' },
      { label: '战争纪年', title: '泰拉围城', text: '从狮门太空港到永恒之门，读到帝皇登上荷鲁斯的旗舰。', href: './wh40k-chronicle.html#wh-013' },
      { label: '情报检索', title: '亚瑞克在哪里挡住了兽人？', text: '搜「阿米吉多顿」可查历次战事，搜「亚瑞克」可查他的参战记录。', href: './search.html?world=wh40k&q=亚瑞克' },
    ],
    scope: wh.archive.coverage.scope,
    checked: wh.archive.coverage.asOf,
    gaps: ['各战区的最新战报和往年战事分开列出。', '年代或出处有争议的记录另列于附录。搜索结果也会标明争议。'],
    more: '前线追踪',
    highlights: [{ text: '死亡泥沼的守军退到了哪里', href: './wh40k-war-zones.html?zone=death-mire#death-mire' }, { text: '纳赫蒙德走廊再燃', href: './wh40k-chronicle.html#wh-118' }],
  },
  ff14: {
    heading: '旅途手记',
    paths: [
      { label: '重游故地', title: '历代冒险', text: '八段旅途按版本分列。3.x 从伊修加德讲起，4.x 的故事发生在阿拉米格和多玛。', href: './ff14-journeys.html' },
      { label: '星海编年', title: '古代人的亚马乌罗提', text: '世界尚未分裂时，亚马乌罗提的居民用创造魔法把构想变成实物。', href: './ff14-chronicle.html#ff14-010' },
      { label: '按名查找', title: '星海索引', text: '查一个人、一座城或一处遗迹。搜「水晶都」还能找到在城里生活过的人。', href: './ff14-index.html' },
    ],
    scope: ff.archive.coverage.scope,
    checked: ff.archive.coverage.asOf,
    gaps: ['第四世界已有旅途记录。七个世界的合并编号属推定，第八和第十一世界暂缺确证。', '星海索引的简记另列，不计入编年篇数。'],
    more: '星盘指引',
    highlights: [{ text: '第四世界的无名浮岛', href: './ff14-reflections.html?reflection=reflection-4#reflection-4' }, { text: '第一世界的百年永昼', href: './ff14-reflections.html?reflection=reflection-1#reflection-1' }, { text: '第十三世界与虚无界', href: './ff14-reflections.html?reflection=reflection-13#reflection-13' }],
  },
};
