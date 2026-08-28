import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, spacing } from '../theme';
import type { DocumentRecord } from '../features/documents';
import { getStatusLabel, getStatusColor } from '../features/documents';

interface DocumentCardProps {
  document: DocumentRecord;
  onPress?: () => void;
  onUpload?: () => void;
}

/**
 * DocumentCard — shows document status and upload action
 */
export function DocumentCard({ document, onPress, onUpload }: DocumentCardProps) {
  const statusColor = getStatusColor(document.status);
  const statusLabel = getStatusLabel(document.status);
  const needsUpload = document.status === 'missing' || document.status === 'required';

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
    >
      <View style={styles.header}>
        <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
        <Text style={styles.label}>{document.label}</Text>
      </View>

      <View style={styles.statusRow}>
        <Text style={[styles.statusText, { color: statusColor }]}>
          {statusLabel}
        </Text>
        {document.uploadedAt && (
          <Text style={styles.uploadDate}>
            Uploaded {formatDate(document.uploadedAt)}
          </Text>
        )}
      </View>

      {document.status === 'processing' && (
        <View style={styles.processingBar}>
          <View style={styles.processingIndicator} />
        </View>
      )}

      {needsUpload && onUpload && (
        <TouchableOpacity style={styles.uploadButton} onPress={onUpload}>
          <Text style={styles.uploadButtonText}>Upload Document</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

function formatDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.sm,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
    flex: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  uploadDate: {
    fontSize: 12,
    color: colors.muted,
  },
  processingBar: {
    height: 3,
    backgroundColor: colors.line,
    borderRadius: 2,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  processingIndicator: {
    width: '40%',
    height: '100%',
    backgroundColor: colors.forest,
    borderRadius: 2,
  },
  uploadButton: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.forest + '15',
    borderRadius: 8,
    alignItems: 'center',
  },
  uploadButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.forest,
  },
});

export default DocumentCard;
