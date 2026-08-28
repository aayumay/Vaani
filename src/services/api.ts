/**
 * src/services/api.ts — core API service module.
 *
 * VaaniApi interface and mockApi adapter are preserved from Phase 0.
 * Integration boundaries are now wired to real service modules.
 */

import { Application, DocumentItem, Scheme } from '../types';
import { applications, documents, schemes } from '../data/mock';

// ─── VaaniApi (existing — unchanged) ─────────────────────────────────────────

export interface VaaniApi {
  getSchemes(): Promise<Scheme[]>;
  getApplications(): Promise<Application[]>;
  getDocuments(): Promise<DocumentItem[]>;
}

export const mockApi: VaaniApi = {
  getSchemes: async () => schemes,
  getApplications: async () => applications,
  getDocuments: async () => documents,
};

// ─── Integration boundary references (Phase 1 wired) ─────────────────────────

export const integrations = {
  /** Phase 1: WebSpeechSTT / MockSTT — see src/services/voice/speechToText/ */
  speechToText: 'src/services/voice/speechToText/SpeechToTextService.ts',

  /** Phase 1: expo-speech wrapper — see src/services/voice/textToSpeech/ */
  textToSpeech: 'src/services/voice/textToSpeech/TextToSpeechService.ts',

  /** Phase 1: Gemini via vaani-backend — see src/services/api/conversationApi.ts */
  llm: 'src/services/api/conversationApi.ts → vaani-backend/src/services/ai/',

  /** Phase 2: RAG + government data — TODO */
  rag: 'TODO',

  /** Phase 2: Personal memory engine — TODO */
  memory: 'TODO',

  /** Phase 2: Eligibility engine — TODO */
  eligibility: 'TODO',

  /** Phase 2: Document AI — TODO */
  documentAi: 'TODO',

  /** Phase 2: Application workflow agent — TODO */
  applicationAgent: 'TODO',

  /** Phase 2: Proactive notifications — TODO */
  notifications: 'TODO',
};