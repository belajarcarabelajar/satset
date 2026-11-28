/**
 * Grouped encryption config to reduce prop drilling through note hooks.
 */
export interface EncryptionConfig {
  isKeyReady: boolean;
  encryptionKey: CryptoKey | null;
  encryptionSalt: Uint8Array | null;
  keyring: Record<string, CryptoKey>;
  /**
   * v3 data key and its id. A set `keyId` means the user has a v3 key, so writes must be v3;
   * with `dek` still null (locked) nothing is written. Both null keeps the legacy v2 path.
   * Optional until every place that builds this config passes them.
   */
  dek?: CryptoKey | null;
  keyId?: string | null;
}
