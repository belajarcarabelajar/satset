import { describe, it, expect, vi } from 'vitest';
import { onRequest } from '../../../../../functions/api/auth/[[path]]';

type ContextType = Parameters<typeof onRequest>[0];

describe('OAuth state parameter & CSRF protection', () => {
  const mockEnv = {
    DB: {
      prepare: vi.fn(),
    } as unknown as D1Database,
    JWT_SECRET: 'test-jwt-secret',
    GOOGLE_CLIENT_ID: 'test-google-client-id',
    GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  };

  it('should include state parameter in Google redirect and set oauth_state cookie', async () => {
    const request = new Request('https://satset.example.com/api/auth/oauth/google', {
      method: 'GET',
    });

    const context = {
      request,
      env: mockEnv,
      params: {},
      waitUntil: vi.fn(),
      next: vi.fn(),
      data: {},
    } as unknown as ContextType;

    const response = await onRequest(context);
    expect(response.status).toBe(302);

    const location = response.headers.get('Location');
    expect(location).toBeDefined();
    expect(location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    expect(location).toContain('client_id=test-google-client-id');
    expect(location).toContain('state=');

    const setCookie = response.headers.get('Set-Cookie');
    expect(setCookie).toBeDefined();
    expect(setCookie).toContain('oauth_state=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    // Verify the state parameter in the URL matches the value stored in the cookie
    const urlObj = new URL(location!);
    const stateInUrl = urlObj.searchParams.get('state');
    expect(stateInUrl).toBeTruthy();
    expect(setCookie).toContain(`oauth_state=${stateInUrl}`);
  });

  it('should reject callback if state parameter is missing', async () => {
    const request = new Request('https://satset.example.com/api/auth/oauth/callback?code=test-code', {
      method: 'GET',
    });

    const context = {
      request,
      env: mockEnv,
      params: {},
      waitUntil: vi.fn(),
      next: vi.fn(),
      data: {},
    } as unknown as ContextType;

    const response = await onRequest(context);
    expect(response.status).toBe(403);
    const bodyText = await response.text();
    expect(bodyText).toBe('Invalid or missing OAuth state parameter');
  });

  it('should reject callback if state parameter does not match cookie', async () => {
    const request = new Request('https://satset.example.com/api/auth/oauth/callback?code=test-code&state=attack-state', {
      method: 'GET',
      headers: {
        Cookie: 'oauth_state=legitimate-state',
      },
    });

    const context = {
      request,
      env: mockEnv,
      params: {},
      waitUntil: vi.fn(),
      next: vi.fn(),
      data: {},
    } as unknown as ContextType;

    const response = await onRequest(context);
    expect(response.status).toBe(403);
    const bodyText = await response.text();
    expect(bodyText).toBe('Invalid or missing OAuth state parameter');
  });
});
