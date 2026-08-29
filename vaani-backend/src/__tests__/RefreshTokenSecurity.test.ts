/**
 * Refresh Token Security Tests - Phase 20
 *
 * Verifies that refresh tokens cannot be forged by crafting an arbitrary
 * payload without a valid signature. This was a verified vulnerability:
 * refreshTokens() previously decoded the payload before verifying the
 * signature, allowing an attacker to mint new access tokens.
 */

import { JWTAuthProvider } from '../middleware/auth';

const SECRET = 'test-secret-with-minimum-length-32-chars-for-phase20';

// Helper to craft a JWT with an arbitrary payload and a valid signature.
function sign(payload: Record<string, unknown>, secret: string): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const headerB64 = b64(header);
  const payloadB64 = b64(payload);
  const signature = require('crypto')
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
  return `${headerB64}.${payloadB64}.${signature}`;
}

// Helper to craft a JWT with a forged/incorrect signature.
function forge(payload: Record<string, unknown>): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const headerB64 = b64(header);
  const payloadB64 = b64(payload);
  return `${headerB64}.${payloadB64}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
}

describe('Refresh Token Security', () => {
  const now = Math.floor(Date.now() / 1000);

  it('should reject a forged refresh token without a valid signature', async () => {
    const provider = new JWTAuthProvider(SECRET);

    // Attacker crafts a valid-looking refresh payload but forges the signature.
    const forged = forge({
      userId: 'victim-user',
      sessionId: 'victim-session',
      iat: now,
      exp: now + 3600,
      type: 'refresh',
      refreshTokenId: 'rt_forged',
    });

    const result = await provider.refreshTokens(forged);
    expect(result).toBeNull();
  });

  it('should reject a refresh token signed with the wrong secret', async () => {
    const provider = new JWTAuthProvider(SECRET);

    // Attacker signs with a different (or guessed) secret.
    const wrongSecretToken = sign(
      {
        userId: 'victim-user',
        sessionId: 'victim-session',
        iat: now,
        exp: now + 3600,
        type: 'refresh',
        refreshTokenId: 'rt_wrong_secret',
      },
      'attacker-guessed-secret-that-is-not-the-real-one'
    );

    const result = await provider.refreshTokens(wrongSecretToken);
    expect(result).toBeNull();
  });

  it('should reject an access token used as a refresh token', async () => {
    const provider = new JWTAuthProvider(SECRET);

    const accessToken = await provider.generateAccessToken('user-123', 'session-456');
    const result = await provider.refreshTokens(accessToken);
    expect(result).toBeNull();
  });

  it('should accept a valid refresh token and return new tokens', async () => {
    const provider = new JWTAuthProvider(SECRET);

    const refreshToken = await provider.generateRefreshToken('user-123', 'session-456');
    const result = await provider.refreshTokens(refreshToken);

    expect(result).not.toBeNull();
    expect(result!.accessToken).toBeDefined();
    expect(result!.refreshToken).toBeDefined();
    expect(result!.refreshToken).not.toBe(refreshToken);
  });
});
