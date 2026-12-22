const fs = require('fs');
const path = require('path');
const readingCopy = require('./readingCopy');
const works = require('../editorial/arknights-works.json');
const { terms } = require('../js/modules/terra-search.cjs');

// Percentages on the complete community map, before the cover crop.
const points = [
  ['萨米', 34.2, 37.1], ['哥伦比亚', 25.5, 45.8], ['维多利亚', 43.3, 52.4],
  ['乌萨斯', 61, 39], ['炎国', 76, 44.1],
];

// Curated detours remain separate from exhaustive full-text matches.
const histories = {
  '萨米': [[95, '四次北行'], [99, '探险者的抗议'], [454, '雪祀的警告'], [664, '麦哲伦寻人']],
  '哥伦比亚': [[136, '独立战争'], [143, '首届总统大选'], [168, '特里蒙大学分家'], [297, '莱茵生命创办']],
  '维多利亚': [[79, '蒸汽骑士初战'], [237, '最后一次授勋'], [423, '伦蒂尼姆遇袭'], [638, '王陵里的幸存者']],
  '乌萨斯': [[240, '血峰战败'], [252, '大叛乱'], [264, '两个番号消失'], [858, '议会解散']],
  '炎国': [[211, '提刀上殿'], [272, '太师的案卷'], [865, '卷牍库失火'], [869, '判决下达']],
};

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
  const records = new Map(eras.flatMap(era => era.events.map(row => [row.id, row])));
  const routes = Object.entries(histories).map(([name, steps]) => ({
    name,
    stops: steps.map(([number, label]) => {
      const id = 'evt-' + String(number).padStart(3, '0');
      const record = records.get(id);
      if (!record) throw new Error('Missing Terra map entry: ' + id);
      return { id, label, year: record.dateRaw.split('.')[0] };
    }),
  }));
  const rows = eras.flatMap(era => (era.events || []).map(record => terms({ ...record, ...readingCopy[record.id] })));
  return {
    eras, records: rows.length, works, routes,
    points: points.map(([name, x, y]) => ({
      name, x, y, count: rows.filter(row => row.includes(name)).length,
    })),
  };
};
