// Index and query Han characters with the same boundaries. Proper names need
// contiguous matches, independently of the build and browser dictionaries.
export function segmentSearchText(text) {
  // Pagefind counts standalone punctuation as a gap in a quoted phrase.
  // Keep a spoken decimal point as a searchable token in versions and distances.
  // Only the search keys change. Titles, links, and quoted passages retain the source.
  return text.replace(/(\d)\.(?=\d)/gu, '$1点')
    .replace(/[，、：；·,;:]/gu, ' ')
    .replace(/\p{Script=Han}/gu, character => ` ${character} `)
    .replace(/\s+/g, ' ').trim();
}

export function searchTerms(query) {
  return [...new Set(query.replace(/"/g, '').split(/\s+/).filter(Boolean))]
    .map(segmentSearchText).filter(Boolean).map(term => `"${term}"`);
}

export function compactSearchExcerpt(html) {
  return html.replace(/([\p{Script=Han}，。！？；：、（）「」『』《》“”])((?:<\/?mark>)*)\s+(?=(?:<\/?mark>)*[\p{Script=Han}，。！？；：、（）「」『』《》“”])/gu, '$1$2');
}
