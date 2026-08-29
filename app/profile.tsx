import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { colors, lavender, spacing } from '../src/theme';
import { SectionHeader, StatusBadge, styles as ui } from '../src/components/ui';
import { userContextService } from '../src/services/context/UserContextService';
import { clearConversation } from '../src/features/conversation/conversationStore';
import type { UserProfile } from '../src/types';

const LANGUAGE_LABELS: Record<string, string> = {
  gu: 'Gujarati',
  hi: 'Hindi',
  en: 'English',
  mixed: 'Mixed',
};

const LANGUAGE_OPTIONS = ['gu', 'hi', 'en'] as const;

export default function Profile() {
  const [profile, setProfile] = useState<UserProfile>(() =>
    userContextService.getUserContext() as UserProfile
  );

  // Subscribe to context changes
  useEffect(() => {
    const unsub = userContextService.subscribe((p) => setProfile(p));
    return unsub;
  }, []);

  const handleLanguageToggle = useCallback((lang: typeof LANGUAGE_OPTIONS[number]) => {
    userContextService.setPreferredLanguage(lang);
  }, []);

  const handleMemoryToggle = useCallback((val: boolean) => {
    userContextService.setMemoryEnabled(val);
  }, []);

  const handleClearHistory = useCallback(() => {
    void clearConversation();
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>MY VAANI</Text>

        {/* Profile header */}
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile.name.charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.muted}>
              {profile.location.state} · {LANGUAGE_LABELS[profile.preference.preferredLanguage] ?? profile.preference.preferredLanguage}
            </Text>
          </View>
        </View>

        {/* Personal context */}
        <SectionHeader title="Personal context" />
        <View style={[ui.card, styles.card]}>
          <Row label="Location" value={`${profile.location.district ? profile.location.district + ', ' : ''}${profile.location.state}`} />
          <Row label="Education" value={formatEducation(profile)} />
          <Row label="Student status" value={profile.family.some(m => m.relation === 'self' && m.occupation === 'student') ? 'Yes' : 'No'} />
          <View style={styles.noteRow}>
            <Text style={styles.noteText}>⚠ Development data — not your real profile</Text>
          </View>
        </View>

        {/* Language preference */}
        <SectionHeader title="Language preference" />
        <View style={[ui.card, styles.card]}>
          {LANGUAGE_OPTIONS.map((lang) => (
            <Pressable
              key={lang}
              style={styles.langRow}
              onPress={() => handleLanguageToggle(lang)}
              accessibilityRole="radio"
              accessibilityState={{ selected: profile.preference.preferredLanguage === lang }}
            >
              <View style={[
                styles.langDot,
                profile.preference.preferredLanguage === lang && styles.langDotActive,
              ]} />
              <Text style={[
                styles.langLabel,
                profile.preference.preferredLanguage === lang && styles.langLabelActive,
              ]}>
                {LANGUAGE_LABELS[lang]}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Documents */}
        <SectionHeader title="Documents" action="Manage" />
        <View style={[ui.card, styles.card]}>
          {profile.documents.map((doc) => (
            <View style={styles.doc} key={doc.id}>
              <View>
                <Text style={styles.docTitle}>{doc.label}</Text>
                <Text style={styles.muted}>
                  {doc.expiryDate ? `Expires ${doc.expiryDate}` : doc.type}
                </Text>
              </View>
              <StatusBadge
                label={doc.status === 'present' ? 'Verified' : doc.status === 'expired' ? 'Needs review' : 'Missing'}
                tone={doc.status === 'present' ? 'success' : 'warning'}
              />
            </View>
          ))}
          <View style={styles.noteRow}>
            <Text style={styles.noteText}>⚠ Demo document status — not your real records</Text>
          </View>
        </View>

        {/* AI Memory */}
        <SectionHeader title="AI Memory" />
        <View style={[ui.card, styles.card]}>
          <View style={styles.memoryRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Memory enabled</Text>
              <Text style={styles.muted}>
                {profile.preference.memoryEnabled
                  ? 'Vaani uses your context to personalize responses.'
                  : 'Vaani responds without your personal context.'}
              </Text>
            </View>
            <Switch
              value={profile.preference.memoryEnabled}
              onValueChange={handleMemoryToggle}
              trackColor={{ false: colors.line, true: colors.sage }}
              thumbColor={colors.forest}
            />
          </View>

          <Pressable
            style={styles.actionRow}
            onPress={handleClearHistory}
            accessibilityRole="button"
          >
            <Text style={styles.danger}>Clear conversation history</Text>
          </Pressable>
        </View>

        {/* Privacy note */}
        <Text style={styles.footer}>
          You are always in control of your context and privacy.{'\n'}
          Only minimal, relevant context is shared with Vaani's AI.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatEducation(profile: UserProfile): string {
  const edu = profile.education;
  const level = edu.level.replace(/_/g, ' ');
  const grade = edu.classGrade ? `, Class ${edu.classGrade}` : '';
  return `${level.charAt(0).toUpperCase() + level.slice(1)}${grade}`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: spacing.xl },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: lavender.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 22, fontWeight: '800' },
  name: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  card: { marginBottom: spacing.xl },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  value: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  noteRow: { paddingVertical: 10 },
  noteText: { color: colors.gold, fontSize: 11, fontStyle: 'italic' },
  langRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  langDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.line },
  langDotActive: { borderColor: lavender.accent, backgroundColor: lavender.accent },
  langLabel: { color: colors.muted, fontSize: 15 },
  langLabelActive: { color: lavender.accent, fontWeight: '700' },
  doc: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  docTitle: { color: colors.ink, fontSize: 15, fontWeight: '700', marginBottom: 3 },
  memoryRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: 12 },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  actionRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16, marginTop: 4 },
  danger: { color: colors.error, fontSize: 14, fontWeight: '700' },
  footer: { textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 0, lineHeight: 18 },
});