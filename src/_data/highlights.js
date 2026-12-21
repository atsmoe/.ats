// Keep the home selections tied to public dossiers and their original summaries.
const stories = require('./arknightsStories.json');
const { warZones, factionFamilies } = require('./wh40k.json').archive;
const { journeys, reflections } = require('./ff14.json').archive;
const guide = require('../editorial/ff14-guide.json');

function selection(entries, file, param, label, context, summaries = {}) {
  return entries.map(item => ({
    label, title: item.name, summary: summaries[item.id] || item.summary, context: context(item),
    href: `${file}.html?${param}=${item.id}#${item.id}`,
  }));
}

module.exports = {
  arknights: [...stories.slice(3), ...stories.slice(0, 3)].map(({ id, title, summary, steps }) => ({
    label: '故事', title, summary, steps: steps.length, context: `${steps.length} 节导读`,
    href: `arknights-stories.html#${id}`,
  })),
  wh40k: [
    ...selection(warZones, 'wh40k-war-zones', 'zone', '战区',
      zone => `${zone.status} · 战报核对 ${zone.asOf}`),
    ...selection(factionFamilies, 'wh40k-factions', 'faction', '阵营',
      faction => `${faction.code} · ${faction.recordIds.length} 条关联事件`),
  ],
  ff14: [
    ...selection([...journeys].reverse(), 'ff14-journeys', 'journey', '旅途',
      journey => `${journey.version} · ${journey.place}`, guide.journeys),
    ...selection(reflections.filter(item => item.recordIds?.length), 'ff14-reflections', 'reflection', '镜界',
      reflection => `${reflection.status} · ${reflection.recordIds.length} 条关联事件`, guide.reflections),
  ],
};
