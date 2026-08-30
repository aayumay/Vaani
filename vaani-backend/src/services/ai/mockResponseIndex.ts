/**
 * Multilingual response strings for the mock AI provider.
 * Loaded from mockResponses.json so we can keep all non-ASCII text in
 * one place and avoid encoding-mismatch edits.
 *
 * Phase 22: renamed from mockResponses.ts to mockResponseIndex.ts so
 * that ts-node (used by `npm run dev`) loads the TS file instead of
 * being shadowed by mockResponses.json during Node CJS resolution.
 */

import type { LanguageCode } from '../../types';
import mockData from './mockResponses.json';

type LangMap = Partial<Record<LanguageCode, string>>;

interface MockResponses {
  greetings: LangMap;
  documents: LangMap;
  nameIntros: LangMap;
  nameRecall: LangMap;
  nameNotKnown: LangMap;
  applicationProcess: LangMap;
  languageSwitch: LangMap;
  noData: LangMap;
  outOfScope: LangMap;
  eligible: LangMap;
  likelyEligible: LangMap;
  incomplete: LangMap;
  notEligible: LangMap;
  unknownStatus: LangMap;
  profileFollowup: LangMap;
  groundedAsk: LangMap;
  groundedAskGujarati: string;
  groundedAskDevanagari: string;
  missingDefault: string;
  missingDefaultHindi: string;
  missingDefaultGujarati: string;
}

const data = mockData as MockResponses;

export const MOCK_GREETINGS = data.greetings;
export const MOCK_DOCUMENT_RESPONSES = data.documents;
export const MOCK_NAME_INTROS = data.nameIntros;
export const MOCK_NAME_RECALL = data.nameRecall;
export const MOCK_NAME_NOT_KNOWN = data.nameNotKnown;
export const MOCK_APPLICATION_PROCESS = data.applicationProcess;
export const MOCK_LANGUAGE_SWITCH = data.languageSwitch;
export const MOCK_NO_DATA = data.noData;
export const MOCK_OUT_OF_SCOPE = data.outOfScope;
export const MOCK_ELIGIBLE = data.eligible;
export const MOCK_LIKELY_ELIGIBLE = data.likelyEligible;
export const MOCK_INCOMPLETE = data.incomplete;
export const MOCK_NOT_ELIGIBLE = data.notEligible;
export const MOCK_UNKNOWN_STATUS = data.unknownStatus;
export const MOCK_PROFILE_FOLLOWUP = data.profileFollowup;
export const MOCK_GROUNDED_ASK = data.groundedAsk;
export const MOCK_GROUNDED_ASK_GUJARATI = data.groundedAskGujarati;
export const MOCK_GROUNDED_ASK_DEVANAGARI = data.groundedAskDevanagari;
export const MOCK_MISSING_DEFAULT = data.missingDefault;
export const MOCK_MISSING_DEFAULT_HI = data.missingDefaultHindi;
export const MOCK_MISSING_DEFAULT_GU = data.missingDefaultGujarati;
