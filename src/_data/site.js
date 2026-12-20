// Presentation metadata lives here. Titles, chronology and counts come from the archives.
const destinations = [
  {
    id: 'arknights', name: '明日方舟', title: '明日方舟', region: '泰拉大陆',
    english: 'Arknights', art: 'terra', preview: 'dispatch',
    intro: '天灾迫使城市迁徙，源石推动工业发展，也带来矿石病。沿着罗德岛的航迹，追寻泰拉各国与感染者的故事。',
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
    intro: '大裂隙将银河撕成两半，星炬的光芒难以穿透帝国暗面。从九大阵营与六处战区，追查失联航路上的战事。',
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
    intro: '原初世界与十三个镜像世界同出一源。沿着冒险者的旅途，回望灵灾、星历与分裂之前的古代世界。',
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
    description: '面向游戏、影视与动漫虚构宇宙的非官方世界档案，汇集明日方舟、战锤 40,000 与最终幻想 XIV 的编年、专题和观测入口。',
    canonicalBase: 'https://atsmoe.github.io/.ats',
    version: require('../../package.json').version,
    total: worldList.reduce((sum, world) => sum + world.count, 0).toLocaleString('zh-CN'),
    worldList,
    destination: Object.fromEntries(worldList.map(world => [world.id, world])),
  };
};
