import { loadWorldData } from './data-loader.js';
import { createWorldArchive } from './world-archive.js';
import { projectChronicleTimeline } from './timeline-adapter.js';

// Both continuous readers consume the same projection, but keep different
// chapter systems. Load the requested reader in parallel with its records.
function projectChronicle(data) {
  const archive = createWorldArchive(data);
  return projectChronicleTimeline(archive.explore({ lens: 'chronicle' }));
}

export async function initChronicle(worldId) {
  if (worldId === 'wh40k') {
    const [data, { prepareWh40kChronicle }, { initWh40kChronicleReader }] = await Promise.all([
      loadWorldData(worldId),
      import('./wh40k-chronicle-adapter.js'),
      import('./wh40k-chronicle-reader.js'),
    ]);
    return initWh40kChronicleReader(prepareWh40kChronicle(projectChronicle(data), {
      unsupportedRecordIds: [],
      preserveRecordIds: [location.hash.slice(1)].filter(Boolean),
    }), data.archive);
  }
  if (worldId === 'ff14') {
    const [data, { initFf14Reader }] = await Promise.all([
      loadWorldData(worldId),
      import('./ff14-reader.js'),
    ]);
    return initFf14Reader({ timelineData: projectChronicle(data) });
  }
  throw new Error(`No chapter reader registered for ${worldId}`);
}
