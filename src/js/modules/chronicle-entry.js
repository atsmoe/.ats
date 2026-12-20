import { loadWorldData } from './data-loader.js';
import { createWorldArchive } from './world-archive.js';
import { projectChronicleTimeline } from './timeline-adapter.js';

// Both continuous readers consume the same projection, but keep different
// chapter systems. Load the requested reader in parallel with its records.
async function projectChronicle(worldId) {
  const archive = createWorldArchive(await loadWorldData(worldId));
  return projectChronicleTimeline(archive.explore({ lens: 'chronicle' }));
}

export async function initChronicle(worldId) {
  if (worldId === 'wh40k') {
    const [timeline, { prepareWh40kChronicle }, { initWh40kChronicleReader }] = await Promise.all([
      projectChronicle(worldId),
      import('./wh40k-chronicle-adapter.js'),
      import('./wh40k-chronicle-reader.js'),
    ]);
    return initWh40kChronicleReader(prepareWh40kChronicle(timeline, {
      unsupportedRecordIds: [],
      preserveRecordIds: [location.hash.slice(1)].filter(Boolean),
    }));
  }
  if (worldId === 'ff14') {
    const [timelineData, { initFf14Reader }] = await Promise.all([
      projectChronicle(worldId),
      import('./ff14-reader.js'),
    ]);
    return initFf14Reader({ timelineData });
  }
  throw new Error(`No chapter reader registered for ${worldId}`);
}
