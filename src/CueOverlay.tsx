import React, {useEffect, useRef, useState} from 'react';
import {Animated, Image, LayoutChangeEvent, Text, View} from 'react-native';

const ANCHOR_START = 0;
const ANCHOR_MIDDLE = 1;
const ANCHOR_END = 2;

const ENTER_MS = 120;
const EXIT_MS = 180;

export type RawCue = {
  text?: string | null;
  bitmap?: string | null;
  bitmapHeight?: number | null;
  line?: number | null;
  lineType?: number;
  lineAnchor?: number;
  position?: number | null;
  positionAnchor?: number;
  size?: number | null;
  textAlignment?: 'ALIGN_NORMAL' | 'ALIGN_CENTER' | 'ALIGN_OPPOSITE';
  windowColor?: number;
  textSizeType?: number;
  textSize?: number;
  verticalType?: number;
};

interface SmpteRegion {
  ttsOriginX: number;
  ttsOriginY: number;
  ttsExtentW: number;
  ttsExtentH: number | null;
  ttsDisplayAlign: 'before' | 'center' | 'after';
  ttsTextAlign: 'left' | 'center' | 'right';
  ttsBackgroundColor: string;
}

type ActiveCue = {
  id: string;
  cue: RawCue;
  region: SmpteRegion;
  state: 'entering' | 'visible' | 'exiting';
};

type Rect = {x: number; y: number; w: number; h: number};

function mapCueToSmpteRegion(c: RawCue): SmpteRegion {
  const ttsExtentW = fin(c.size) ?? 1;
  const ttsExtentH = fin(c.bitmapHeight) ?? null;

  const rawPosX = fin(c.position) ?? 0.5;
  const posAnchor = validAnchor(c.positionAnchor, ANCHOR_MIDDLE);
  let ttsOriginX: number;
  if (posAnchor === ANCHOR_END) {
    ttsOriginX = rawPosX - ttsExtentW;
  } else if (posAnchor === ANCHOR_MIDDLE) {
    ttsOriginX = rawPosX - ttsExtentW / 2;
  } else {
    ttsOriginX = rawPosX;
  }
  ttsOriginX = clamp(ttsOriginX, 0, 1 - ttsExtentW);

  const rawPosY = fin(c.line) ?? 0.85;
  const lineAnchor = validAnchor(c.lineAnchor, ANCHOR_END);

  const ttsDisplayAlign: 'before' | 'center' | 'after' =
    lineAnchor === ANCHOR_START
      ? 'before'
      : lineAnchor === ANCHOR_MIDDLE
      ? 'center'
      : 'after';

  const ttsOriginY = rawPosY;

  const ttsTextAlign: 'left' | 'center' | 'right' =
    c.textAlignment === 'ALIGN_CENTER'
      ? 'center'
      : c.textAlignment === 'ALIGN_OPPOSITE'
      ? 'right'
      : c.textAlignment === 'ALIGN_NORMAL'
      ? 'left'
      : 'center';

  const ttsBackgroundColor =
    typeof c.windowColor === 'number'
      ? argbIntToCss(c.windowColor)
      : c.bitmap
      ? 'transparent'
      : 'rgba(0,0,0,0.55)';

  return {
    ttsOriginX,
    ttsOriginY,
    ttsExtentW,
    ttsExtentH,
    ttsDisplayAlign,
    ttsTextAlign,
    ttsBackgroundColor,
  };
}

function cueKey(c: RawCue): string {
  if (c.bitmap) {
    return `bmp|${c.line ?? ''}|${c.position ?? ''}|${c.size ?? ''}`;
  }
  return [
    c.text ?? '',
    c.line ?? '',
    c.position ?? '',
    c.lineAnchor ?? '',
    c.positionAnchor ?? '',
    c.size ?? '',
  ].join('|');
}

export function CueOverlay({
  cues,
  videoRect,
}: {
  cues: RawCue[];
  videoRect: Rect;
}) {
  const [active, setActive] = useState<ActiveCue[]>([]);
  const exitTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  useEffect(() => {
    const incomingMap = new Map<string, {cue: RawCue; region: SmpteRegion}>();
    for (const c of cues) {
      incomingMap.set(cueKey(c), {cue: c, region: mapCueToSmpteRegion(c)});
    }

    setActive(prev => {
      const next: ActiveCue[] = [];
      const seen = new Set<string>();

      for (const p of prev) {
        const incoming = incomingMap.get(p.id);
        if (incoming) {
          const t = exitTimers.current.get(p.id);
          if (t) {
            clearTimeout(t);
            exitTimers.current.delete(p.id);
          }
          next.push({
            id: p.id,
            cue: incoming.cue,
            region: incoming.region,
            state: p.state === 'entering' ? 'entering' : 'visible',
          });
          seen.add(p.id);
        } else if (p.state !== 'exiting') {
          if (!exitTimers.current.has(p.id)) {
            const id = p.id;
            const timer = setTimeout(() => {
              setActive(curr => curr.filter(a => a.id !== id));
              exitTimers.current.delete(id);
            }, EXIT_MS);
            exitTimers.current.set(id, timer);
          }
          next.push({...p, state: 'exiting'});
          seen.add(p.id);
        } else {
          next.push(p);
          seen.add(p.id);
        }
      }

      for (const [id, {cue, region}] of incomingMap) {
        if (!seen.has(id)) {
          next.push({id, cue, region, state: 'entering'});
        }
      }
      return next;
    });
  }, [cues]);

  useEffect(() => {
    return () => {
      for (const t of exitTimers.current.values()) clearTimeout(t);
      exitTimers.current.clear();
    };
  }, []);

  if (!videoRect.w || !videoRect.h) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: videoRect.x,
        top: videoRect.y,
        width: videoRect.w,
        height: videoRect.h,
      }}>
      {active.map(a => (
        <SmptePositionedCue
          key={a.id}
          active={a}
          containerW={videoRect.w}
          containerH={videoRect.h}
        />
      ))}
    </View>
  );
}

function SmptePositionedCue({
  active,
  containerW,
  containerH,
}: {
  active: ActiveCue;
  containerW: number;
  containerH: number;
}) {
  const opacity = useRef(
    new Animated.Value(active.state === 'entering' ? 0 : 1),
  ).current;
  const [measuredH, setMeasuredH] = useState(0);

  useEffect(() => {
    if (active.state === 'entering') {
      console.log(
        '[cue:enter]',
        active.cue.bitmap ? '<bitmap>' : JSON.stringify(active.cue.text),
      );
    } else if (active.state === 'exiting') {
      console.log(
        '[cue:exit]',
        active.cue.bitmap ? '<bitmap>' : JSON.stringify(active.cue.text),
      );
    }
    Animated.timing(opacity, {
      toValue: active.state === 'exiting' ? 0 : 1,
      duration: active.state === 'exiting' ? EXIT_MS : ENTER_MS,
      useNativeDriver: true,
    }).start();
  }, [active.state, opacity, active.cue.text, active.cue.bitmap]);

  const {cue, region} = active;
  const isBitmap = !!cue.bitmap;

  const widthPx = region.ttsExtentW * containerW;
  const heightPx =
    region.ttsExtentH != null ? region.ttsExtentH * containerH : null;

  const leftPx = region.ttsOriginX * containerW;

  const anchorY = region.ttsOriginY * containerH;
  const effectiveH = heightPx ?? measuredH;
  let topPx: number;
  switch (region.ttsDisplayAlign) {
    case 'before':
      topPx = anchorY;
      break;
    case 'center':
      topPx = anchorY - effectiveH / 2;
      break;
    case 'after':
    default:
      topPx = anchorY - effectiveH;
      break;
  }
  topPx = clamp(topPx, 0, Math.max(0, containerH - effectiveH));

  const fontSize = Math.max(14, Math.round(containerH / 18));

  return (
    <Animated.View
      onLayout={(e: LayoutChangeEvent) =>
        setMeasuredH(e.nativeEvent.layout.height)
      }
      style={{
        position: 'absolute',
        left: leftPx,
        top: topPx,
        width: widthPx,
        ...(heightPx != null ? {height: heightPx} : {}),
        opacity,
      }}>
      {isBitmap ? (
        <Image
          source={{uri: `data:image/png;base64,${cue.bitmap}`}}
          style={{
            width: widthPx,
            height: heightPx ?? widthPx * 0.15,
          }}
          resizeMode="contain"
        />
      ) : (
        <Text
          style={{
            color: '#fff',
            fontSize,
            lineHeight: Math.round(fontSize * 1.25),
            textAlign: region.ttsTextAlign,
            backgroundColor: region.ttsBackgroundColor,
            paddingHorizontal: 6,
            paddingVertical: 2,
            textShadowColor: 'rgba(0,0,0,0.9)',
            textShadowOffset: {width: 0, height: 1},
            textShadowRadius: 3,
          }}>
          {(cue.text ?? '').replace(/\\n/g, '\n')}
        </Text>
      )}
    </Animated.View>
  );
}

function fin(n: number | null | undefined): number | null {
  return typeof n === 'number' && isFinite(n) ? n : null;
}
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
function validAnchor(v: number | undefined, fallback: number): number {
  if (v === ANCHOR_START || v === ANCHOR_MIDDLE || v === ANCHOR_END) return v;
  return fallback;
}
function argbIntToCss(argb: number) {
  const u = argb >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = (u >>> 16) & 0xff;
  const g = (u >>> 8) & 0xff;
  const b = u & 0xff;
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}
