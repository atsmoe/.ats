export const READER_DEFAULTS = Object.freeze({ size: 'normal', leading: 'normal', width: 'comfortable', spoilers: 'full' });
export const READER_PREFERENCE_KEY = 'ats.reader.preferences.v1';
const OPTIONS = { size: ['normal', 'large', 'larger'], leading: ['normal', 'relaxed'], width: ['comfortable', 'wide'], spoilers: ['full', 'titles'] };

export function normalizePreferences(value) {
  return Object.fromEntries(Object.entries(READER_DEFAULTS).map(([key, fallback]) => [key,
    OPTIONS[key].includes(value?.[key]) ? value[key] : fallback,
  ]));
}

function preferenceStore(storage) {
  const preferenceKey = READER_PREFERENCE_KEY;
  let available = Boolean(storage);
  function read(key) {
    let value;
    try { value = storage?.getItem(key); }
    catch { available = false; return null; }
    try { return JSON.parse(value || 'null'); } catch { return null; }
  }
  function write(key, value) {
    try { if (!storage) return false; storage.setItem(key, JSON.stringify(value)); return true; }
    catch { available = false; return false; }
  }
  let preferences = normalizePreferences(read(preferenceKey));
  function reloadPreferences() {
    if (!available) return;
    const saved = read(preferenceKey);
    // Keep this document's temporary choices if storage access has failed.
    if (available) preferences = normalizePreferences(saved);
  }
  // Search shares spoiler preferences without opening a world's bookmarks.
  const settings = {
    preferences: () => ({ ...preferences }),
    reloadPreferences,
    savePreferences(value) {
      reloadPreferences();
      preferences = normalizePreferences({ ...preferences, ...value });
      return write(preferenceKey, preferences);
    },
  };
  return { settings, read, write, get available() { return available; } };
}

export function createReaderSettings(storage) {
  return preferenceStore(storage).settings;
}

export function createReadingStore(storage, worldId) {
  const store = preferenceStore(storage);
  const { settings, read, write } = store;
  if (!worldId) return settings;
  const bookmarkKey = `ats.${worldId}.reader.bookmarks.v1`;

  function normalizeBookmarks(saved) {
    return Array.isArray(saved) ? [...new Set(saved.filter(id => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)))].slice(0, 30) : [];
  }
  let bookmarks = normalizeBookmarks(read(bookmarkKey));
  function reloadBookmarks() {
    if (!store.available) return;
    const saved = read(bookmarkKey);
    // Once saving fails, retain this document's in-memory edits.
    if (store.available) bookmarks = normalizeBookmarks(saved);
  }
  return {
    ...settings,
    get available() { return store.available; },
    bookmarks: () => [...bookmarks],
    reloadBookmarks,
    setBookmark(id, saved) {
      if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id) || typeof saved !== 'boolean') return false;
      reloadBookmarks();
      // Apply the requested action even when another page already performed it.
      if (bookmarks.includes(id) === saved) return true;
      if (saved) {
        if (bookmarks.length >= 30) return false;
        bookmarks.push(id);
      } else bookmarks = bookmarks.filter(item => item !== id);
      write(bookmarkKey, bookmarks);
      return true;
    },
  };
}
