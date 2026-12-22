// The wiki's navigation boxes are single paragraphs. Some are followed by
// translator credits, so only move the matched paragraph, never the tail.
const navigation = /^(?:历史史前文明古代世界与史前文明·末日的真相.*与群星的约定|杂学世界以太学无影灵灾.*饮食茶饮食物)$/u;
const pageHint = /^(?:消歧义：|详细内容请到十四人委员会词条查阅。)/u;

export function formatFf14Prose(record) {
  const blocks = [];
  const notes = [];
  const split = /\r?\n(?:[ \t]*\r?\n)+/;
  const original = String(record.description || '').split(split);
  if (record.readingText) notes.push(...original.filter(text => navigation.test(text)));
  const paragraphs = record.readingText ? record.readingText.split(split) : original;
  for (const paragraph of paragraphs) {
    const text = paragraph.trim();
    if (!text) continue;
    if (navigation.test(text) || pageHint.test(text)) {
      notes.push(text);
      continue;
    }
    const heading = text.match(/^(#{1,6})[ \t]+(.+)$/u);
    if (!blocks.length && (heading?.[2] || text) === record.title && paragraphs.length > 1) continue;
    if (heading) {
      blocks.push({ type: 'heading', text: heading[2], depth: heading[1].length });
    } else {
      // A malformed wiki link in the First's history encloses the quotation mark.
      blocks.push({ type: 'text', text: text.replace('“[[水晶塔]”]', '“水晶塔”') });
    }
  }
  while (blocks.at(-1)?.type === 'heading') notes.unshift(blocks.pop().text);
  if (!blocks.length && record.readingIntro) {
    blocks.push({ type: 'text', text: record.readingIntro });
  }
  return { blocks, notes };
}
