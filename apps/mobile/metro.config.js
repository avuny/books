// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// PowerSync does not work well with inline requires.
// See https://docs.powersync.com/client-sdks/reference/react-native-and-expo
config.transformer = {
  ...config.transformer,
  inlineRequires: {
    blockList: {
      [require.resolve('@powersync/react-native')]: true,
    },
  },
};

// Monorepo: resolve workspace packages (@avuny/*) from the repo root.
config.watchFolders = [__dirname, `${__dirname}/../..`];
config.resolver = {
  ...config.resolver,
  nodeModulesPaths: [`${__dirname}/node_modules`, `${__dirname}/../../node_modules`],
};

module.exports = config;
