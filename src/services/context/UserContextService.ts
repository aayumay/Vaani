/**
 * UserContextService — manages the user's profile and personal context.
 *
 * PRIVACY BOUNDARY:
 *   This service holds the user's contextual information.
 *   Raw data NEVER leaves the device directly.
 *   Only the ContextBuilder (see contextBuilder.ts) decides what minimal
 *   slice is appropriate to send with each AI request.
 *
 * PHASE 2 NOTE:
 *   Data is stored in memory with a simple subscriber pattern.
 *   Phase 3 can add AsyncStorage or backend sync without changing consumers.
 *
 * MOCK DATA NOTICE:
 *   The default profile is FICTIONAL DEVELOPMENT DATA for Aayush.
 *   It does NOT represent any real person or verified records.
 */

import type {
  DocumentReference,
  EducationProfile,
  FamilyMember,
  LanguageCode,
  LocationContext,
  UserPreference,
  UserProfile,
} from '../../types';

// ─── Dev/Mock profile ─────────────────────────────────────────────────────────
// MOCK DEVELOPMENT DATA — not real. Clearly labelled.

const DEV_PROFILE: UserProfile = {
  userId: 'dev-aayush-001',
  name: 'Aayush',
  education: {
    level: 'secondary',
    classGrade: 10,
    institution: 'Dev School (Mock)',
    board: 'GSEB',
  },
  location: {
    state: 'Gujarat',
    district: 'Ahmedabad',
    areaType: 'urban',
  },
  family: [
    {
      relation: 'self',
      occupation: 'student',
    },
    {
      relation: 'parent',
      occupation: 'daily_wage_worker',
      annualIncomeINR: 120000, // Mock value
    },
  ],
  documents: [
    { id: 'd1', type: 'aadhaar', label: 'Aadhaar Card', status: 'present' },
    { id: 'd2', type: 'income_certificate', label: 'Income Certificate', status: 'present', expiryDate: '2027-03-24' },
    { id: 'd3', type: 'education_certificate', label: 'School Certificate', status: 'present' },
    { id: 'd4', type: 'caste_certificate', label: 'Caste Certificate', status: 'missing' },
    { id: 'd5', type: 'domicile', label: 'Domicile Certificate', status: 'missing' },
  ],
  preference: {
    preferredLanguage: 'gu',
    secondaryLanguages: ['hi', 'en'],
    speechRate: 'normal',
    memoryEnabled: true,
  },
  updatedAt: new Date().toISOString(),
};

// ─── Service ──────────────────────────────────────────────────────────────────

type ContextListener = (profile: UserProfile) => void;

class UserContextService {
  private _profile: UserProfile = { ...DEV_PROFILE };
  private _listeners: ContextListener[] = [];

  /** Get the current user profile (snapshot) */
  getUserContext(): Readonly<UserProfile> {
    return this._profile;
  }

  /** Update fields on the user profile (partial update) */
  updateUserContext(partial: Partial<UserProfile>): void {
    this._profile = {
      ...this._profile,
      ...partial,
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Update just the language preference */
  setPreferredLanguage(lang: LanguageCode): void {
    this._profile = {
      ...this._profile,
      preference: {
        ...this._profile.preference,
        preferredLanguage: lang,
      },
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Toggle AI memory/personalization */
  setMemoryEnabled(enabled: boolean): void {
    this._profile = {
      ...this._profile,
      preference: {
        ...this._profile.preference,
        memoryEnabled: enabled,
      },
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Update education profile */
  setEducation(edu: Partial<EducationProfile>): void {
    this._profile = {
      ...this._profile,
      education: { ...this._profile.education, ...edu },
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Update location context */
  setLocation(loc: Partial<LocationContext>): void {
    this._profile = {
      ...this._profile,
      location: { ...this._profile.location, ...loc },
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Update a document reference */
  updateDocument(id: string, updates: Partial<DocumentReference>): void {
    this._profile = {
      ...this._profile,
      documents: this._profile.documents.map((d) =>
        d.id === id ? { ...d, ...updates } : d
      ),
      updatedAt: new Date().toISOString(),
    };
    this._notify();
  }

  /** Get family members */
  getFamily(): FamilyMember[] {
    return this._profile.family;
  }

  /** Get document references */
  getDocuments(): DocumentReference[] {
    return this._profile.documents;
  }

  /** Get user preferences */
  getPreference(): UserPreference {
    return this._profile.preference;
  }

  /** Clear context — resets to dev defaults (dev only) */
  clearUserContext(): void {
    this._profile = { ...DEV_PROFILE, updatedAt: new Date().toISOString() };
    this._notify();
  }

  /** Subscribe to context changes. Returns unsubscribe function. */
  subscribe(listener: ContextListener): () => void {
    this._listeners.push(listener);
    listener(this._profile); // Emit current state immediately
    return () => {
      this._listeners = this._listeners.filter((l) => l !== listener);
    };
  }

  private _notify(): void {
    this._listeners.forEach((l) => l(this._profile));
  }
}

/** Singleton — one context service per app session */
export const userContextService = new UserContextService();
