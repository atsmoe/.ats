// Shared by the build-time pin counts and the browser's chapter directory.
function normalize(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function terms(record, readingTitle = record.readingTitle) {
  return normalize([
    record.id, readingTitle, record.previousTitle, record.title, record.readingDate || record.dateDisplay, record.location,
    record.description, record.readingText, ...(record.characters || []), ...(record.tags || []), ...(record.sourceWorks || []),
    ...(record.prtsSources || []).map(source => source.text),
  ].join(' '));
}

// Match a complete stage in the source label, never a date or a prefix of TO-10.
function stageCodes(record) {
  const codes = (record.prtsSources || []).map(({ text }) =>
    normalize(text || '').match(/^[a-z0-9]+(?:-[a-z0-9]+)*-\d+(?=\s|$)/)?.[0]);
  return [...new Set(codes.filter(Boolean))];
}

module.exports = { normalize, terms, stageCodes };
