/**
 * UserContextService — manages the user's profile and personal context.
 *
 * PRIVACY BOUNDARY:
 *   This service holds the user's contextual information.
 *   Raw data NEVER leaves the device directly.
 *   Only the ContextBuilder (see contextBuilder.ts) decides what minimal
 *   slice is appropriate to send with each AI request.
 *
 * PHASE 17 NOTE:
 *   Data is stored in memory with backend sync capability.
 *   When authenticated, syncs with backend API.
 *   Falls back to local state when offline or unauthenticated.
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
  RequestContext,
} from '../../types';
import { authApi } from '../api/authApi';
import { userContextApi } from '../api/userContextApi';

// ─── Types ─────────────────────────────────────────────────────────────────

export type UserContextSource = 'backend' | 'local' | 'mock';

export interface UserContextState {
  profile: UserProfile;
  source: UserContextSource;
  lastSynced: Date | null;
  isLoading: boolean;
  isSyncing: boolean;
  error: string | null;
}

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
type StateListener = (state: UserContextState) => void;

class UserContextService {
  private _profile: UserProfile = { ...DEV_PROFILE };
  private _listeners: ContextListener[] = [];
  private _stateListeners: StateListener[] = [];
  private _source: UserContextSource = 'mock';
  private _lastSynced: Date | null = null;
  private _isLoading = false;
  private _isSyncing = false;
  private _error: string | null = null;
  private _initialized = false;

  /**
   * Initialize service - check auth and sync if needed
   */
  async initialize(): Promise<void> {
    if (this._initialized) return;
    this._initialized = true;

    if (authApi.isAuthenticated()) {
      await this.syncFromBackend();
    }
    this._notify();
  }

  /**
   * Sync user context from backend
   */
  async syncFromBackend(): Promise<boolean> {
    if (this._isSyncing) return false;
    
    this._isSyncing = true;
    this._error = null;
    this._notify();

    try {
      const response = await userContextApi.getContext();
      
      if (response.success && response.data) {
        const data = response.data;
        
        if (data.profile) {
          // Merge with existing profile to ensure all required fields
          this._profile = {
            ...DEV_PROFILE,
            ...data.profile,
            userId: data.profile.userId || DEV_PROFILE.userId,
          };
        }
        this._source = data.isDemo ? 'mock' : 'backend';
        this._lastSynced = new Date();
        this._isSyncing = false;
        this._notify();
        return true;
      }
      
      this._isSyncing = false;
      this._notify();
      return false;
    } catch (error) {
      this._error = error instanceof Error ? error.message : 'Sync failed';
      this._isSyncing = false;
      this._notify();
      return false;
    }
  }

  /**
   * Sync local changes to backend
   */
  async syncToBackend(): Promise<boolean> {
    if (!authApi.isAuthenticated() || this._isSyncing) return false;
    
    this._isSyncing = true;
    this._notify();

    try {
      const response = await userContextApi.updateContext(this._profile);
      
      if (response.success) {
        this._lastSynced = new Date();
        this._isSyncing = false;
        this._notify();
        return true;
      }
      
      this._isSyncing = false;
      this._notify();
      return false;
    } catch (error) {
      this._error = error instanceof Error ? error.message : 'Sync failed';
      this._isSyncing = false;
      this._notify();
      return false;
    }
  }

  /** Get the current user profile (snapshot) */
  getUserContext(): Readonly<UserProfile> {
    return this._profile;
  }

  /**
   * Get profile with demo fallback
   */
  getProfileWithFallback(): UserProfile {
    return this._profile;
  }

  /**
   * Get minimal context for AI requests
   */
  getRequestContext(): RequestContext | undefined {
    return {
      location: this._profile.location?.state,
      preferredLanguage: this._profile.preference?.preferredLanguage,
      educationLevel: this._profile.education?.level,
      educationClass: this._profile.education?.classGrade,
      isStudent: this._profile.family.some(m => m.relation === 'self' && m.occupation === 'student'),
      occupation: this._profile.family.find(m => m.relation === 'self')?.occupation as any,
      hasDocuments: this._profile.documents.filter(d => d.status === 'present').map(d => d.type),
    };
  }

  /**
   * Check if demo mode
   */
  isDemo(): boolean {
    return this._source === 'mock' || this._profile.userId.startsWith('dev-') || this._profile.userId === 'demo-user';
  }

  /**
   * Get current source
   */
  getSource(): UserContextSource {
    return this._source;
  }

  /**
   * Get last sync time
   */
  getLastSynced(): Date | null {
    return this._lastSynced;
  }

  /**
   * Get current state
   */
  getState(): UserContextState {
    return {
      profile: this._profile,
      source: this._source,
      lastSynced: this._lastSynced,
      isLoading: this._isLoading,
      isSyncing: this._isSyncing,
      error: this._error,
    };
  }

  /** Update fields on the user profile (partial update) */
  updateUserContext(partial: Partial<UserProfile>): void {
    this._profile = {
      ...this._profile,
      ...partial,
      updatedAt: new Date().toISOString(),
    };
    this._notify();
    
    // Try to sync in background
    if (authApi.isAuthenticated()) {
      void this.syncToBackend();
    }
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
    this._source = 'mock';
    this._lastSynced = null;
    this._error = null;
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

  /** Subscribe to full state changes. Returns unsubscribe function. */
  subscribeToState(listener: StateListener): () => void {
    this._stateListeners.push(listener);
    listener(this.getState());
    return () => {
      this._stateListeners = this._stateListeners.filter((l) => l !== listener);
    };
  }

  private _notify(): void {
    const state = this.getState();
    this._listeners.forEach((l) => l(this._profile));
    this._stateListeners.forEach((l) => l(state));
  }
}

/** Singleton — one context service per app session */
export const userContextService = new UserContextService();
