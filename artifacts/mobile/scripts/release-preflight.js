const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const appConfig = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "app.json"), "utf8"),
);
const easConfig = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "eas.json"), "utf8"),
);
const packageConfig = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"),
);

const expo = appConfig.expo ?? {};
const ios = expo.ios ?? {};
const production = easConfig.build?.production ?? {};
const allDependencies = {
  ...(packageConfig.dependencies ?? {}),
  ...(packageConfig.devDependencies ?? {}),
};
const failures = [];

function requireValue(label, actual, expected) {
  if (actual !== expected) {
    failures.push(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

requireValue("Expo app name", expo.name, "Torchy");
requireValue("Expo slug", expo.slug, "torchy");
requireValue("iOS bundle identifier", ios.bundleIdentifier, "Torchy");
if (ios.bundleIdentifier === "com.torchy.workspace") {
  failures.push("iOS bundle identifier must not be com.torchy.workspace");
}
requireValue(
  "EAS project ID",
  expo.extra?.eas?.projectId,
  "378bc174-f3ac-4efa-99c5-c13f7948cc3d",
);
requireValue("New Architecture", expo.newArchEnabled, false);
requireValue("EAS app version source", easConfig.cli?.appVersionSource, "local");
requireValue("EAS production distribution", production.distribution, "store");
requireValue(
  "Production API URL",
  production.env?.EXPO_PUBLIC_API_URL,
  "https://gettorchy.com",
);
// index.js registers the FCM background handler before the app mounts, then loads
// expo-router/entry; accept it only while it still does so.
if (packageConfig.main === "index.js") {
  const entrySource = fs.readFileSync(path.join(projectRoot, "index.js"), "utf8");
  if (!entrySource.includes('require("expo-router/entry")')) {
    failures.push('Expo entry point: index.js must require("expo-router/entry")');
  }
} else {
  requireValue("Expo entry point", packageConfig.main, "expo-router/entry");
}

for (const bannedPackage of [
  "react-native-reanimated",
  "react-native-worklets",
  "react-native-worklets-core",
  "react-native-keyboard-controller",
  "expo-glass-effect",
]) {
  if (allDependencies[bannedPackage]) {
    failures.push(`${bannedPackage} must not be installed in the clean mobile shell`);
  }
}

if (easConfig.build?.["diagnostic-minimal"]) {
  failures.push("diagnostic-minimal must not remain in the clean production EAS config");
}

const pluginNames = (expo.plugins ?? []).map((plugin) =>
  Array.isArray(plugin) ? plugin[0] : plugin,
);
for (const requiredPlugin of [
  "expo-router",
  "expo-font",
  "expo-location",
  "expo-image-picker",
  "expo-audio",
  "expo-notifications",
]) {
  if (!pluginNames.includes(requiredPlugin)) {
    failures.push(`Expo plugin is required: ${requiredPlugin}`);
  }
}

for (const [label, value] of [
  ["microphone", ios.infoPlist?.NSMicrophoneUsageDescription],
  [
    "location",
    (expo.plugins ?? []).find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-location",
    )?.[1]?.locationWhenInUsePermission,
  ],
  [
    "camera",
    (expo.plugins ?? []).find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-image-picker",
    )?.[1]?.cameraPermission,
  ],
  [
    "photo library",
    (expo.plugins ?? []).find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-image-picker",
    )?.[1]?.photosPermission,
  ],
]) {
  if (typeof value !== "string" || value.trim().length === 0) {
    failures.push(`Missing iOS ${label} permission description`);
  }
}

const versionParts = String(expo.version ?? "")
  .split(".")
  .map((part) => Number.parseInt(part, 10));
const versionIsNewerThanRejected =
  versionParts.length === 3 &&
  versionParts.every(Number.isInteger) &&
  (versionParts[0] > 1 ||
    (versionParts[0] === 1 && versionParts[1] > 2) ||
    (versionParts[0] === 1 && versionParts[1] === 2 && versionParts[2] > 3));

if (!versionIsNewerThanRejected) {
  failures.push(`App version must be newer than rejected version 1.2.3; received ${expo.version}`);
}

requireValue("Clean migration app version", expo.version, "1.2.4");
// App Store Connect never accepts a build number twice, so require 27 (the clean
// migration build) or later rather than exactly 27.
if (!/^\d+$/.test(String(ios.buildNumber ?? "")) || Number(ios.buildNumber) < 27) {
  failures.push(`iOS build number must be a whole number >= 27; received ${JSON.stringify(ios.buildNumber)}`);
}

if (failures.length > 0) {
  console.error("Torchy production build preflight failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.info(
  `Torchy production build preflight passed for ${expo.version} (${ios.buildNumber}) / ${ios.bundleIdentifier}`,
);