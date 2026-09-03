module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        "babel-preset-expo",
        {
          unstable_transformImportMeta: true,
          reanimated: false,
          worklets: false,
        },
      ],
    ],
    plugins: ["react-native-reanimated/plugin"],
  };
};
