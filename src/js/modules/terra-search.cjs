// Shared by the build-time pin counts and the browser's chapter directory.
function normalize(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function terms(record, storyTitle) {
  return normalize([
    record.id, storyTitle, record.title, record.dateDisplay, record.location,
    ...(record.characters || []),
  ].join(' '));
}

module.exports = { normalize, terms };
