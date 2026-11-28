/**
 * Generate a cryptographically secure URL-safe token.
 *
 * Uses crypto.getRandomValues (CSPRNG) instead of Math.random
 * to ensure tokens cannot be predicted or brute-forced.
 *
 * Default length of 24 characters from a 36-char alphabet
 * yields ~124 bits of entropy (24 × log₂(36) ≈ 124).
 */
export function generateSecureToken(length: number = 24): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const randomValues = new Uint8Array(length);
    crypto.getRandomValues(randomValues);
    return Array.from(randomValues, (byte) => chars[byte % chars.length]).join('');
}
