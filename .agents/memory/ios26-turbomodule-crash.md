---
name: iOS 26 TurboModule release crash
description: Release-only iOS 26 crash constraint and the verification standard for Torchy native builds.
---

Treat `ObjCTurboModule::performVoidMethodInvocation` crashes on the TurboModule manager queue as a native release-build problem, not evidence of an auth, API, or UI failure. For SDK 54 containment, the legacy architecture requires Reanimated v3 and no react-native-worklets package.

**Why:** Apple reproduced an immediate SIGABRT on physical iOS 26 hardware, matching an upstream React Native 0.81.5 New Architecture issue that does not reproduce in Expo Go or development. JavaScript promise catches cannot contain an Objective-C exception that aborts inside TurboModule dispatch.

Reanimated v3 contains its own native worklet runtime. A crash stack containing `WorkletRuntime`, `ShareableWorklet`, or `UIScheduler` does not by itself prove that the separate `react-native-worklets` package was linked. Isolate root-mounted Reanimated consumers before removing Reanimated app-wide, and install the global JS handler before Expo Router so a later `RCTFatal` preserves the startup checkpoint and actual exception message.

**Why:** A later legacy-architecture TestFlight build failed through `RCTFatal` with Reanimated worklet frames. The only root-mounted third-party worklet consumer was an otherwise unused keyboard provider, making its removal a narrow diagnostic test rather than proof that Reanimated itself is fixed or safe.

If removing a suspected startup consumer removes its frames but the release still aborts through `RCTExceptionsManager` and `RCTNativeModule::invoke`, treat that as a changed execution path, not a solved root cause. Bisect with a separate store-build profile whose entry registers only a React Native `View`/`Text`, then restore one subsystem per physical build.

**Why:** Console-only JS diagnostics do not appear reliably in Apple crash reports, and changing several startup systems at once cannot identify the native method that raises the original exception.

The App Store record and Apple's rejected binary both use the literal bundle identifier `Torchy`; this is intentional and must not be normalized to a reverse-DNS identifier.

**How to apply:** Preserve the existing EAS project and literal bundle ID. The authoritative Expo/EAS app root is `artifacts/mobile`; a root-level profile mirror may make profile lookup convenient, but full EAS builds must run from the mobile app directory. Require a clean physical TestFlight-style build, repeated cold launches, fresh-install and stored-session cases, and raw Apple/device crash logs before declaring the crash fixed. Keep Reanimated v3's Babel plugin configured exactly once and last.