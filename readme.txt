DashSubtitlesDemo

DASH playback on Android with custom SMPTE-TT subtitle overlay.
react-native-video (ExoPlayer) handles playback, a patched onCues() exposes the full
Cue data, and a React Native overlay renders subtitles using SMPTE-TT region rules.

Supports both im1t (text) and im1i (image/bitmap) profiles.


Setup

1. npm install
2. Apply patches/react-native-video+6.19.2.patch to ReactExoplayerView.java
   (or use patch-package)
3. Set your DASH URL in App.tsx — SOURCE_URI
4. npx react-native run-android


Files

App.tsx                  — player + letterbox rect + cue parsing
src/CueOverlay.tsx       — subtitle overlay (SMPTE-TT positioning, enter/exit lifecycle)
patches/                 — native patch for full Cue serialisation


Requires

React Native 0.85+, react-native-video 6.x, Android SDK 24+, Java 17
