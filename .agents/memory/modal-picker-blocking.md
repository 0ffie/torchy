---
name: Modal animation blocking native pickers
description: Why animationType="fade" on React Native Modal silently blocks launchCameraAsync / launchImageLibraryAsync / native permission dialogs on iOS, and the fix.
---

## Rule
Set `animationType="none"` on any Modal that, when dismissed, must immediately launch a native iOS controller (camera, photo picker, permission alert, audio recorder).

**Why:** On iOS, `animationType="fade"` keeps the native UIViewController alive during the ~300ms CSS-equivalent animation. When you call `launchCameraAsync` / `launchImageLibraryAsync` / `requestRecordingPermissionsAsync` during that window, UIKit silently rejects presenting the new controller ("attempted to present … whose view is not in the window hierarchy"). The 350ms `setTimeout` workaround is unreliable because the actual dismiss duration varies.

**How to apply:**
- Attachment sheets that trigger camera/photo: `animationType="none"`
- Pre-permission explainer modals before mic/camera: `animationType="none"`
- After `setShowModal(false)`, pair with `InteractionManager.runAfterInteractions()` (for image pickers) or a single `await new Promise(r => setTimeout(r, 0))` (for permission dialogs) to let the React state commit before calling the native API.
- For purely informational/UX modals that don't lead to native APIs: `animationType="fade"` or `"slide"` is fine.
