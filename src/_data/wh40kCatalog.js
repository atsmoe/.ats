const fs = require('fs');
const path = require('path');

const fronts = {
  'armageddon': ['阿米吉多顿', 'wh-179', '上次围城'],
  'death-mire': ['死亡泥沼', 'wh-115', '围城前的求援'],
  'vespator-front': ['维斯帕托', 'wh-180', '两军此前的交锋'],
  'nachmund-gauntlet': ['纳赫蒙德', 'wh-191', '走廊另一端的战斗'],
  'fourth-tyrannic-war': ['泰伦战争', 'wh-188', '利维坦的上一次围攻'],
  'pariah-nexus': ['帕里亚', 'wh-205', '舰队失联的缘由'],
};

const chapterTitles = new Map(require('../assets/data/wh40k-chapters.json').eras.flatMap(era =>
  era.chapters.flatMap(chapter => chapter.eventIds.map(id => [id, chapter.title]))
));

function collectBranchRecords(branch, records) {
  for (const era of branch.eras || []) {
    for (const record of era.events || []) records.set(record.id, record);
  }
  for (const record of branch.endings || []) records.set(record.id, record);
  for (const child of branch.subBranches || []) collectBranchRecords(child, records);
}

function resolveRecords(recordIds, records) {
  return (recordIds || []).map(recordId => {
    const record = records.get(recordId);
    if (!record) throw new Error(`WH40K catalog references missing record ${recordId}`);
    return {
      id: record.id,
      title: record.title,
      chapter: chapterTitles.get(record.id),
      dateDisplay: record.dateDisplay || '',
    };
  });
}

module.exports = function () {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'wh40k.json'), 'utf8'));
  const records = new Map();
  const excludedRecordIds = new Set(source.archive.coverage.excludedRecordIds || []);

  for (const entity of source.subEntities || []) {
    for (const branch of entity.timeline?.branches || []) collectBranchRecords(branch, records);
  }

  const mainline = source.subEntities
    .flatMap(entity => entity.timeline?.branches || [])
    .find(branch => branch.id === 'mainline');
  const orderedChronicleEras = (mainline?.eras || [])
    .map((era, index) => ({
      ...era,
      sourceIndex: index,
    }))
    .sort((left, right) => {
      const leftRank = Number(left.chronologyRank ?? left.order ?? left.sourceIndex);
      const rightRank = Number(right.chronologyRank ?? right.order ?? right.sourceIndex);
      return leftRank - rightRank || left.sourceIndex - right.sourceIndex;
    });
  const chronicleEras = orderedChronicleEras
    .map(era => ({
      ...era,
      events: (era.events || []).filter(record => !excludedRecordIds.has(record.id)),
    }))
    .filter(era => era.events.length > 0);
  const excludedChronicleRecords = orderedChronicleEras.flatMap(era => (
    (era.events || [])
      .filter(record => excludedRecordIds.has(record.id))
      .map(record => ({ ...record, eraTitle: era.title }))
  ));

  // Only link catalog entries with an explicit, shared chronicle record.
  function associations(entry, entries) {
    return entries
      .filter(other => other.recordIds.some(id => entry.recordIds.includes(id)))
      .map(({ id, name }) => ({ id, name }));
  }

  return {
    coverage: source.archive.coverage,
    chronicleEras,
    excludedChronicleRecords,
    factions: source.archive.factionFamilies.map(faction => ({
      ...faction,
      zones: associations(faction, source.archive.warZones),
      records: resolveRecords(faction.recordIds, records),
    })),
    warZones: source.archive.warZones.map(zone => {
      const [shortName, leadId, leadLabel] = fronts[zone.id];
      const history = resolveRecords(zone.historyRecordIds, records);
      const lead = history.find(record => record.id === leadId);
      if (!lead) throw new Error('Missing earlier engagement for ' + zone.id);
      return {
        ...zone, shortName, lead, leadLabel,
        factions: associations(zone, source.archive.factionFamilies),
        records: resolveRecords(zone.recordIds, records),
        history,
      };
    }),
  };
};
