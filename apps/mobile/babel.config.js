module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Required for PowerSync watched queries (async iterators) in Expo.
      '@babel/plugin-transform-async-generator-functions',
      'react-native-reanimated/plugin',
    ],
  };
};
