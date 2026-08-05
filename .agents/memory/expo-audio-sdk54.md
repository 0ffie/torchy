---
name: expo-audio SDK 54 recording API
description: Correct expo-audio hook-based recording API for SDK 54; replaces deprecated expo-av Audio.Recording pattern.
---

## Rule
Use `expo-audio` (not `expo-av`) for all recording and voice playback in SDK 54. `expo-av` Audio recording APIs return incorrect results or fail silently in Expo Go on SDK 54.

**Why:** expo-av recording was deprecated in SDK 54 and replaced by expo-audio. `Audio.requestPermissionsAsync()` and `new Audio.Recording()` from expo-av are no-ops or return wrong values in SDK 54 Expo Go builds.

## Correct imports
```ts
import {
  useAudioRecorder,
  useAudioRecorderState,
  useAudioPlayer,
  useAudioPlayerStatus,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
  RecordingPresets,
} from 'expo-audio';
```

## Recording flow
```ts
// Top-level hooks (must be unconditional)
const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
const recorderState = useAudioRecorderState(recorder, 250); // polls every 250ms

// Start:
await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
await recorder.prepareToRecordAsync();
recorder.record(); // synchronous

// Stop:
await recorder.stop();
const uri = recorder.uri; // string | null

// Cleanup:
await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
```

## RecorderState fields
- `recorderState.isRecording: boolean`
- `recorderState.durationMillis: number`
- `recorderState.canRecord: boolean`

## Playback flow (centralized — one player for the whole screen)
```ts
const audioPlayer = useAudioPlayer(); // no source initially
const audioPlayerStatus = useAudioPlayerStatus(audioPlayer);
// audioPlayerStatus.playing, .currentTime (seconds), .duration (seconds), .isLoaded

// Load + play a message:
audioPlayer.replace({ uri: fullUrl, headers: { Authorization: `Bearer ${token}` } });
audioPlayer.play();

// Toggle:
audioPlayerStatus.playing ? audioPlayer.pause() : audioPlayer.play();
```

## AudioMode properties (expo-audio, SDK 54)
- `allowsRecording: boolean` (iOS)
- `playsInSilentMode: boolean` (iOS)
- `interruptionMode: InterruptionMode`
Note: Property names differ from expo-av! expo-av used `allowsRecordingIOS` / `playsInSilentModeIOS`.
