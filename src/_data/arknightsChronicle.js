const fs = require('fs');
const path = require('path');
const stories = require('./arknightsStories.json');
const { terms } = require('../js/modules/terra-search.cjs');

// Percentages on the complete community map, before the cover crop.
const points = [
  ['萨米', 34.2, 37.1], ['哥伦比亚', 25.5, 45.8], ['维多利亚', 43.3, 52.4],
  ['乌萨斯', 61, 39], ['炎国', 76, 44.1],
];

module.exports = function () {
  const source = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'arknights.json'), 'utf8'),
  );
  const branches = source.subEntities
    .flatMap(entity => entity.timeline?.branches || []);
  const mainline = branches.find(branch => branch.id === 'mainline');

  if (!mainline) {
    throw new Error('Arknights chronicle requires the canonical mainline branch');
  }

  const eras = mainline.eras || [];
  const titles = new Map(stories.flatMap(story => story.steps.map(step => [step.eventId, step.title])));
  const rows = eras.flatMap(era => (era.events || []).map(record => terms(record, titles.get(record.id))));
  return {
    eras, records: rows.length,
    points: points.map(([name, x, y]) => ({
      name, x, y, count: rows.filter(row => row.includes(name)).length,
    })),
  };
};
