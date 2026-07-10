---
name: Expo Router typed routes quirks
description: Known TS failures with certain route string formats in this project.
---

## Rule
Tab group routes like `"/(tabs)/"` or `"/(tabs)/index"` fail TypeScript (`TS2345`) when passed to `router.replace()` / `router.push()`.

**Why:** Expo Router's generated typed route union doesn't include the group syntax `(tabs)` as a valid string literal — only the underlying screen paths are typed.

**How to apply:**
- To navigate to the consumer home from business screens: `router.replace("/" as any)`
- All business screens are already registered in `_layout.tsx` as named Stack.Screen entries; use their paths directly (e.g., `"/business/dashboard"`, `"/business/jobs"`).
