import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';
import {
  generateSalt,
  base64ToSalt,
  isKeyValid,
} from '@/lib/encryption';
import { deriveLegacyKeys, SALT_CACHE_PREFIX, useE2ee } from '@/hooks/useE2ee';

export { SALT_CACHE_PREFIX };

type Keyring = Record<string, CryptoKey>;

/**
 * Hook for managing encryption key lifecycle
 *
 * SECURITY (issue #53 & Audit R-01):
 * - Keys are non-extractable (raw key bytes cannot be exported)
 * - Keys are stored ONLY in React state (in-memory)
 * - No sessionStorage key caching (prevents XSS-based key theft)
 * - Salt is cached in sessionStorage (not secret)
 * - On page reload: keys are re-derived via PBKDF2.
 * 
 * UPGRADE NOTE:
 * Derives BOTH V1 (legacy 100k) and V2 (new 600k) keys to support
 * transparent migration. New notes use V2, old notes can still be read.
 */
export const useEncryption = (session: Session | null) => {
  // Fase B: the DEK from useE2ee is the active key; the userId:email keys below only open
  // legacy notes until the on-device migration has rewritten them.
  const { dek, keyId } = useE2ee();
  const [encryptionKey, setEncryptionKey] = useState<CryptoKey | null>(null); // Current V2 key for writing
  const [keyring, setKeyring] = useState<Keyring>({}); // Map of all keys for reading
  const [encryptionSalt, setEncryptionSalt] = useState<Uint8Array | null>(null);
  const [isKeyReady, setIsKeyReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDerivingKey = useRef(false);
  const lastDerivedUserId = useRef<string | null>(null);

  /**
   * Read the user's legacy salt (with local caching). Never creates one, because Fase B writes
   * only v3. e2ee_complete_migration keeps the salt, so a second device can still open its
   * unsynced legacy items after the server notes are migrated.
   * Caching it in sessionStorage avoids a DB round-trip on page reload.
   */
  const getSalt = useCallback(async (userId: string): Promise<Uint8Array> => {
    // Check local cache first
    const cachedSalt = sessionStorage.getItem(`${SALT_CACHE_PREFIX}${userId}`);
    if (cachedSalt) {
      return base64ToSalt(cachedSalt);
    }

    // Fetch from DB
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('encryption_salt')
      .eq('id', userId)
      .single();

    if (fetchError) {
      throw new Error('Failed to fetch encryption salt');
    }

    // If salt exists, cache and return it
    if (profile?.encryption_salt) {
      sessionStorage.setItem(`${SALT_CACHE_PREFIX}${userId}`, profile.encryption_salt);
      return base64ToSalt(profile.encryption_salt);
    }

    // No salt means no legacy note exists; a salt that never leaves memory opens nothing.
    return generateSalt();
  }, []);

  /**
   * Derive encryption keys from user session
   *
   * Always performs PBKDF2 derivation (no key caching).
   * Salt is cached in sessionStorage to skip DB fetch on reload.
   */
  const deriveKey = useCallback(async (session: Session) => {
    // Prevent concurrent derivations
    if (isDerivingKey.current) return;
    isDerivingKey.current = true;

    try {
      setError(null);

      const userId = session.user.id;
      const userEmail = session.user.email || '';

      // Get salt (from cache or DB)
      const salt = await getSalt(userId);

      // Derive keys via PBKDF2 (non-extractable): `userId:email` plus the historical
      // `userId:` (OAuth race, empty email) and bare `userId` variants. decryptText tries
      // the version-matched key first, then every other key in the keyring.
      const { keyV1, keyV2, keyring: newKeyring } = await deriveLegacyKeys(userId, userEmail, salt);

      if (!isKeyValid(keyV1) || !isKeyValid(keyV2)) {
        throw new Error('Failed to derive valid encryption keys');
      }

      setEncryptionSalt(salt);

      // Set V2 as the primary key for new encryptions
      setEncryptionKey(keyV2);

      // Primary + fallback keys for decryption.
      setKeyring(newKeyring);

      setIsKeyReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Key derivation failed');
      setEncryptionKey(null);
      setKeyring({});
      setEncryptionSalt(null);
      setIsKeyReady(false);
    } finally {
      isDerivingKey.current = false;
    }
  }, [getSalt]);

  /**
   * Clear encryption key and cache (on logout)
   */
  const clearKey = useCallback((userId?: string) => {
    setEncryptionKey(null);
    setKeyring({});
    setEncryptionSalt(null);
    setIsKeyReady(false);
    setError(null);
    lastDerivedUserId.current = null;
    // Clear salt cache (key is only in memory — nothing to clear)
    if (userId) {
      sessionStorage.removeItem(`${SALT_CACHE_PREFIX}${userId}`);
    }
    // Clean up legacy key cache from before this security fix
    if (userId) {
      sessionStorage.removeItem(`enc_key_cache_${userId}`);
    }
  }, []);

  /**
   * Initialize key when session becomes available.
   * Clear key only when session is explicitly null (logout).
   *
   * Skip re-derivation on TOKEN_REFRESHED events: the session object
   * reference changes but the user credentials (userId + email + salt)
   * remain identical, so the derived keys would be the same. Skipping
   * avoids redundant PBKDF2 work and prevents cascading re-renders
   * from new CryptoKey object references flowing into downstream hooks.
   */
  useEffect(() => {
    if (session) {
      // Skip if keys already derived for this specific user — prevents
      // redundant PBKDF2 on TOKEN_REFRESHED events where the session
      // object changes but user credentials are identical.
      if (lastDerivedUserId.current === session.user.id) return;
      lastDerivedUserId.current = session.user.id;
      deriveKey(session);
    } else {
      lastDerivedUserId.current = null;
      clearKey();
    }
  }, [session, deriveKey, clearKey]);

  return {
    encryptionKey, // V2 key (Write)
    keyring,       // V1 + V2 keys (Read)
    encryptionSalt,
    isKeyReady,
    error,
    clearKey,
    dek,  // Fase B DEK from useE2ee, null outside E2eeGate or before unlock
    keyId, // user_keys.key_id for v3 blobs, null whenever dek is null
  };
};
