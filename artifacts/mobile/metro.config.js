const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// pnpm creates _tmp_<N> staging directories during package installation and
// removes them when done. Metro's FallbackWatcher (used when Watchman is
// unavailable, e.g. on Replit) can race with pnpm and try to watch one of
// these directories after it has already been deleted, producing:
//   Error: ENOENT: no such file or directory, watch '...@expo+prebuild-config_tmp_<N>'
// Blocking _tmp_ paths entirely prevents this crash.
const blockList = [
  // pnpm virtual-store staging directories
  /node_modules[/\\]\.pnpm[/\\].*_tmp_[^/\\]*/,
  // pnpm content-addressable store (not needed by Metro)
  /node_modules[/\\]\.pnpm[/\\]\.store/,
];

const existingBlockList = config.resolver?.blockList;
if (existingBlockList) {
  const existing = Array.isArray(existingBlockList)
    ? existingBlockList
    : [existingBlockList];
  config.resolver.blockList = [...existing, ...blockList];
} else {
  config.resolver = { ...config.resolver, blockList };
}

module.exports = config;
