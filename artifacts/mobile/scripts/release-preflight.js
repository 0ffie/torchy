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
const diagnosticMinimal = easConfig.build?.["diagnostic-minimal"] ?? {};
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
requireValue(
  "Production API URL",
  production.env?.EXPO_PUBLIC_API_URL,
  "https://gettorchy.com",
);
requireValue(
  "Minimal diagnostic startup mode",
  diagnosticMinimal.env?.EXPO_PUBLIC_STARTUP_MODE,
  "minimal",
);
requireValue(
  "Reanimated version",
  packageConfig.devDependencies?.["react-native-reanimated"],
  "~3.19.5",
);

if (packageConfig.devDependencies?.["react-native-worklets"]) {
  failures.push("react-native-worklets must not be installed with the SDK 54 legacy architecture");
}
if (packageConfig.devDependencies?.["react-native-keyboard-controller"]) {
  failures.push("react-native-keyboard-controller must not be mounted in the diagnostic startup build");
}

const babelConfig = fs.readFileSync(
  path.join(projectRoot, "babel.config.js"),
  "utf8",
);
const reanimatedPluginOccurrences =
  babelConfig.match(/react-native-reanimated\/plugin/g)?.length ?? 0;
if (reanimatedPluginOccurrences !== 1) {
  failures.push(
    `Babel must configure react-native-reanimated/plugin exactly once; found ${reanimatedPluginOccurrences}`,
  );
}
if (!/plugins:\s*\[\s*["']react-native-reanimated\/plugin["']\s*\]/s.test(babelConfig)) {
  failures.push("react-native-reanimated/plugin must be the only explicit Babel plugin");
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

const buildNumber = Number.parseInt(String(ios.buildNumber ?? ""), 10);
if (!Number.isInteger(buildNumber) || buildNumber <= 25) {
  failures.push(`iOS build number must be greater than crashing TestFlight build 25; received ${ios.buildNumber}`);
}

if (failures.length > 0) {
  console.error("Torchy production build preflight failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.info(
  `Torchy production build preflight passed for ${expo.version} (${ios.buildNumber}) / ${ios.bundleIdentifier}`,
);