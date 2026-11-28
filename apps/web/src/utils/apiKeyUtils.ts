/**
 * Pure utility functions for API key management.
 * Extracted from useApiKeys hook for testability.
 *
 * These functions contain zero side effects and no React dependencies,
 * making them ideal targets for unit testing.
 */

/**
 * Generate a prefixed API token using crypto.getRandomValues.
 * Format: satset_sk_<64 hex chars> (e.g. satset_sk_a1b2c3d4e5f6...)
 *
 * Note: format deliberately kept as `satset_sk_` (not `stk_`) to match
 * existing tokens already stored in the database.
 */
export function generateToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  const hex = Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
  return `satset_sk_${hex}`;
}

/**
 * Get the last 4 characters of a token for safe display purposes.
 * This preview is stored alongside the hash to help users identify keys.
 */
export function getTokenPreview(token: string): string {
  return token.slice(-4);
}

/**
 * Hash a token using SHA-256 via Web Crypto API.
 * Returns a 64-character lowercase hex string.
 *
 * This is a one-way hash — the original token cannot be recovered.
 * Used for storing API keys securely in the database.
 */
export async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Check if an API key has expired based on its expires_at timestamp.
 * Keys without an expiry date (null) are considered never-expiring (legacy keys).
 */
export function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt) < new Date();
}

/**
 * Calculate remaining days until expiry.
 * Returns null if expiresAt is null (never-expiring key).
 * Returns negative number if already expired.
 */
export function getDaysRemaining(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const now = new Date();
  const expiry = new Date(expiresAt);
  const diffMs = expiry.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Create an ISO 8601 expiry date string N days from now.
 * Default: 90 days.
 */
export function createExpiryDate(daysFromNow: number = 90): string {
  // Exact days of milliseconds: local setDate across a DST change adds an hour, and the
  // server rejects anything beyond 90 days.
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}
