/**
 * AccessibilityService — Phase 8: Accessibility & Simple Mode
 * 
 * Manages accessibility preferences and provides utilities
 * for accessible UI rendering.
 */

// AsyncStorage is available via expo - use dynamic import to handle web
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AsyncStorage = (globalThis as any).AsyncStorage || {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
};
import type { LanguageCode } from '../../types';

// ─── Types ─────────────────────────────────────────────────────────────────

export type TextSize = 'small' | 'medium' | 'large' | 'extra-large';
export type ContrastMode = 'normal' | 'high';

export interface AccessibilitySettings {
  textSize: TextSize;
  highContrast: boolean;
  reduceMotion: boolean;
  largeTouchTargets: boolean;
  screenReaderOptimized: boolean;
  showAccessibilityLabels: boolean;
}

export interface UserPreferences {
  // Language
  preferredLanguage: LanguageCode;
  autoDetectLanguage: boolean;
  speakResponses: boolean;
  
  // Voice
  speechRate: number; // 0.5 - 1.5
  autoPlayVoice: boolean;
  
  // Display
  simpleMode: boolean;
  accessibility: AccessibilitySettings;
  
  // Privacy
  saveConversationHistory: boolean;
  autoPlayNextHint: boolean;
}

// ─── Defaults ───────────────────────────────────────────────────────────────

const DEFAULT_PREFERENCES: UserPreferences = {
  preferredLanguage: 'gu',
  autoDetectLanguage: true,
  speakResponses: true,
  speechRate: 0.95,
  autoPlayVoice: true,
  simpleMode: false,
  accessibility: {
    textSize: 'medium',
    highContrast: false,
    reduceMotion: false,
    largeTouchTargets: false,
    screenReaderOptimized: false,
    showAccessibilityLabels: true,
  },
  saveConversationHistory: true,
  autoPlayNextHint: true,
};

// ─── Service ─────────────────────────────────────────────────────────────────

export class UserPreferencesService {
  private _preferences: UserPreferences = { ...DEFAULT_PREFERENCES };
  private _listeners: Array<(prefs: UserPreferences) => void> = [];
  private _initialized = false;

  /**
   * Initialize by loading from AsyncStorage
   */
  async initialize(): Promise<void> {
    if (this._initialized) return;
    
    try {
      const stored = await AsyncStorage.getItem('@vaani_preferences');
      if (stored) {
        const parsed = JSON.parse(stored);
        this._preferences = { ...DEFAULT_PREFERENCES, ...parsed };
      }
    } catch {
      // Use defaults
    }
    
    this._initialized = true;
  }

  /**
   * Get current preferences
   */
  getPreferences(): UserPreferences {
    return { ...this._preferences };
  }

  /**
   * Update specific preferences
   */
  async updatePreferences(updates: Partial<UserPreferences>): Promise<void> {
    this._preferences = { ...this._preferences, ...updates };
    await this._persist();
    this._notify();
  }

  /**
   * Get a specific preference
   */
  get<K extends keyof UserPreferences>(key: K): UserPreferences[K] {
    return this._preferences[key];
  }

  /**
   * Set a specific preference
   */
  async set<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ): Promise<void> {
    this._preferences[key] = value;
    await this._persist();
    this._notify();
  }

  /**
   * Reset to defaults
   */
  async resetToDefaults(): Promise<void> {
    this._preferences = { ...DEFAULT_PREFERENCES };
    await this._persist();
    this._notify();
  }

  /**
   * Toggle simple mode
   */
  async toggleSimpleMode(): Promise<void> {
    await this.set('simpleMode', !this._preferences.simpleMode);
  }

  /**
   * Toggle high contrast mode
   */
  async toggleHighContrast(): Promise<void> {
    await this.updatePreferences({
      accessibility: {
        ...this._preferences.accessibility,
        highContrast: !this._preferences.accessibility.highContrast,
      },
    });
  }

  /**
   * Set text size
   */
  async setTextSize(size: TextSize): Promise<void> {
    await this.updatePreferences({
      accessibility: {
        ...this._preferences.accessibility,
        textSize: size,
      },
    });
  }

  /**
   * Set preferred language
   */
  async setPreferredLanguage(lang: LanguageCode): Promise<void> {
    await this.set('preferredLanguage', lang);
  }

  /**
   * Subscribe to preference changes
   */
  subscribe(listener: (prefs: UserPreferences) => void): () => void {
    this._listeners.push(listener);
    listener(this._preferences);
    return () => {
      this._listeners = this._listeners.filter(l => l !== listener);
    };
  }

  /**
   * Get text size multiplier for styling
   */
  getTextSizeMultiplier(): number {
    switch (this._preferences.accessibility.textSize) {
      case 'small': return 0.85;
      case 'large': return 1.15;
      case 'extra-large': return 1.3;
      default: return 1;
    }
  }

  /**
   * Get high contrast colors if enabled
   */
  getHighContrastColors(colors: {
    primary: string;
    secondary: string;
    text: string;
    background: string;
  }): typeof colors {
    if (!this._preferences.accessibility.highContrast) {
      return colors;
    }
    
    return {
      primary: '#0000EE', // Standard link blue
      secondary: '#0000EE',
      text: '#000000',
      background: '#FFFFFF',
    };
  }

  /**
   * Clear all stored preferences
   */
  async clearStoredPreferences(): Promise<void> {
    try {
      await AsyncStorage.removeItem('@vaani_preferences');
      this._preferences = { ...DEFAULT_PREFERENCES };
      this._notify();
    } catch {
      // Ignore
    }
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private async _persist(): Promise<void> {
    try {
      await AsyncStorage.setItem('@vaani_preferences', JSON.stringify(this._preferences));
    } catch {
      // Ignore storage errors
    }
  }

  private _notify(): void {
    this._listeners.forEach(l => l(this._preferences));
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const userPreferences = new UserPreferencesService();

export default userPreferences;
