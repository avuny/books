module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Required for PowerSync watched queries (async iterators) in Expo.
      '@babel/plugin-transform-async-generator-functions',
      // Required for Drizzle migrations: lets Metro import .sql files.
      ['babel-plugin-inline-import', { extensions: ['.sql'] }],
      'react-native-reanimated/plugin',
    ],
  };
};
