// Keep the home selections tied to public dossiers and their original summaries.
const stories = require('./arknightsStories.json');
const { warZones, factionFamilies } = require('./wh40k.json').archive;
const { journeys, reflections } = require('./ff14.json').archive;

function selection(entries, file, param, label) {
  return entries.map(({ id, name, summary }) => ({
    label, title: name, summary, href: `${file}.html?${param}=${id}#${id}`,
  }));
}

module.exports = {
  arknights: stories.map(({ id, title, summary }) => ({
    label: '故事', title, summary, href: `arknights-stories.html#${id}`,
  })),
  wh40k: [
    ...selection(warZones, 'wh40k-war-zones', 'zone', '战区'),
    ...selection(factionFamilies, 'wh40k-factions', 'faction', '阵营'),
  ],
  ff14: [
    ...selection(journeys, 'ff14-journeys', 'journey', '旅途'),
    ...selection(reflections.filter(item => item.recordIds?.length), 'ff14-reflections', 'reflection', '镜界'),
  ],
};
