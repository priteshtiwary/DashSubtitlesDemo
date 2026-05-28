DashSubtitlesDemo
=================

React Native Android app for playing DASH streams with custom SMPTE-TT
subtitle rendering. Uses ExoPlayer (via react-native-video) for playback
and a custom React Native overlay for subtitle display that respects
SMPTE-TT region-based positioning rules.


What it does
------------

- Plays DASH (MPD) streams with ExoPlayer's default transport controls
- Hides ExoPlayer's native SubtitleView
- Receives parsed cue data from ExoPlayer (text, bitmap, position info)
- Renders subtitles in a custom overlay that honours:
    tts:origin      (horizontal + vertical placement)
    tts:extent      (region width and height)
    tts:displayAlign (before / center / after)
    tts:textAlign   (left / center / right)
    tts:backgroundColor (region background colour)
- Supports both text-based (im1t) and image-based (im1i) SMPTE-TT profiles
- Tracks cue enter/exit lifecycle with fade animations
- Computes the letterboxed video rect so subtitles align to actual
  video content, not the player container


Setup
-----

1. npm install
2. Apply the react-native-video patch:
   The file patches/react-native-video+6.19.2.patch modifies
   ReactExoplayerView.java to emit the full Cue object (position, line,
   size, anchor, bitmap, windowColor etc.) as JSON instead of just the
   first cue's text string.

   Apply manually:
     Open node_modules/react-native-video/android/src/main/java/
       com/brentvatne/exoplayer/ReactExoplayerView.java
     Replace the onCues() method with the patched version in the diff.

   Or install patch-package and add a postinstall script.

3. Set your DASH URL in App.tsx (SOURCE_URI constant).

4. npx react-native run-android


Project structure
-----------------

App.tsx
  Main component. Sets up the Video player with controls, receives cue
  data via onTextTrackDataChanged, computes the video display rect
  (accounting for letterboxing), passes everything to CueOverlay.

src/CueOverlay.tsx
  Custom subtitle overlay. Maps ExoPlayer Cue fields to SMPTE-TT region
  parameters (ttsOriginX/Y, ttsExtentW/H, ttsDisplayAlign, ttsTextAlign,
  ttsBackgroundColor). Manages cue enter/exit lifecycle. Renders each
  active cue as an absolutely-positioned view inside the video rect.
  Handles both bitmap (Image) and text (Text) cue types.

patches/react-native-video+6.19.2.patch
  Diff for ReactExoplayerView.onCues(). The stock library only sends
  the first cue's plain text string. The patch serialises every cue
  in the CueGroup with all positional fields and bitmap data (base64 PNG).

android/app/src/main/AndroidManifest.xml
  Activity locked to landscape orientation.


Requirements
------------

- React Native 0.85+
- react-native-video 6.x
- Android SDK 24+
- Java 17
