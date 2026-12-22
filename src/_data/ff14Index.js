const source = require('./ff14.json');
const subjects = require('../editorial/ff14-reference-index.json');
const mentions = require('../editorial/ff14-mentions.json');
const readingCopy = require('./readingCopy.js');
const briefs = require('../editorial/ff14-briefs.json');
const wiki = 'https://ff14.huijiwiki.com/wiki/';
const aliases = {
  '水晶公': '古·拉哈·提亚 小红猫',
  '古·拉哈·提亚': '小红猫 水晶公 古拉哈提亚',
  '阿尔博特': '阿尔博特·席尔飞斯特',
  '可露儿·巴尔德西昂': '可露儿·玛伊雅·巴尔德西昂',
  '泰丝琳': '泰丝琳·斯通普拉乌',
  '斯菲因': '斯菲因·亚历山德罗斯十四世 永恒女王',
  '盖乌斯': '盖乌斯·范·巴埃萨 暗影猎人 漆黑的王狼',
  '莉瑟': '莉瑟·赫克斯特',
  '芝诺斯': '芝诺斯·耶·加尔乌斯',
  '杜兰特': '高贝扎',
  '爱梅特赛尔克': '哈迪斯',
  '艾里迪布斯': '调停者',
  '安穆·艾兰': '安慕艾兰',
  '弗栗多': '瓦尔桑 星龙',
  '阿珠达雅': '月龙',
  '奥尔什方': '奥尔什方·灰石 银剑奥尔什方',
  '虚无界': '第十三世界',
  '无名浮岛': '第四世界 维斯纳',
  '新生亚历山德里亚联合王国': '第九世界',
  '图莱尤拉联合王国': '辉鳞蛮国',
  '劳班': '劳班·阿尔丁',
  '娜娜莫': '娜娜莫·乌尔·娜莫',
  '瓦厉斯': '瓦厉斯·佐斯·加尔乌斯',
  '芙朵拉': '芙朵拉·雷姆·卢普斯',
  '梅尔维布': '梅尔维布·布鲁菲斯维因',
  '富尔什诺': '富尔什诺·莱韦耶勒尔',
};

// For recurring names choose a concrete scene, not the first substring
// in a story, a footnote or the navigation links in a wiki transcription.
const scenes = {
  '星海': '330', '第六星历': '049', '诺弗兰特的历史': 's1-001',
  '光之战士': 'l-002', '无影': 'l-008',
  '第一世界': '345', '第十三世界': 's13-001', '无名浮岛': '401',
  '阿谢姆': '362', '海德林': '330', '佐迪亚克': '328',
  '法丹尼尔': '375', '芝诺斯': '331', '帕帕力莫·托托力莫': '290',
  '富尔什诺': '370', '瓦厉斯': '342',
  '芙朵拉': '368', '阿雷恩瓦尔德·伦提努斯': '368',
  '梅尔维布': '365', '西德·加隆德': '275',
  '劳班': '199', '娜娜莫': '260', '泰丝琳': '347', '塔罗斯': '354',
  '菲奥·乌儿': '351', '安居会': 'l-029', '拜克·拉各': '359',
  '提亚马特': '367', '巴哈姆特': '231', '尼德霍格': '284',
  '维涅斯': '021', '梅蒂恩': '018', '凌冬会': '399', '卡琉克斯': '399',
  '库尔札斯中央高地': '261', '伊修加德': '261', '加雷马帝国': '218',
  '背世咖啡厅': 'l-072', '永远之暗': '336', '泽罗姆斯': '387',
  '激热': '007', '末日灾难': '002', '以太': 'l-079', '转移魔法': 'l-079',
};
const records = [];
function collect(branch) {
  for (const era of branch.eras || []) records.push(...era.events);
  for (const child of branch.subBranches || []) collect(child);
}
for (const entity of source.subEntities) entity.timeline.branches.forEach(collect);

const byId = new Map(records.map(record => [record.id, record]));
const byTitle = new Map(records.map(record => [record.title, record]));
const references = new Map();
for (const record of records) {
  for (const { url } of record.sources) {
    if (url.startsWith(wiki)) {
      const name = decodeURIComponent(url.slice(wiki.length)).replaceAll('_', ' ');
      if (!references.has(name)) references.set(name, record);
    }
  }
}

function subject(name) {
  const article = byTitle.get(name) || byTitle.get(aliases[name]?.split(' ')[0]);
  const id = scenes[name] && 'ff14-' + scenes[name];
  if (id && !byId.has(id)) throw new Error('Unknown FFXIV index destination ' + id);
  const record = article || byId.get(id) || references.get(name);
  const mention = byId.get(mentions[name]);
  if (mentions[name] && !(readingCopy[mention?.id]?.readingText || mention?.description)?.includes(name)) {
    throw new Error('Missing FFXIV mention for ' + name);
  }
  const brief = briefs[name];
  if (brief?.episode && !byId.has(brief.episode)) throw new Error('Missing related episode for ' + name);
  return {
    name, brief,
    questUrl: brief?.questId ? wiki + 'Data:Quest/' + brief.questId + '.json'
      : brief?.quest ? wiki + encodeURIComponent('任务:' + brief.quest) : undefined,
    episodeTitle: byId.get(brief?.episode)?.title,
    aliases: brief?.fullName || aliases[name] || '',
    wiki: wiki + encodeURIComponent(brief?.fullName || name),
    recordId: record?.id || mention?.id,
    kind: article ? '专篇' : record ? '相关编年' : mention ? '文中提及' : '',
  };
}

const categories = Object.entries(subjects).map(([name, groups]) => {
  const sections = Object.entries(groups).map(([title, names]) => ({
    title, entries: names.map(subject),
  }));
  return { name, sections, count: sections.reduce((n, section) => n + section.entries.length, 0) };
});
const entries = categories.flatMap(category => category.sections.flatMap(section => section.entries));
if (new Set(entries.map(entry => entry.name)).size !== entries.length) {
  throw new Error('Duplicate FFXIV index title');
}
for (const entry of entries) {
  if (Boolean(entry.brief) === Boolean(entry.recordId)) {
    throw new Error('Expected a single article or brief for ' + entry.name);
  }
}
if (Object.keys(briefs).length !== entries.filter(entry => entry.brief).length) {
  throw new Error('FFXIV briefs include an unknown subject');
}
module.exports = {
  categories,
  count: entries.length,
  briefCount: entries.filter(entry => entry.brief).length,
  linked: entries.filter(entry => entry.recordId).length,
};
