// Shared by the build-time pin counts and the browser's chapter directory.
function normalize(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function terms(record, readingTitle = record.readingTitle) {
  return normalize([
    record.id, readingTitle, record.previousTitle, record.title, record.readingDate || record.dateDisplay, record.location,
    record.description, ...(record.characters || []), ...(record.tags || []), ...(record.sourceWorks || []),
    ...(record.prtsSources || []).map(source => source.text),
  ].join(' '));
}

module.exports = { normalize, terms };
