// Presentation metadata lives here. Titles, chronology and counts come from the archives.
const destinations = [
  {
    id: 'arknights', name: '明日方舟', title: '明日方舟', region: '泰拉大陆',
    english: 'Arknights', art: 'terra', preview: 'dispatch',
    intro: '为了躲避天灾，泰拉人把整座城建在能行驶的底盘上。为城市供能的源石也会引发矿石病。罗德岛的医护人员随舰到各地救治感染者。',
    previewText: '卡夫卡进曼斯菲尔德监狱时，安东尼已经在里面待了近六年。接下来的四个半月里，他们一直在找出去的路。',
    chronicle: '泰拉编年',
    spotlight: { topic: '集成战略 · 部分记录待核验', title: '沉沦者的黑流树海', href: 'arknights-is-blackflow.html' },
    features: [
      { label: '故事导读', href: 'arknights-stories.html' },
      { label: '集成战略', href: 'arknights-integrated-strategies.html' },
      { label: '泰拉图谱', href: 'arknights.html#terra-atlas' },
    ],
  },
  {
    id: 'wh40k', name: '战锤40K', title: '战锤 40K', region: '破碎银河',
    english: 'Warhammer 40,000', art: 'rift', preview: 'frontier',
    intro: '大裂隙将人类帝国一分为二。暗面舰队难以靠星炬导航，穿越裂隙的少数航道成了争夺的焦点。世界宣告者哈肯已重返纳赫蒙德走廊。',
    previewText: '阿米吉多顿全境告急。死亡泥沼的围城战已经结束，双方均未能占领该地。',
    chronicle: '银河纪元',
    spotlight: { topic: '战区前线', title: '阿米吉多顿再度燃烧', href: 'wh40k-war-zones.html?zone=armageddon#armageddon' },
    features: [
      { label: '九大阵营', href: 'wh40k-factions.html' },
      { label: '六大战区', href: 'wh40k-war-zones.html' },
    ],
  },
  {
    id: 'ff14', name: '最终幻想XIV', title: '最终幻想 XIV', region: '水晶星海',
    english: 'Final Fantasy XIV', art: 'aether', preview: 'pilgrimage',
    intro: '诺弗兰特有过一个长达百年的白昼。当地的草木倒是照常生长，阳光依然能穿过笼罩天空的「无尽光」。',
    previewText: '卫月在加尔提诺平原上空碎裂，一块外壳坠入海中。远在利姆萨·罗敏萨，海啸冲上了岸。',
    chronicle: '星海编年',
    spotlight: { topic: '旅途 · 7.5 上篇', title: '向天之路', href: 'ff14-journeys.html?journey=dawntrail#dawntrail' },
    features: [
      { label: '十四镜界', href: 'ff14-reflections.html' },
      { label: '八段旅途', href: 'ff14-journeys.html' },
    ],
  },
];

function countRecords(branches) {
  return branches.reduce((sum, branch) => sum
    + (branch.endings?.length || 0)
    + (branch.eras || []).reduce((count, era) => count + (era.events?.length || 0), 0)
    + countRecords(branch.subBranches || []), 0);
}

module.exports = function () {
  const worldList = destinations.map((world, index) => {
    const source = require(`./${world.id}.json`);
    const count = countRecords(source.subEntities.flatMap(entity => entity.timeline?.branches || []));
    return {
      ...world, count, number: String(index + 1).padStart(2, '0'),
      page: `${world.id}.html`, chroniclePage: `${world.id}-chronicle.html`,
    };
  });
  return {
    title: '群星之间 · 世界档案',
    description: '明日方舟、战锤 40K 与最终幻想 XIV 的非官方编年与设定索引。可按人名、地名或事件检索原文和出处。',
    canonicalBase: 'https://atsmoe.github.io/.ats',
    version: require('../../package.json').version,
    total: worldList.reduce((sum, world) => sum + world.count, 0).toLocaleString('zh-CN'),
    worldList,
    destination: Object.fromEntries(worldList.map(world => [world.id, world])),
  };
};
