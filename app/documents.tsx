/**
 * Documents Screen — Phase 5
 * 
 * Shows user's uploaded documents and required documents.
 * Uses expo-document-picker for real file selection.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { colors, spacing } from '../src/theme';
import { SectionHeader, styles as ui } from '../src/components/ui';
import { DocumentCard } from '../src/components/DocumentCard';
import { documentStore, DOCUMENT_TYPE_INFO, type DocumentRecord, type DocumentType } from '../src/features/documents';

export default function Documents() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedType, setSelectedType] = useState<DocumentType | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');

  useEffect(() => {
    // Subscribe to document store changes
    const unsubscribe = documentStore.subscribe((docs) => {
      setDocuments(docs);
    });

    return unsubscribe;
  }, []);

  const pickDocument = useCallback(async (type: DocumentType) => {
    setSelectedType(type);
    
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        return;
      }

      const file = result.assets[0];
      if (!file) return;

      // Validate file size (max 10MB)
      const maxSize = 10 * 1024 * 1024; // 10MB
      if (file.size && file.size > maxSize) {
        Alert.alert(
          'File Too Large',
          'Please select a file smaller than 10MB.',
          [{ text: 'OK' }]
        );
        return;
      }

      // Process the document
      await processDocument(type, file);
    } catch (error) {
      console.error('Document picker error:', error);
      Alert.alert(
        'Error',
        'Failed to select document. Please try again.',
        [{ text: 'OK' }]
      );
    }
  }, []);

  const processDocument = async (type: DocumentType, file: { uri: string; name: string; mimeType?: string; size?: number }) => {
    setUploading(true);
    setUploadProgress('Reading document...');

    try {
      // Add document to store with 'uploaded' status
      setUploadProgress('Uploading...');
      const docId = documentStore.addDocument({
        userId: 'current-user',
        type,
        label: DOCUMENT_TYPE_INFO[type]?.label || type,
        status: 'uploaded',
        fileUri: file.uri,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.mimeType,
      });

      // Process the document (mock for now)
      setUploadProgress('Processing document...');
      documentStore.updateDocumentStatus(docId, 'processing');

      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 1500));

      setUploadProgress('Extracting information...');

      // Mock extraction result
      const extraction = {
        documentId: docId,
        documentType: type,
        typeConfidence: 0.92,
        fields: [
          { name: 'name', label: 'Name', value: 'Extracted Name', confidence: 0.95 },
          { name: 'document_number', label: 'Document Number', value: 'XXXX XXXX XXXX', confidence: 0.88 },
        ],
        extractor: 'mock' as const,
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      documentStore.setExtraction(docId, extraction);

      setUploadProgress('Complete!');

      // Navigate to review screen
      setTimeout(() => {
        setUploading(false);
        setUploadProgress('');
        router.push(`/documents/${docId}`);
      }, 500);

    } catch (error) {
      console.error('Document processing error:', error);
      setUploading(false);
      setUploadProgress('');
      Alert.alert(
        'Processing Failed',
        'Failed to process document. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleDocumentPress = (doc: DocumentRecord) => {
    const buttons: Array<{ text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }> = [
      { text: 'Close', style: 'cancel' },
    ];
    
    if (doc.status !== 'verified') {
      buttons.push({ text: 'Request Verification', onPress: () => requestVerification(doc.id) });
    }
    buttons.push({ text: 'Remove', style: 'destructive', onPress: () => removeDocument(doc.id) });
    
    Alert.alert(
      doc.label,
      `Status: ${doc.status}\n\nExtraction: ${doc.status === 'extracted' || doc.status === 'needs_review' ? 'Available' : 'Not processed'}`,
      buttons
    );
  };

  const requestVerification = (docId: string) => {
    Alert.alert(
      'Verification Requested',
      'Verification request submitted. You will be notified when verification is complete.'
    );
  };

  const removeDocument = (docId: string) => {
    Alert.alert(
      'Remove Document',
      'Are you sure you want to remove this document?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => documentStore.removeDocument(docId) },
      ]
    );
  };

  // Get required document types (based on user profile)
  const requiredTypes: DocumentType[] = [
    'aadhaar',
    'income_certificate',
    'education_certificate',
    'domicile',
  ];

  // Categorize documents
  const uploadedDocs = documents.filter(d => 
    d.status !== 'missing' && d.status !== 'required'
  );
  const missingDocs = requiredTypes.filter(type => 
    !documents.some(d => d.type === type)
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>DOCUMENTS</Text>
        <Text style={styles.title}>Your Documents</Text>
        <Text style={styles.subtitle}>
          Upload and manage documents for applications.
        </Text>

        {/* Uploaded Documents */}
        <SectionHeader 
          title="Uploaded Documents" 
          action={`${uploadedDocs.length} documents`} 
        />
        
        {uploadedDocs.length > 0 ? (
          uploadedDocs.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onPress={() => handleDocumentPress(doc)}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No documents uploaded yet</Text>
          </View>
        )}

        {/* Missing Documents */}
        <SectionHeader title="Required Documents" />
      
        {missingDocs.map((type) => (
          <DocumentCard
            key={type}
            document={{
              id: `required-${type}`,
              userId: 'current-user',
              type,
              label: DOCUMENT_TYPE_INFO[type]?.label || type,
              status: 'missing',
            }}
            onUpload={() => pickDocument(type)}
          />
        ))}

        {/* Add Document Button */}
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => {
            Alert.alert(
              'Add Document',
              'Select document type to upload',
              requiredTypes.map(type => ({
                text: DOCUMENT_TYPE_INFO[type]?.label || type,
                style: 'default' as const,
                onPress: () => pickDocument(type),
              }))
            );
          }}
        >
          <Text style={styles.addButtonText}>+ Add Another Document</Text>
        </TouchableOpacity>

        {/* Upload Progress Indicator */}
        {uploading && (
          <View style={styles.uploadProgress}>
            <ActivityIndicator size="small" color={colors.forest} />
            <Text style={styles.uploadProgressText}>{uploadProgress}</Text>
          </View>
        )}

        {/* Privacy Notice */}
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Privacy Notice</Text>
          <Text style={styles.noticeText}>
            Your documents are stored securely on your device. Document contents are never logged or shared without your permission.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  eyebrow: { color: colors.coral, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: spacing.xl },
  emptyState: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  emptyText: { color: colors.muted, fontSize: 14 },
  addButton: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.forest,
    borderStyle: 'dashed',
    marginTop: spacing.lg,
  },
  addButtonText: { fontSize: 14, fontWeight: '600', color: colors.forest },
  uploadProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 12,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  uploadProgressText: { fontSize: 14, color: colors.forest },
  notice: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.xl,
    borderWidth: 1,
    borderColor: colors.line,
  },
  noticeTitle: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  noticeText: { fontSize: 12, color: colors.muted, lineHeight: 18 },
});
