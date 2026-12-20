// The imported sixth-era years are only one digit. Consecutive archive IDs
// keep split passages together without inferring dates or mutating the source.
function inReadingOrder(era) {
  const records = era.events || [];
  if (era.id !== 'sixth-astral-era') return records;
  return [...records].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

module.exports = { inReadingOrder };
