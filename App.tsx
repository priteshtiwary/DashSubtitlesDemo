import React, {useCallback, useMemo, useState} from 'react';
import {LayoutChangeEvent, StatusBar, StyleSheet, View} from 'react-native';
import Video, {
  OnLoadData,
  OnTextTrackDataChangedData,
  SelectedTrackType,
} from 'react-native-video';
import {CueOverlay, RawCue} from './src/CueOverlay';

// Replace with your DASH stream URL
const SOURCE_URI = '';

function App(): React.JSX.Element {
  const [cues, setCues] = useState<RawCue[]>([]);
  const [natural, setNatural] = useState({w: 16, h: 9});
  const [container, setContainer] = useState({w: 0, h: 0});

  const onLoad = useCallback((d: OnLoadData) => {
    const n = d.naturalSize;
    if (n && n.width && n.height) {
      setNatural({w: Number(n.width), h: Number(n.height)});
    }
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    setContainer({w: width, h: height});
  }, []);

  const onTextTrackDataChanged = useCallback(
    (e: OnTextTrackDataChangedData) => {
      const raw = (e as any).subtitleTracks ?? '';
      if (!raw) {
        setCues([]);
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCues(parsed as RawCue[]);
          return;
        }
      } catch {
        // fallback for unpatched builds
      }
      setCues(typeof raw === 'string' && raw.length ? [{text: raw}] : []);
    },
    [],
  );

  const videoRect = useMemo(() => {
    if (!container.w || !container.h) return {x: 0, y: 0, w: 0, h: 0};
    const contentAR = natural.w / natural.h;
    const containerAR = container.w / container.h;
    if (containerAR > contentAR) {
      const w = container.h * contentAR;
      return {x: (container.w - w) / 2, y: 0, w, h: container.h};
    }
    const h = container.w / contentAR;
    return {x: 0, y: (container.h - h) / 2, w: container.w, h};
  }, [container, natural]);

  return (
    <View style={styles.root} onLayout={onLayout}>
      <StatusBar hidden />
      <Video
        source={{uri: SOURCE_URI, type: 'mpd'}}
        style={styles.video}
        controls
        resizeMode="contain"
        subtitleStyle={{opacity: 0}}
        selectedTextTrack={{type: SelectedTrackType.LANGUAGE, value: 'en'}}
        onLoad={onLoad}
        onTextTrackDataChanged={onTextTrackDataChanged}
        onError={e => console.warn('Video error', e)}
      />
      <CueOverlay cues={cues} videoRect={videoRect} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#000'},
  video: {flex: 1},
});

export default App;
