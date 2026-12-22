import { segmentSearchText } from './archive-search-text.js';

// Deliberately small, unambiguous query aliases. Canonical source text is untouched.
export const SEARCH_ALIASES = Object.freeze({
  '小刻': '刻俄柏',
  '罗岛': '罗德岛',
  '傀影肉鸽': '傀影与猩红孤钻',
  '水月肉鸽': '水月与深蓝之树',
  '萨米肉鸽': '探索者的银凇止境',
  '萨卡兹肉鸽': '萨卡兹的无终奇语',
  '岁肉鸽': '岁的界园志异',
  '黑流肉鸽': '沉沦者的黑流树海',
  '向天之路': '天际的行路',
  '明日的约定': '明日的路标',
  '基里曼': '基利曼',
  '小红猫': '古·拉哈·提亚',
  '古拉哈提亚': '古·拉哈·提亚',
  '雅修特拉': '雅·修特拉',
  '安慕艾兰': '安穆·艾兰',
  'ff14': '最终幻想XIV',
  'ffxiv': '最终幻想XIV',
});

export function queryGroups(query) {
  return [...new Set(String(query).normalize('NFKC').replace(/"/g, '').split(/\s+/).filter(term => /[\p{L}\p{N}]/u.test(term)))]
    .map(term => [...new Set([term, SEARCH_ALIASES[term.toLowerCase()]].filter(Boolean))]);
}

export function aliasExplanation(query) {
  return queryGroups(query).filter(group => group.length > 1).map(([alias, name]) => `${alias} → ${name}`).join('；');
}

function parseFields(value) {
  let fields;
  try { fields = JSON.parse(value); } catch { return []; }
  if (!Array.isArray(fields)) return [];
  return fields.filter(field => Array.isArray(field)
    && typeof field[0] === 'string' && typeof field[1] === 'string');
}

// Pagefind excerpts can straddle two adjacent fields, repeating a clipped title.
// Stay inside the matching passage. Preserve a long search term in its entirety.
function passage(text, terms) {
  const value = text.replace(/\s+/gu, ' ').trim();
  if (value.length <= 112) return value;
  const lower = value.toLocaleLowerCase();
  const first = Math.min(...terms.map(term => lower.indexOf(term)).filter(index => index >= 0));
  const index = Number.isFinite(first) ? first : 0;
  let start = Math.max(0, index - 30);
  const boundary = value.slice(start, index).search(/[。！？][^。！？]*$/u);
  if (boundary >= 0) start += boundary + 1;
  const max = Math.max(112, ...terms.map(term => term.length + 32));
  const sentence = value.slice(index, start + max).match(/[。！？][”」]?/u);
  const end = sentence ? index + sentence.index + sentence[0].length : start + max;
  return (start && boundary < 0 ? '…' : '') + value.slice(start, end).trim()
    + (end < value.length && !sentence ? '…' : '');
}

export function recordMatch(serializedFields, query) {
  const terms = queryGroups(query).flat().map(term => term.toLocaleLowerCase());
  const fields = parseFields(serializedFields);
  let hits = fields.filter(([, text]) => terms.some(term => text.toLocaleLowerCase().includes(term)));
  // A pasted string may have different punctuation or spacing, e.g. "6152.31米".
  // Keep the excerpt tied to the original field, not the segmented search index.
  if (!hits.length && terms.length) {
    const keys = terms.map(segmentSearchText);
    hits = fields.filter(([, text]) => {
      const indexed = segmentSearchText(text.toLocaleLowerCase());
      return keys.some(key => indexed.includes(key));
    });
  }
  const locations = hits.map(([key]) => key);
  const direct = hits.find(([key]) => key === '正文')
    || hits.find(([key]) => ['路线步骤', '结局条件', '后续', '日期提示'].includes(key));
  let excerpt = '';
  if (direct) {
    excerpt = passage(direct[1], terms);
  } else {
    const body = fields.find(([key]) => key === '正文')?.[1];
    if (body && hits.length) {
      // The old heading can also be the first words of the new one.
      const [key, text] = hits.find(([label, value]) => label === '旧标题' && value === query) || hits[0];
      const prefix = key === '标题' && !fields.some(([name]) => name === '结局条件') ? '' : text + ' · ';
      excerpt = prefix + passage(body, terms);
    }
  }
  return { locations, excerpt };
}

export function matchLocations(serializedFields, query) {
  return recordMatch(serializedFields, query).locations;
}
