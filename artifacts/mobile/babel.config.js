module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        'babel-preset-expo', // or your specific React Native preset
        { unstable_transformProfile: 'hermes-v0' }
      ],
    ],
  };
};
