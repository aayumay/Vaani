/**
 * Documents Screen — Phase 14
 * 
 * Complete document workflow: Select → Validate → Upload → Process → Extract → 
 * Review → Confirm → Context Update → Eligibility Re-evaluation
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  SafeAreaView, 
  ScrollView, 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  Alert, 
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { colors, lavender, spacing, shadow } from '../src/theme';
import { SectionHeader, StatusBadge, styles as ui } from '../src/components/ui';
import { DocumentCard } from '../src/components/DocumentCard';
import { 
  documentStore, 
  DOCUMENT_TYPE_INFO, 
  type DocumentRecord, 
  type DocumentType,
} from '../src/features/documents';
import { demoJourneyService } from '../src/services/demo/DemoJourneyService';
import { languageService } from '../src/services/language/LanguageService';
import { offlineManager } from '../src/services/network/OfflineManager';

type UploadStep = 'idle' | 'selecting' | 'uploading' | 'processing' | 'extracting' | 'review' | 'complete' | 'error';

interface UploadProgress {
  step: UploadStep;
  progress: number;
  message: string;
  documentId?: string;
  error?: string;
}

export default function Documents() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({ step: 'idle', progress: 0, message: '' });
  const [selectedType, setSelectedType] = useState<DocumentType | null>(null);

  // Get language for UI
  const langPreference = languageService.getPreference();
  const isHindi = langPreference.preferred === 'hi';
  const isGujarati = langPreference.preferred === 'gu';

  // Subscribe to document store changes
  useEffect(() => {
    const unsubscribe = documentStore.subscribe((docs) => {
      setDocuments(docs);
    });

    return unsubscribe;
  }, []);

  // Check network before upload
  const canUpload = () => {
    if (!offlineManager.isOnline()) {
      Alert.alert(
        isHindi ? 'ऑफ़लाइन' : isGujarati ? 'ઑફલાઇન' : 'Offline',
        isHindi ? 'डॉक्यूमेंट अपलोड करने के लिए इंटरनेट की जरूरत है।' :
                 isGujarati ? 'દસ્તાવેજ અપલોડ કરવા માટે ઈન્ટરનેટ જરૂરી છે.' :
                 'Internet required to upload documents.',
        [{ text: 'OK' }]
      );
      return false;
    }
    return true;
  };

  const pickDocument = useCallback(async (type: DocumentType) => {
    if (!canUpload()) return;

    setSelectedType(type);
    setUploadProgress({ step: 'selecting', progress: 0.1, message: 'Opening document picker...' });

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        setUploadProgress({ step: 'idle', progress: 0, message: '' });
        return;
      }

      const file = result.assets[0];
      if (!file) {
        setUploadProgress({ step: 'error', progress: 0, message: '', error: 'No file selected' });
        return;
      }

      // Validate file size (max 10MB)
      const maxSize = 10 * 1024 * 1024; // 10MB
      if (file.size && file.size > maxSize) {
        Alert.alert(
          isHindi ? 'फ़ाइल बहुत बड़ी है' : isGujarati ? 'ફાઇલ ખૂબ મોટી છે' : 'File Too Large',
          isHindi ? 'कृपया 10MB से छोटी फ़ाइल चुनें।' :
                   isGujarati ? 'કૃપા કરીને 10MB કરતા નાની ફાઇલ પસંદ કરો.' :
                   'Please select a file under 10MB.',
          [{ text: 'OK' }]
        );
        setUploadProgress({ step: 'error', progress: 0, message: '' });
        return;
      }

      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
      if (file.mimeType && !allowedTypes.includes(file.mimeType.toLowerCase())) {
        Alert.alert(
          isHindi ? 'अमान्य फ़ाइल प्रकार' : isGujarati ? 'અમાન્ય ફાઇલ પ્રકાર' : 'Invalid File Type',
          isHindi ? 'केवल JPEG, PNG, या PDF फ़ाइलें स्वीकार की जाती हैं।' :
                   isGujarati ? 'માત્ર JPEG, PNG, અથવા PDF ફાઇલો સ્વીકારવામાં આવે છે.' :
                   'Only JPEG, PNG, or PDF files are accepted.',
          [{ text: 'OK' }]
        );
        setUploadProgress({ step: 'error', progress: 0, message: '' });
        return;
      }

      // Start upload process
      await processDocument(type, file);

    } catch (error) {
      console.error('Document picker error:', error);
      setUploadProgress({ 
        step: 'error', 
        progress: 0, 
        message: '', 
        error: isHindi ? 'चयन विफल' : isGujarati ? 'પસંદગી નિષ્ફળ' : 'Selection failed' 
      });
    }
  }, [isHindi, isGujarati]);

  const processDocument = async (
    type: DocumentType, 
    file: { uri: string; name: string; mimeType?: string; size?: number }
  ) => {
    setUploadProgress({ step: 'uploading', progress: 0.2, message: 'Uploading document...' });

    try {
      // Add document to store with 'uploaded' status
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

      // Notify journey service
      demoJourneyService.onDocumentUploadStart(type);

      setUploadProgress({ step: 'processing', progress: 0.4, message: 'Validating document...' });

      // Simulate processing stages
      await simulateProgress(0.4, 0.6, 1500);

      setUploadProgress({ 
        step: 'extracting', 
        progress: 0.6, 
        message: isHindi ? 'AI जानकारी निकाल रहा है...' : 
                   isGujarati ? 'AI માહિતી કાઢી રહ્યું છે...' :
                   'AI extracting information...',
        documentId: docId 
      });

      // Simulate AI extraction
      await simulateProgress(0.6, 0.8, 2000);

      // Set extraction result
      const extraction = {
        documentId: docId,
        documentType: type,
        typeConfidence: 0.92,
        fields: [
          { name: 'name', label: isHindi ? 'नाम' : isGujarati ? 'નામ' : 'Name', value: 'Extracted Value', confidence: 0.95 },
          { name: 'document_number', label: isHindi ? 'दस्तावेज़ नंबर' : isGujarati ? 'દસ્તાવેજ નંબર' : 'Document Number', value: 'XXXX XXXX XXXX', confidence: 0.88 },
        ],
        extractor: 'mock' as const,
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      documentStore.setExtraction(docId, extraction);
      documentStore.updateDocumentStatus(docId, 'needs_review');

      // Notify journey service
      demoJourneyService.onDocumentProcessing(docId);

      setUploadProgress({ 
        step: 'review', 
        progress: 0.9, 
        message: isHindi ? 'समीक्षा के लिए तैयार' : 
                   isGujarati ? 'સમીક્ષા માટે તૈયાર' :
                   'Ready for review',
        documentId: docId 
      });

      await simulateProgress(0.9, 1.0, 500);

      setUploadProgress({ 
        step: 'complete', 
        progress: 1.0, 
        message: isHindi ? 'पूर्ण!' : isGujarati ? 'પૂર્ણ!' : 'Complete!',
        documentId: docId 
      });

      // Navigate to review screen
      setTimeout(() => {
        setUploadProgress({ step: 'idle', progress: 0, message: '' });
        demoJourneyService.onDocumentReviewReady(docId);
        router.push(`/documents/${docId}`);
      }, 1000);

    } catch (error) {
      console.error('Document processing error:', error);
      setUploadProgress({ 
        step: 'error', 
        progress: 0, 
        message: '', 
        error: isHindi ? 'प्रोसेसिंग विफल' : isGujarati ? 'પ્રક્રિયા નિષ્ફળ' : 'Processing failed' 
      });
    }
  };

  const simulateProgress = (from: number, to: number, duration: number) => {
    return new Promise<void>((resolve) => {
      const start = Date.now();
      const update = () => {
        const elapsed = Date.now() - start;
        const progress = Math.min(from + (to - from) * (elapsed / duration), to);
        setUploadProgress(prev => ({ ...prev, progress }));
        
        if (elapsed < duration) {
          requestAnimationFrame(update);
        } else {
          resolve();
        }
      };
      update();
    });
  };

  const handleDocumentPress = (doc: DocumentRecord) => {
    if (doc.status === 'needs_review') {
      router.push(`/documents/${doc.id}`);
      return;
    }

    const buttons: Array<{ text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }> = [
      { text: 'Close', style: 'cancel' },
    ];
    
    if (doc.status !== 'verified') {
      buttons.push({ 
        text: isHindi ? 'समीक्षा करें' : isGujarati ? 'સમીક્ષા કરો' : 'Review', 
        onPress: () => router.push(`/documents/${doc.id}`) 
      });
    }
    buttons.push({ 
      text: isHindi ? 'हटाएं' : isGujarati ? 'દૂર કરો' : 'Remove', 
      style: 'destructive', 
      onPress: () => removeDocument(doc.id) 
    });
    
    Alert.alert(doc.label, `Status: ${doc.status}`, buttons);
  };

  const removeDocument = (docId: string) => {
    Alert.alert(
      isHindi ? 'दस्तावेज़ हटाएं' : isGujarati ? 'દસ્તાવેજ દૂર કરો' : 'Remove Document',
      isHindi ? 'क्या आप वाकई इसे हटाना चाहते हैं?' : 
               isGujarati ? 'શું તમે ખરેખર દૂર કરવા માંગો છો?' :
               'Are you sure you want to remove this?',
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

  // Progress messages
  const getProgressMessage = () => {
    switch (uploadProgress.step) {
      case 'selecting':
        return isHindi ? 'दस्तावेज़ चुन रहे हैं...' : isGujarati ? 'દસ્તાવેજ પસંદ કરી રહ્યા છીએ...' : 'Selecting document...';
      case 'uploading':
        return isHindi ? 'अपलोड हो रहा है...' : isGujarati ? 'અપલોડ થઈ રહ્યું છે...' : 'Uploading...';
      case 'processing':
        return isHindi ? 'प्रोसेस हो रहा है...' : isGujarati ? 'પ્રક્રિયા થઈ રહી છે...' : 'Processing...';
      case 'extracting':
        return isHindi ? 'AI जानकारी निकाल रहा है...' : isGujarati ? 'AI માહિતી કાઢી રહ્યું છે...' : 'Extracting information...';
      case 'review':
        return isHindi ? 'समीक्षा के लिए तैयार...' : isGujarati ? 'સમીક્ષા માટે તૈયાર...' : 'Ready for review...';
      case 'complete':
        return isHindi ? 'पूर्ण!' : isGujarati ? 'પૂર્ણ!' : 'Complete!';
      case 'error':
        return uploadProgress.error || (isHindi ? 'त्रुटि' : isGujarati ? 'ભૂલ' : 'Error');
      default:
        return '';
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <Text style={styles.eyebrow}>DOCUMENTS</Text>
        <Text style={styles.title}>
          {isHindi ? 'आपके दस्तावेज़' : isGujarati ? 'તમારા દસ્તાવેજો' : 'Your Documents'}
        </Text>
        <Text style={styles.subtitle}>
          {isHindi ? 'दस्तावेज़ अपलोड करें और प्रबंधित करें।' :
           isGujarati ? 'દસ્તાવેજો અપલોડ કરો અને સંચાલિત કરો.' :
           'Upload and manage documents.'}
        </Text>

        {/* Upload Progress */}
        {uploadProgress.step !== 'idle' && uploadProgress.step !== 'error' && (
          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <ActivityIndicator size="small" color={colors.forest} />
              <Text style={styles.progressMessage}>{uploadProgress.message}</Text>
            </View>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${uploadProgress.progress * 100}%` }]} />
            </View>
            <Text style={styles.progressStep}>
              {uploadProgress.step === 'uploading' && (isHindi ? 'चरण 1/4: अपलोड' : isGujarati ? 'પગલું 1/4: અપલોડ' : 'Step 1/4: Upload')}
              {uploadProgress.step === 'processing' && (isHindi ? 'चरण 2/4: प्रोसेस' : isGujarati ? 'પગલું 2/4: પ્રક્રિયા' : 'Step 2/4: Process')}
              {uploadProgress.step === 'extracting' && (isHindi ? 'चरण 3/4: निकाल रहे हैं' : isGujarati ? 'પગલું 3/4: કાઢી રહ્યા છીએ' : 'Step 3/4: Extract')}
              {uploadProgress.step === 'review' && (isHindi ? 'चरण 4/4: समीक्षा' : isGujarati ? 'પગલું 4/4: સમીક્ષા' : 'Step 4/4: Review')}
            </Text>
          </View>
        )}

        {/* Error State */}
        {uploadProgress.step === 'error' && (
          <View style={styles.errorCard}>
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.errorText}>
              {uploadProgress.error || (isHindi ? 'कुछ गलत हो गया' : isGujarati ? 'કંઈક ખોટું થયું' : 'Something went wrong')}
            </Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={() => setUploadProgress({ step: 'idle', progress: 0, message: '' })}
            >
              <Text style={styles.retryText}>
                {isHindi ? 'पुनः प्रयास करें' : isGujarati ? 'ફરી પ્રયાસ કરો' : 'Try Again'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Complete State */}
        {uploadProgress.step === 'complete' && (
          <View style={styles.completeCard}>
            <Text style={styles.completeIcon}>✅</Text>
            <Text style={styles.completeText}>
              {isHindi ? 'दस्तावेज़ अपलोड हो गया!' : isGujarati ? 'દસ્તાવેજ અપલોડ થઈ ગયો!' : 'Document uploaded!'}
            </Text>
          </View>
        )}

        {/* Uploaded Documents */}
        {uploadedDocs.length > 0 && (
          <>
            <SectionHeader 
              title={isHindi ? 'अपलोड किए गए' : isGujarati ? 'અપલોડ કરેલા' : 'Uploaded'} 
              action={`${uploadedDocs.length}`} 
            />
            {uploadedDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                onPress={() => handleDocumentPress(doc)}
              />
            ))}
          </>
        )}

        {/* Missing Documents */}
        <SectionHeader 
          title={isHindi ? 'आवश्यक दस्तावेज़' : isGujarati ? 'જરૂરી દસ્તાવેજો' : 'Required Documents'} 
        />
      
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
              isHindi ? 'दस्तावेज़ जोड़ें' : isGujarati ? 'દસ્તાવેજ ઉમેરો' : 'Add Document',
              isHindi ? 'दस्तावेज़ प्रकार चुनें' : isGujarati ? 'દસ્તાવેજ પ્રકાર પસંદ કરો' : 'Select document type',
              requiredTypes.map(type => ({
                text: DOCUMENT_TYPE_INFO[type]?.label || type,
                style: 'default' as const,
                onPress: () => pickDocument(type),
              }))
            );
          }}
        >
          <Text style={styles.addButtonText}>+ 
            {isHindi ? ' दस्तावेज़ जोड़ें' : isGujarati ? ' દસ્તાવેજ ઉમેરો' : ' Add Document'}
          </Text>
        </TouchableOpacity>

        {/* Privacy Notice */}
        <View style={styles.notice}>
          <Text style={styles.noticeIcon}>🔒</Text>
          <Text style={styles.noticeTitle}>
            {isHindi ? 'गोपनीयता सूचना' : isGujarati ? 'ગોપનીયતા નોંધ' : 'Privacy Notice'}
          </Text>
          <Text style={styles.noticeText}>
            {isHindi ? 'आपके दस्तावेज़ सुरक्षित रूप से संग्रहीत हैं। दस्तावेज़ सामग्री कभी भी लॉग या साझा नहीं की जाती।' :
             isGujarati ? 'તમારા દસ્તાવેજો સુરક્ષિત રીતે સંગ્રહિત છે. દસ્તાવેજ સામગ્રી ક્યારેય લૉગ અથવા શેર કરવામાં આવતી નથી.' :
             'Your documents are stored securely. Document contents are never logged or shared.'}
          </Text>
        </View>

        {/* Demo Notice */}
        <View style={styles.demoNotice}>
          <Text style={styles.demoNoticeText}>
            {isHindi ? '⚠️ यह एक डेमो है। वास्तविक AI निष्कर्षण के लिए बैकएंड से कनेक्ट करें।' :
             isGujarati ? '⚠️ આ એક ડેમો છે. વાસ્તવિક AI નિષ્કર્ષ માટે બેકએન્ડ સાથે કનેક્ટ કરો.' :
             '⚠️ This is a demo. Connect to backend for real AI extraction.'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: spacing.xl },
  
  // Progress Card
  progressCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    ...shadow,
  },
  progressHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  progressMessage: { fontSize: 14, fontWeight: '600', color: colors.ink },
  progressBar: { height: 6, backgroundColor: colors.line, borderRadius: 3, marginTop: spacing.md, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.forest, borderRadius: 3 },
  progressStep: { fontSize: 11, color: colors.muted, marginTop: spacing.sm, textAlign: 'center' },

  // Error Card
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.error,
  },
  errorIcon: { fontSize: 24, marginBottom: spacing.xs },
  errorText: { fontSize: 14, fontWeight: '600', color: colors.error, marginBottom: spacing.sm },
  retryButton: {
    backgroundColor: colors.error,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  retryText: { color: colors.white, fontSize: 13, fontWeight: '600' },

  // Complete Card
  completeCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#59A873',
  },
  completeIcon: { fontSize: 24, marginBottom: spacing.xs },
  completeText: { fontSize: 14, fontWeight: '600', color: '#59A873' },

  // Add Button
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

  // Notice
  notice: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.xl,
    ...shadow,
  },
  noticeIcon: { fontSize: 16, marginBottom: spacing.xs },
  noticeTitle: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  noticeText: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  // Demo Notice
  demoNotice: {
    backgroundColor: '#FEF9E7',
    borderRadius: 12,
    padding: spacing.sm,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  demoNoticeText: { fontSize: 11, color: '#9A7A00', textAlign: 'center' },
});
