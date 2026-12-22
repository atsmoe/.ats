// Source offsets refer to the untouched import, before punctuation is restored.
function arknightsParagraphs(text, offsets = []) {
  const parts = [];
  let position = 0;
  for (const offset of offsets) {
    if (offset <= position || offset >= text.length) continue;
    parts.push(text.slice(position, offset));
    position = offset;
  }
  parts.push(text.slice(position));
  return parts;
}

function sentence(text) {
  // Preserve quotation marks and their contents, work titles, times, proper
  // names and decimal points. Only convert separators between Chinese clauses.
  const body = text.trim().replace(/“[^”]*”|「[^」]*」|《[^》]*》|\d+:\d+|[,:;]/gu, (token, i, s) => {
    if (token.length !== 1) return token;
    if (!/[\p{Script=Han}，。！？「」“”《》]/u.test(s.slice(Math.max(0, i - 6), i + 7))) return token;
    return { ',': '，', ':': '：', ';': '；' }[token];
  }).replace(/[；;]$/, '');
  return !body || /(?:[。！？…!?]|[。！？…!?][」”]|\b[A-Z]\.)$/.test(body) ? body : body + '。';
}

function terraParagraphs(record) {
  if (record.readingText) return record.readingText.split('\n\n');
  if (!record.description) return [];
  return arknightsParagraphs(record.description, record.readingBreaks).map(sentence);
}

module.exports = { arknightsParagraphs, terraParagraphs };
