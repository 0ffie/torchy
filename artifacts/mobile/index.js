if (process.env.EXPO_PUBLIC_STARTUP_MODE === "minimal") {
  require("./diagnostics/minimalEntry");
} else {
  const { installGlobalErrorHandler } = require("./lib/startupDiagnostics");

  installGlobalErrorHandler();
  require("expo-router/entry");
}