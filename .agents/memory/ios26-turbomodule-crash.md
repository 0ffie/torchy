---
name: iOS 26 TurboModule release crash
description: Release-only iOS 26 crash constraint and the verification standard for Torchy native builds.
---

Treat `ObjCTurboModule::performVoidMethodInvocation` crashes on the TurboModule manager queue as a native release-build problem, not evidence of an auth, API, or UI failure. For SDK 54 containment, the legacy architecture requires Reanimated v3 and no react-native-worklets package.

**Why:** Apple reproduced an immediate SIGABRT on physical iOS 26 hardware, matching an upstream React Native 0.81.5 New Architecture issue that does not reproduce in Expo Go or development. JavaScript promise catches cannot contain an Objective-C exception that aborts inside TurboModule dispatch.

Apple's rejected binary also embedded a different bundle identifier from the App Store record, proving it was not produced from the authoritative mobile configuration.

**How to apply:** Preserve the existing EAS project and bundle ID, and reject split Expo/EAS configuration outside the mobile project. Require a clean physical TestFlight-style build, repeated cold launches, fresh-install and stored-session cases, and raw Apple/device crash logs before declaring the crash fixed.