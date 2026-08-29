import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { lavender, shadowAccent } from '../theme';

/**
 * VoiceOrb — the AI Voice Companion's primary visual element.
 *
 * Renders a stack of animated concentric circles that breathe
 * continuously, with an extra outer ring whose opacity pulses to
 * suggest listening/speaking. Color shifts based on `state`:
 *   - idle: muted lavender
 *   - listening: deep lavender + stronger pulse
 *   - thinking: medium lavender + steady medium pulse
 *   - speaking: deep lavender + faster pulse
 *   - interrupted: coral flash (kept distinct)
 *
 * Subtle by design — no jumpy scale or rotation.
 */

export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'interrupted';

export function VoiceOrb({
  state = 'idle',
  size = 220,
  level,
}: {
  state?: VoiceOrbState;
  size?: number;
  /** Optional audio level 0..1 from STT, used to scale the breathing. */
  level?: number;
}) {
  const breath = useRef(new Animated.Value(0)).current;
  const ringOpacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const baseDuration = state === 'speaking' ? 1400 : state === 'thinking' ? 1800 : 2000;
    breath.stopAnimation();
    ringOpacity.stopAnimation();

    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: baseDuration / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: baseDuration / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    breathLoop.start();

    const ringLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringOpacity, {
          toValue: state === 'listening' || state === 'speaking' ? 0.7 : 0.35,
          duration: baseDuration / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0.2,
          duration: baseDuration / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    ringLoop.start();

    return () => {
      breathLoop.stop();
      ringLoop.stop();
    };
  }, [state, breath, ringOpacity]);

  const baseScale = 0.92;
  const peakScale = state === 'listening' || state === 'speaking' ? 1.06 : 1.02;
  const scale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [baseScale, peakScale + (level ? level * 0.04 : 0)],
  });

  const innerColor =
    state === 'interrupted'
      ? '#E7795A'
      : state === 'listening'
        ? lavender.accentDark
        : state === 'speaking'
          ? lavender.accent
          : state === 'thinking'
            ? lavender[400]
            : lavender.accent;

  const ringSize = size * 1.25;
  const midSize = size * 0.78;
  const coreSize = size * 0.55;

  return (
    <View style={[styles.wrap, { width: ringSize, height: ringSize }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringSize,
            height: ringSize,
            borderRadius: ringSize / 2,
            opacity: ringOpacity,
            transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.mid,
          {
            width: midSize,
            height: midSize,
            borderRadius: midSize / 2,
            transform: [{ scale }],
          },
        ]}
      />
      <View
        style={[
          styles.core,
          {
            width: coreSize,
            height: coreSize,
            borderRadius: coreSize / 2,
            backgroundColor: innerColor,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    backgroundColor: lavender.soft,
    ...shadowAccent,
  },
  mid: {
    position: 'absolute',
    backgroundColor: lavender[200],
  },
  core: {
    ...shadowAccent,
  },
});
