/**
 * Client-side environment configuration.
 *
 * SECURITY RULE: This file may only contain non-secret values.
 * NEVER put API keys, database passwords, or provider secrets here.
 * Those belong exclusively in vaani-backend/.env (server-side only).
 *
 * Variables are injected by Expo at build time via EXPO_PUBLIC_ prefix.
 * See .env.example at the project root for documentation.
 */

/** Base URL of the Vaani backend API. No trailing slash. */
export const API_BASE_URL: string =
  (process.env.EXPO_PUBLIC_API_BASE_URL as string | undefined) ??
  'http://localhost:3001';

/**
 * When true, the AI layer uses controlled mock responses.
 * STT and TTS still run where available.
 * No external AI provider secret is required.
 */
export const MOCK_AI: boolean =
  (process.env.EXPO_PUBLIC_MOCK_AI as string | undefined) === 'true';

/** Timeout in milliseconds for backend API calls */
export const API_TIMEOUT_MS = 10_000;

/** App version string for debugging */
export const APP_VERSION = '1.0.0-phase1';
