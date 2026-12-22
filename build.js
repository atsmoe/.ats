const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const { buildSearch } = require('./scripts/build-search');

const DIST = path.join(__dirname, 'dist');
const SRC_JS = path.join(__dirname, 'src', 'js', 'modules');
const LIB_JS = path.join(__dirname, 'src', 'js', 'lib');
const PROTOTYPE_PAGE_PATTERN = /^star-map(?:-[a-z0-9]+)*-prototype\.html$/;
const PROTOTYPE_SCRIPT_PATTERN = /^star-map(?:-[a-z0-9]+)*-prototype\.js$/;
const PROTOTYPE_SUPPORT_SCRIPT_PATTERN = /^b4-cosmic-stage\.js$/;
const PUBLIC_B4_PAGE = 'star-map-b4-prototype.html';
const PUBLIC_B4_SCRIPT = 'star-map-b4-prototype.js';
const PUBLIC_B5_PAGE = 'star-map-b5-prototype.html';
const PUBLIC_B5_SCRIPT = 'star-map-b5-prototype.js';

function removeLocalPrototypeArtifacts() {
  let removed = 0;

  function removeFrom(directory) {
    if (!fs.existsSync(directory)) return;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'prototypes') {
          fs.rmSync(entryPath, { recursive: true, force: true });
          removed += 1;
        } else {
          removeFrom(entryPath);
        }
        continue;
      }

      const isPrototypePage = PROTOTYPE_PAGE_PATTERN.test(entry.name)
        && entry.name !== PUBLIC_B4_PAGE
        && entry.name !== PUBLIC_B5_PAGE;
      const isPrototypeScript = (PROTOTYPE_SCRIPT_PATTERN.test(entry.name)
        && entry.name !== PUBLIC_B4_SCRIPT
        && entry.name !== PUBLIC_B5_SCRIPT)
        || PROTOTYPE_SUPPORT_SCRIPT_PATTERN.test(entry.name);
      if (!isPrototypePage && !isPrototypeScript) continue;
      fs.unlinkSync(entryPath);
      removed += 1;
    }
  }

  removeFrom(DIST);

  if (removed > 0) {
    console.log(`[build] Removed ${removed} local prototype artifact(s).`);
  }
}

async function buildJS() {
  console.log('[esbuild] Bundling JS...');

  // Keep the common shell in bundle.js. Reader and archive modules are
  // lazy imports, versioned by content so cross-page cache reuse is safe.
  const jsDir = path.join(DIST, 'js');
  const { metafile } = await esbuild.build({
    entryPoints: { bundle: path.join(SRC_JS, 'main.js') },
    bundle: true,
    format: 'esm',
    charset: 'utf8',
    outdir: jsDir,
    splitting: true,
    chunkNames: 'chunks/[name]-[hash]',
    metafile: true,
    target: 'es2020',
    minify: true,
    sourcemap: false,
    drop: ['console'],
    logLevel: 'info',
  });

  // Only prune files in our generated chunk directory, after a successful build.
  const outputs = new Set(Object.keys(metafile.outputs).map(name => path.resolve(name)));
  const chunks = path.join(jsDir, 'chunks');
  for (const file of fs.readdirSync(chunks, { withFileTypes: true })) {
    if (!file.isFile() || !/^[\w-]+-[A-Z0-9]{8}\.js$/.test(file.name)) continue;
    const fullPath = path.join(chunks, file.name);
    if (!outputs.has(fullPath)) fs.unlinkSync(fullPath);
  }

  // Bundle star-map-entry.js → star-map-3d.js (star map page only, includes Three.js)
  await esbuild.build({
    entryPoints: [path.join(SRC_JS, 'star-map-entry.js')],
    bundle: true,
    format: 'iife',
    globalName: 'SM3D',
    outfile: path.join(DIST, 'js', 'star-map-3d.js'),
    splitting: false,
    target: 'es2020',
    minify: true,
    sourcemap: false,
    drop: ['console'],
    logLevel: 'info',
  });

  // Search has its own small entry; Pagefind loads only after a query.
  await esbuild.build({
    entryPoints: [path.join(SRC_JS, 'archive-search-entry.js')],
    bundle: true,
    format: 'iife',
    outfile: path.join(DIST, 'js', 'archive-search.js'),
    charset: 'utf8',
    target: 'es2020',
    minify: true,
    sourcemap: false,
    logLevel: 'info',
  });

  // Copy virtual-timeline.js to dist
  fs.mkdirSync(path.join(DIST, 'js'), { recursive: true });
  fs.copyFileSync(
    path.join(LIB_JS, 'virtual-timeline.js'),
    path.join(DIST, 'js', 'virtual-timeline.js')
  );

  // Remove obsolete world bundles from the short-lived four-entry experiment.
  for (const staleBundle of ['arknights.js', 'wh40k.js']) {
    const stalePath = path.join(DIST, 'js', staleBundle);
    if (fs.existsSync(stalePath)) fs.unlinkSync(stalePath);
  }

  // Clean up stale source maps from previous builds
  const staleMaps = fs.readdirSync(path.join(DIST, 'js')).filter(f => f.endsWith('.map'));
  for (const f of staleMaps) fs.unlinkSync(path.join(DIST, 'js', f));
  if (staleMaps.length > 0) console.log(`[esbuild] Removed ${staleMaps.length} stale source map(s).`);

  console.log('[esbuild] JS bundles complete.');
}

async function buildCSS() {
  console.log('[build] Minifying CSS...');
  fs.mkdirSync(path.join(DIST, 'css'), { recursive: true });
  const cssDir = path.join(__dirname, 'src', 'css');
  const files = fs.readdirSync(cssDir).filter(f => f.endsWith('.css'));
  for (const f of files) {
    const source = fs.readFileSync(path.join(cssDir, f), 'utf8');
    const { code } = await esbuild.transform(source, {
      loader: 'css', sourcefile: f, minify: true, charset: 'utf8', target: 'es2020',
    });
    fs.writeFileSync(path.join(DIST, 'css', f), code);
  }
}

/**
 * Build-time image optimization pipeline.
 * Scans data JSON for referenced images, generates WebP at 320/640/960,
 * and post-processes dist data JSON to point src at the 960w WebP.
 */
async function buildImages({ distDir = DIST, sourceDir = path.join(__dirname, 'src', 'assets', 'images') } = {}) {
  const { default: Image } = await import('@11ty/eleventy-img');

  // Collect the images actually admitted into generated distribution data.
  // Source JSON can contain legacy FFXIV references that the media-admission
  // stage intentionally removes before this optimization pass.
  const dataDir = path.join(distDir, 'data');
  const imageRefs = new Set();
  for (const file of fs.readdirSync(dataDir).filter(f => f.endsWith('.json'))) {
    const content = fs.readFileSync(path.join(dataDir, file), 'utf-8');
    const matches = content.matchAll(/"src"\s*:\s*"\.\/assets\/images\/([^"]+)"/g);
    for (const m of matches) imageRefs.add(m[1]);
  }

  if (imageRefs.size === 0) {
    console.log('[build] No images referenced in data — skipping optimisation.');
    return;
  }

  console.log(`[build] Optimising ${imageRefs.size} referenced images…`);

  let count = 0, skipped = 0, preservedOriginals = 0;
  let totalRaw = 0, totalWebp = 0;
  const processed = new Set(); // relPath → true (for post-processing)

  // Process in parallel batches of 8 to keep memory in check
  const CONCURRENCY = 8;
  const refs = [...imageRefs];
  for (let i = 0; i < refs.length; i += CONCURRENCY) {
    const batch = refs.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async (relPath) => {
      // FFXIV public originals are intentionally admitted at source quality;
      // do not replace them with the 960w optimization derivative.
      if (relPath.startsWith('ff14/public-originals/')) {
        preservedOriginals++;
        return;
      }
      const srcPath = path.join(sourceDir, relPath);
      if (!fs.existsSync(srcPath)) { skipped++; return; }

      const originalSize = fs.statSync(srcPath).size;
      const outputDir = path.join(distDir, 'assets', 'images', path.dirname(relPath));
      fs.mkdirSync(outputDir, { recursive: true });
      const name = path.basename(relPath, path.extname(relPath));

      try {
        const metadata = await Image(srcPath, {
          widths: [320, 640, 960],
          formats: ['webp'],
          outputDir,
          urlPath: `./assets/images/${path.dirname(relPath)}/`,
          sharpWebpOptions: { quality: 75 },
          filenameFormat: (_id, _src, width, format) => `${name}-${width}w.${format}`,
        });

        const webp960 = metadata.webp?.find(m => m.width === 960);
        if (webp960) {
          totalRaw += originalSize;
          totalWebp += webp960.size;
          processed.add(relPath);
        }
        count++;
      } catch (err) {
        console.warn(`  ⚠ Skipping ${relPath}: ${err.message}`);
        skipped++;
      }
    }));
  }

  const pct = totalRaw > 0 ? ((1 - totalWebp / totalRaw) * 100).toFixed(0) : 0;
  console.log(`[build] Images: ${count} processed, ${skipped} skipped, ${preservedOriginals} source originals preserved, ${totalRaw > 0 ? `960w WebP ${pct}% smaller (${(totalRaw/1024/1024).toFixed(1)}MB → ${(totalWebp/1024/1024).toFixed(1)}MB)` : ''}`);

  // Post-process dist data JSON: point src at 960w WebP instead of original
  if (processed.size > 0) {
    const distDataDir = path.join(distDir, 'data');
    for (const file of fs.readdirSync(distDataDir).filter(f => f.endsWith('.json') && f !== 'event-index.json')) {
      const filePath = path.join(distDataDir, file);
      let content = fs.readFileSync(filePath, 'utf-8');
      let changed = false;
      for (const relPath of processed) {
        const webpName = path.basename(relPath, path.extname(relPath)) + '-960w.webp';
        const webpRef = './assets/images/' + path.dirname(relPath).replace(/\\/g, '/') + '/' + webpName;
        const origRef = './assets/images/' + relPath.replace(/\\/g, '/');
        if (content.includes(origRef)) {
          content = content.split(origRef).join(webpRef);
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(filePath, content);
    }
    console.log('[build] Updated dist data JSON → image src now points to 960w WebP.');
  }

  // Remove original images that have been replaced by WebP versions
  if (processed.size > 0) {
    let cleaned = 0;
    let cleanedBytes = 0;
    for (const relPath of processed) {
      const origPath = path.join(distDir, 'assets', 'images', relPath);
      const name = path.basename(relPath, path.extname(relPath));
      const webp960 = path.join(distDir, 'assets', 'images', path.dirname(relPath), `${name}-960w.webp`);
      // Only delete original if WebP was generated and original still exists
      if (fs.existsSync(webp960) && fs.existsSync(origPath)) {
        cleanedBytes += fs.statSync(origPath).size;
        fs.unlinkSync(origPath);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`[build] Cleaned ${cleaned} original images, saved ${(cleanedBytes/1024/1024).toFixed(1)}MB from deploy.`);
    }
  }
}

async function main() {
  console.log('========================================');
  console.log('  群星之间 · 世界档案 — Build');
  console.log('========================================\n');

  // Step 1: Build JS bundles
  try {
    await buildJS();
  } catch (e) {
    console.error('[esbuild] JS build failed:', e.message);
    process.exit(1);
  }
  console.log('');

  // Step 2: Minify shared stylesheets
  await buildCSS();

  // Keep the reviewed B4 and B5 previews public; remove every older throwaway prototype.
  removeLocalPrototypeArtifacts();

  // Step 3: Optimize images (WebP generation)
  await buildImages();

  // Index validated records after their destination pages have been generated.
  await buildSearch(DIST);

  // Step 4: Verify critical output files
  const criticalFiles = [
    'js/bundle.js',
    'js/star-map-3d.js',
    'js/virtual-timeline.js',
    'js/archive-search.js',
    'pagefind/pagefind.js',
  ];
  for (const f of criticalFiles) {
    const fp = path.join(DIST, f);
    if (!fs.existsSync(fp)) {
      console.error(`[build] Missing critical file: ${f}`);
      process.exit(1);
    }
  }

  console.log('\n========================================');
  console.log('  Build complete! Output: dist/');
  console.log('========================================');
}

if (require.main === module) {
  main().catch(error => {
    console.error('[build] Fatal error:', error);
    process.exitCode = 1;
  });
}

module.exports = { buildImages };
