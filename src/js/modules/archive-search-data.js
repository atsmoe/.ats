import { stageCodes } from './terra-search.cjs';
import { terraParagraphs } from './terra-prose.cjs';
import { formatFf14Prose } from './ff14-prose.js';
import { createWorldArchive } from './world-archive.js';
import { worldRecordHref } from './world-routing.js';
import { getWh40kVerificationState } from './wh40k-verification.js';
export { segmentSearchText, searchTerms, compactSearchExcerpt } from './archive-search-text.js';

export const SEARCH_WORLD_IDS = Object.freeze(['arknights', 'wh40k', 'ff14']);

// Curated reading order. An identical title alone doesn't establish a relationship.
const readings = {
  'wh-110': { topic: '铁人叛乱', order: '1', caption: '铁人叛乱 · 战争经过' },
  'wh-107': { topic: '铁人叛乱', order: '2' },
  'wh-005': { topic: '铁人叛乱', order: '3', caption: '铁人叛乱 · 旧稿' },
  'ff14-012': { topic: '厄尔庇斯', order: '1', caption: '厄尔庇斯 · 研究员怎样观察造物（主线）' },
  'ff14-l-046': { topic: '厄尔庇斯', order: '2', caption: '厄尔庇斯 · 浮岛与灯塔（百科）' },
  'ff14-235': { topic: '拂晓血盟', order: '1', caption: '拂晓血盟 · 路易索瓦的嘱托（主线）' },
  'ff14-l-080': { topic: '拂晓血盟', order: '2', caption: '拂晓血盟 · 从沙之家到石之家（百科）' },
  'ff14-028': { topic: '终途的终点', order: '1', caption: '终途的终点 · 拂晓的调查记录' },
  'ff14-331': { topic: '终途的终点', order: '2' },
  'ff14-014': { topic: '无影', order: '1', caption: '无影 · 分裂与灵灾（主线）' },
  'ff14-l-008': { topic: '无影', order: '2', caption: '无影 · 身份与组织（百科）' },
};

function textValues(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textValues);
  if (value && typeof value === 'object') return Object.values(value).flatMap(textValues);
  return [];
}

function storyReferences(stories) {
  const ids = new Set();
  const references = new Map();
  for (const story of stories) {
    if (typeof story.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(story.id)
      || typeof story.title !== 'string' || !story.title.trim() || !Array.isArray(story.steps) || !story.steps.length) {
      throw new Error(`Invalid search story: ${story.id}`);
    }
    if (ids.has(story.id)) throw new Error(`Duplicate search story: ${story.id}`);
    ids.add(story.id);
    story.steps.forEach((step, index) => {
      if (references.has(step.eventId)) throw new Error(`Duplicate story search reference: ${step.eventId}`);
      references.set(step.eventId, { story, step, position: `${index + 1} / ${story.steps.length}` });
    });
  }
  return references;
}

// Editorial context enriches the existing result; original text and destinations stay intact.
export function buildSearchRecords(worlds, stories = []) {
  const seen = new Set();
  const storyByRecord = storyReferences(stories);
  const unresolvedStories = new Set(storyByRecord.keys());
  const results = worlds.flatMap(data => {
    const worldId = data.world?.id;
    if (!SEARCH_WORLD_IDS.includes(worldId)) throw new Error(`Unknown search world: ${worldId}`);
    const archive = createWorldArchive(data).explore({ lens: 'chronicle' });
    const contexts = new Map(archive.contexts.map(context => [context.id, context]));
    const excludedIds = new Set(data.archive?.coverage?.excludedRecordIds || []);

    return archive.sections.flatMap(section => section.recordIds.map(recordId => {
      if (seen.has(recordId)) throw new Error(`Duplicate search record: ${recordId}`);
      seen.add(recordId);
      const record = archive.recordsById[recordId];
      if (!record.title?.trim()) throw new Error(`Search record has no title: ${recordId}`);
      const context = contexts.get(section.contextId);
      const guide = worldId === 'arknights' ? storyByRecord.get(recordId) : null;
      if (guide) unresolvedStories.delete(recordId);
      const title = guide?.step.title || record.readingTitle || record.title;
      const description = worldId === 'ff14'
        ? formatFf14Prose(record).blocks.map(block => block.text).join('\n\n')
        : worldId === 'arknights' && record.id.startsWith('evt-')
          ? terraParagraphs(record).join('\n\n')
          : record.readingText || record.description;
      const verification = worldId === 'wh40k'
        ? getWh40kVerificationState(record, excludedIds)
        : null;
      const references = [...(record.sourceWorks || []), ...(record.prtsSources || []).map(source => source.text),
        ...Object.values(record.readingNotes || {}).flatMap(note => [note.title, note.text].filter(Boolean))];
      const stages = stageCodes(record);
      const fields = [
        ['标题', title], ['原记录标题', title !== record.title ? record.title : ''],
        ['旧标题', record.previousTitle], ['正文', description], ['剧情出处', [...new Set(references)].join(' · ')],
        ['时间', record.readingDate || record.dateDisplay], ['人物与地点', textValues([record.location, record.characters, record.tags]).join(' ')],
        ['注记', record.readingNote], ['结局条件', record.conditions], ['后续', record.aftermath],
        ['路线步骤', textValues(record.routeGuide).join(' ')],
        ['所属专题', [context.name, section.title, data.world.name].join(' ')],
        ['故事导读', guide ? [guide.story.title, guide.step.label, guide.step.summary].join('\n') : ''],
        ['日期提示', guide?.step.dateNote],
      ].filter(([, value]) => typeof value === 'string' && value);
      return {
        url: worldRecordHref({ worldId, eventId: recordId, branchId: context.id }),
        language: 'zh',
        content: textValues([
          record.title, description, record.readingDate || record.dateDisplay, record.location,
          record.characters, record.tags, references, record.readingNote, record.conditions, record.aftermath, record.routeGuide,
          context.name, section.title, data.world.name, record.previousTitle,
          ...(title !== record.title ? [title] : []),
          ...(guide ? [guide.story.title, guide.step.label, guide.step.summary, guide.step.dateNote] : []),
        ]).join('\n').normalize('NFC'),
        meta: {
          title,
          recordId,
          ...readings[recordId],
          world: data.world.name,
          worldId,
          context: context.name,
          section: section.title,
          date: record.readingDate || record.dateDisplay || '',
          warning: verification?.code === 'disputed' ? verification.label : '',
          ...(verification?.code === 'disputed' ? { caution: record.readingNote } : {}),
          matchFields: JSON.stringify(fields),
          ...(guide ? {
            storyId: guide.story.id,
            storyTitle: guide.story.title,
            storyPosition: guide.position,
            storyLabel: guide.step.label,
            storySummary: guide.step.summary,
            dateNote: guide.step.dateNote || '',
          } : {}),
        },
        filters: {
          world: [worldId], heading: [title, record.previousTitle].filter(Boolean),
          ...(stages.length ? { stage: stages } : {}),
        },
      };
    }));
  });
  if (unresolvedStories.size) throw new Error(`Unresolved Arknights story search reference: ${[...unresolvedStories].join(', ')}`);
  return results;
}
