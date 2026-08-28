/**
 * NetworkBanner — shows connectivity status at the top of a screen.
 *
 * Only visible when offline or unknown. Transparent when online.
 * Does not block the UI — purely informational.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../theme';
import type { NetworkStatus } from '../../../types';

interface Props {
  status: NetworkStatus;
}

export function NetworkBanner({ status }: Props) {
  if (status === 'online') return null;

  const isOffline = status === 'offline';

  return (
    <View style={[styles.banner, isOffline ? styles.offline : styles.weak]}>
      <Text style={styles.dot}>{isOffline ? '⊗' : '⚠'}</Text>
      <Text style={styles.text}>
        {isOffline
          ? 'You are offline. Vaani may not be able to respond.'
          : 'Connection quality is unknown. Responses may be delayed.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  offline: {
    backgroundColor: '#FBE9E9',
  },
  weak: {
    backgroundColor: '#FDF3DC',
  },
  dot: {
    fontSize: 14,
    color: colors.error,
  },
  text: {
    flex: 1,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 17,
  },
});
