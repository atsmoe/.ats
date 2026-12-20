module.exports = function (eleventyConfig) {
  // 11ty doesn't need to copy data files — the build step writes them after 11ty runs.
  // changelog.json is written by convert-changelog.js to src/_data/ and then
  // copied here (it's small and not transformed by the validator).
  eleventyConfig.addPassthroughCopy({ 'src/_data/changelog.json': 'data/changelog.json' });

  // Passthrough: copy JS lib (virtual-timeline is external, not bundled)
  eleventyConfig.addPassthroughCopy({ 'src/js/lib': 'js' });

  // Passthrough: copy media assets
  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });

  // The development server watches source styles. Production writes minified files in build.js.
  eleventyConfig.addPassthroughCopy({ 'src/css': 'css' });
  eleventyConfig.addWatchTarget('src/css/');

  // Build version for cache busting — injected into <body data-version>
  // Uses GITHUB_SHA in CI, falls back to timestamp-based hash
  eleventyConfig.addGlobalData('buildVersion', process.env.GITHUB_SHA || Date.now().toString(36));

  return {
    dir: {
      input: 'src',
      output: 'dist',
      includes: '_includes',
      data: '_data',
    },
  };
};