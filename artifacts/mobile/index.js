const { installGlobalErrorHandler } = require("./lib/startupDiagnostics");

installGlobalErrorHandler();
require("expo-router/entry");