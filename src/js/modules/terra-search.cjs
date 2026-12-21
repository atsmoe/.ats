// Shared by the build-time pin counts and the browser's chapter directory.
function normalize(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function terms(record, readingTitle = record.readingTitle) {
  return normalize([
    record.id, readingTitle, record.previousTitle, record.title, record.readingDate || record.dateDisplay, record.location,
    ...(record.characters || []),
  ].join(' '));
}

module.exports = { normalize, terms };
