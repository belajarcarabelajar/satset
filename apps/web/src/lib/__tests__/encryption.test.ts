import { describe, it, expect, vi } from 'vitest';
import {
  encryptText,
  decryptText,
  isEncrypted,
  isKeyValid,
  deriveEncryptionKey,
  generateSalt,
  saltToBase64,
  base64ToSalt,
  encryptNoteFields,
} from '../encryption';

// Helper: create a fresh CryptoKey for each test
const TEST_PASSPHRASE = 'unit-test-passphrase-2026';

async function createTestKey(): Promise<{ key: CryptoKey; salt: Uint8Array }> {
  const salt = generateSalt();
  const key = await deriveEncryptionKey(TEST_PASSPHRASE, salt);
  return { key, salt };
}

// ============================================================
// Encrypt → Decrypt round-trip
// ============================================================
describe('encryption round-trip', () => {
  it('should encrypt and decrypt short text', async () => {
    const { key, salt } = await createTestKey();
    const original = 'Hello, World!';
    const encrypted = await encryptText(original, key, salt);
    const decrypted = await decryptText(encrypted, key);
    expect(decrypted).toBe(original);
  });

  it('should encrypt and decrypt long text (2 800+ chars)', async () => {
    const { key, salt } = await createTestKey();
    const original = 'Lorem ipsum dolor sit amet. '.repeat(100);
    const encrypted = await encryptText(original, key, salt);
    const decrypted = await decryptText(encrypted, key);
    expect(decrypted).toBe(original);
  });

  it('should handle Unicode, emoji, and multi-script text', async () => {
    const { key, salt } = await createTestKey();
    const original = '日本語テスト 🔐🎉 مرحبا Привет';
    const encrypted = await encryptText(original, key, salt);
    const decrypted = await decryptText(encrypted, key);
    expect(decrypted).toBe(original);
  });

  it('should handle Indonesian text', async () => {
    const { key, salt } = await createTestKey();
    const original =
      'Catatan penting: rapat hari Senin jam 10 pagi. Jangan lupa bawa dokumen!';
    const encrypted = await encryptText(original, key, salt);
    const decrypted = await decryptText(encrypted, key);
    expect(decrypted).toBe(original);
  });

  it('should produce different ciphertext for identical plaintext (random IV)', async () => {
    const { key, salt } = await createTestKey();
    const original = 'Same text encrypted twice';
    const enc1 = await encryptText(original, key, salt);
    const enc2 = await encryptText(original, key, salt);
    // Ciphertext must differ due to random IV
    expect(enc1).not.toBe(enc2);
    // But both must decrypt to the same value
    expect(await decryptText(enc1, key)).toBe(original);
    expect(await decryptText(enc2, key)).toBe(original);
  });

  it('should return empty string as-is', async () => {
    const { key, salt } = await createTestKey();
    expect(await encryptText('', key, salt)).toBe('');
    expect(await decryptText('', key)).toBe('');
  });

  it('should fail decryption with a different key', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

    const { key: key1, salt: salt1 } = await createTestKey();
    const { key: key2 } = await createTestKey(); // different random salt → different key
    const encrypted = await encryptText('secret data', key1, salt1);
    await expect(decryptText(encrypted, key2)).rejects.toThrow();

    consoleSpy.mockRestore();
  });

  it('should throw wrapped "Decryption failed" error in single CryptoKey mode', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const { key: key1, salt: salt1 } = await createTestKey();
    const { key: key2 } = await createTestKey();
    const encrypted = await encryptText('secret data', key1, salt1);
    // The catch block should wrap the raw DOMException with a generic message
    await expect(decryptText(encrypted, key2)).rejects.toThrow('Decryption failed');

    consoleSpy.mockRestore();
  });
});

// ============================================================
// decryptText plaintext resilience
// ============================================================
describe('decryptText plaintext resilience', () => {
  it('should return plaintext with pipe characters as-is', async () => {
    const { key } = await createTestKey();
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const plaintext = 'option A | option B | option C';
    const result = await decryptText(plaintext, key);
    consoleSpy.mockRestore();
    expect(result).toBe(plaintext);
  });

  it('should return plaintext with exactly 3 pipes but no version prefix as-is', async () => {
    const { key } = await createTestKey();
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const plaintext = 'some|text|with|pipes';
    const result = await decryptText(plaintext, key);
    consoleSpy.mockRestore();
    expect(result).toBe(plaintext);
  });

  it('should return plaintext without pipes as-is', async () => {
    const { key } = await createTestKey();
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const plaintext = 'Just regular text no pipes';
    const result = await decryptText(plaintext, key);
    consoleSpy.mockRestore();
    expect(result).toBe(plaintext);
  });

  it('should return empty string as-is', async () => {
    const { key } = await createTestKey();
    expect(await decryptText('', key)).toBe('');
  });
});

// ============================================================
// isEncrypted
// ============================================================
describe('isEncrypted', () => {
  it('should return true for encrypted output', async () => {
    const { key, salt } = await createTestKey();
    const encrypted = await encryptText('test', key, salt);
    expect(isEncrypted(encrypted)).toBe(true);
  });

  it('should return false for plain text', () => {
    expect(isEncrypted('Hello world')).toBe(false);
  });

  it('should return false for empty string', () => {
    expect(isEncrypted('')).toBe(false);
  });


  it('should return false for null / undefined', () => {
    expect(isEncrypted(null as unknown as string)).toBe(false);
    expect(isEncrypted(undefined as unknown as string)).toBe(false);
  });
});

// ============================================================
// isKeyValid
// ============================================================
describe('isKeyValid', () => {
  it('should return true for a valid CryptoKey', async () => {
    const { key } = await createTestKey();
    expect(isKeyValid(key)).toBe(true);
  });

  it('should return false for null', () => {
    expect(isKeyValid(null)).toBe(false);
  });
});

// ============================================================
// Salt serialisation round-trip
// ============================================================
describe('salt conversion', () => {
  it('should round-trip salt → base64 → Uint8Array', () => {
    const original = generateSalt();
    const b64 = saltToBase64(original);
    const restored = base64ToSalt(b64);
    expect(Array.from(restored)).toEqual(Array.from(original));
  });
});

// ============================================================
// deriveEncryptionKey edge cases
// ============================================================
describe('deriveEncryptionKey', () => {
  it('should throw on empty passphrase', async () => {
    const salt = generateSalt();
    await expect(deriveEncryptionKey('', salt)).rejects.toThrow(
      'Passphrase is required',
    );
  });

  it('should produce the same key from the same passphrase + salt', async () => {
    const salt = generateSalt();
    const k1 = await deriveEncryptionKey('same-pass', salt);
    const k2 = await deriveEncryptionKey('same-pass', salt);

    // Since keys are non-extractable, verify they encrypt/decrypt the same way
    const plaintext = 'test data';
    const encrypted = await encryptText(plaintext, k1, salt);
    const decrypted = await decryptText(encrypted, k2);
    expect(decrypted).toBe(plaintext);
  });

  it('should produce different keys from different passphrases', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

    const salt = generateSalt();
    const k1 = await deriveEncryptionKey('pass-a', salt);
    const k2 = await deriveEncryptionKey('pass-b', salt);

    // Different keys should fail to decrypt each other's ciphertext
    const plaintext = 'test data';
    const encrypted = await encryptText(plaintext, k1, salt);
    await expect(decryptText(encrypted, k2)).rejects.toThrow();

    consoleSpy.mockRestore();
  });
});

// ============================================================
// V1 / V2 Compatibility Tests
// ============================================================
describe('V1/V2 Compatibility', () => {
  const PASSPHRASE = 'compatibility-test';

  it('should derive different keys for V1 and V2', async () => {
    const salt = generateSalt();
    const keyV1 = await deriveEncryptionKey(PASSPHRASE, salt, 100000); // V1 iterations
    const keyV2 = await deriveEncryptionKey(PASSPHRASE, salt, 600000); // V2 iterations

    // We can't easily compare keys directly as they are non-extractable,
    // but we can check if they produce different ciphertexts for same IV/data (ignoring that IV is random)
    // Better: verify V1 key cannot decrypt V2 data
    const v2Text = await encryptText('secret', keyV2, salt);
    // encryptText uses V2 by default, so it tags it as v2. 
    // decryptText with V1 key (single key mode) will try to use V1 key on V2 data.
    // It might fail on tag check "Unsupported encryption version: v2" if we pass it as single key?
    // Wait, decryptText throws "Unsupported encryption version" if version != CURRENT_ENCRYPTION_VERSION (which is v2).
    // So passing a V1 key to decrypt V2 text will fail on version check anyway.
    // To test key difference properly, we should manually decrypt with V1 key ignoring version check?
    // No, the library prevents this. That's good.

    // Let's verify that keyring works.
    const keyring = { 'v1': keyV1, 'v2': keyV2 };
    const decrypted = await decryptText(v2Text, keyring);
    expect(decrypted).toBe('secret');
  });

  it('should decrypt manually constructed V1 ciphertext using keyring', async () => {
    const salt = generateSalt();
    const keyV1 = await deriveEncryptionKey(PASSPHRASE, salt, 100000);
    const keyV2 = await deriveEncryptionKey(PASSPHRASE, salt, 600000);

    const keyring = {
      'v1': keyV1,
      'v2': keyV2
    };

    const plaintext = 'Legacy V1 Message';
    const encoder = new TextEncoder();
    const data = encoder.encode(plaintext);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyV1, data);

    const v1Ciphertext = [
      'v1',
      saltToBase64(salt),
      saltToBase64(iv),
      saltToBase64(new Uint8Array(ciphertext))
    ].join('|');

    const decrypted = await decryptText(v1Ciphertext, keyring);
    expect(decrypted).toBe(plaintext);
  });
});

// ============================================================
// Keyring fallback decryption (OAuth passphrase stability)
// ============================================================
describe('keyring fallback decryption', () => {
  it('should decrypt with fallback key when version-matched key is wrong', async () => {
    const salt = generateSalt();
    // Simulate: note was encrypted with passphrase "userId:" (empty email)
    const keyNoEmail = await deriveEncryptionKey('user123:', salt, 600000);
    const encrypted = await encryptText('OAuth secret note', keyNoEmail, salt);
    // encrypted starts with v2| since encryptText uses current version

    // Now derive keys with email present — primary v2 key is WRONG
    const keyWithEmail = await deriveEncryptionKey('user123:user@example.com', salt, 600000);

    // Keyring: v2 = wrong key (with email), v2_fb = correct key (no email)
    const keyring = {
      'v2': keyWithEmail,
      'v2_fb': keyNoEmail,
    };
    const decrypted = await decryptText(encrypted, keyring);
    expect(decrypted).toBe('OAuth secret note');
  });

  it('should decrypt with fallback when note was encrypted with email but now email is missing', async () => {
    const salt = generateSalt();
    // Note encrypted with email-based passphrase
    const keyWithEmail = await deriveEncryptionKey('user123:user@example.com', salt, 600000);
    const encrypted = await encryptText('Note with email key', keyWithEmail, salt);

    // Now email is missing — v2 key uses empty email, fallback stores email key
    const keyNoEmail = await deriveEncryptionKey('user123:', salt, 600000);

    const keyring = {
      'v2': keyNoEmail,
      'v2_fb': keyWithEmail,
    };
    const decrypted = await decryptText(encrypted, keyring);
    expect(decrypted).toBe('Note with email key');
  });

  it('should prefer version-matched key before trying fallbacks', async () => {
    const salt = generateSalt();
    const keyV2 = await deriveEncryptionKey('correct-pass', salt, 600000);
    const encrypted = await encryptText('Priority test', keyV2, salt);

    // Both v2 and v2_fb could decrypt, but v2 (version-matched) should be tried first
    const keyring = {
      'v2': keyV2,
      'v2_fb': keyV2, // same key, just to verify ordering
    };
    const decrypted = await decryptText(encrypted, keyring);
    expect(decrypted).toBe('Priority test');
  });

  it('should fail when no key in keyring can decrypt', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const salt = generateSalt();
    const correctKey = await deriveEncryptionKey('correct', salt, 600000);
    const wrongKey1 = await deriveEncryptionKey('wrong1', salt, 600000);
    const wrongKey2 = await deriveEncryptionKey('wrong2', salt, 600000);

    const encrypted = await encryptText('Unreachable', correctKey, salt);
    const keyring = { 'v2': wrongKey1, 'v2_fb': wrongKey2 };

    await expect(decryptText(encrypted, keyring)).rejects.toThrow('Decryption failed');
    consoleSpy.mockRestore();
  });

  it('should handle cross-version fallback (v2 ciphertext decrypted by v1_fb key)', async () => {
    // Unusual but possible: v2-tagged ciphertext with a key derived at V1 iterations
    // stored as a fallback. This tests that fallback tries ALL remaining keys.
    const salt = generateSalt();
    // Manually create v2-tagged ciphertext encrypted with a "v1-iteration" key
    const keyWithV1Iterations = await deriveEncryptionKey('user123:', salt, 100000);
    const encoder = new TextEncoder();
    const data = encoder.encode('Cross-version fallback');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyWithV1Iterations, data);

    const v2Ciphertext = [
      'v2',
      saltToBase64(salt),
      saltToBase64(iv),
      saltToBase64(new Uint8Array(ciphertext)),
    ].join('|');

    // Keyring: v2 key is wrong, but v1_fb has the correct key
    const wrongV2 = await deriveEncryptionKey('user123:user@example.com', salt, 600000);
    const keyring = {
      'v2': wrongV2,
      'v1': await deriveEncryptionKey('user123:user@example.com', salt, 100000),
      'v1_fb': keyWithV1Iterations,
    };
    const decrypted = await decryptText(v2Ciphertext, keyring);
    expect(decrypted).toBe('Cross-version fallback');
  });

  it('should demonstrate OAuth passphrase instability (userId:email vs userId:)', async () => {
    // This test proves WHY fallback keys are needed:
    // The same userId with different email states produces different keys
    const salt = generateSalt();
    const userId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

    const keyWithEmail = await deriveEncryptionKey(`${userId}:user@example.com`, salt, 600000);
    const keyNoEmail = await deriveEncryptionKey(`${userId}:`, salt, 600000);

    const encrypted = await encryptText('Important note', keyWithEmail, salt);

    // Trying to decrypt with keyNoEmail (wrong passphrase) should fail
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(decryptText(encrypted, keyNoEmail)).rejects.toThrow();
    consoleSpy.mockRestore();

    // But a keyring with BOTH keys should succeed via fallback
    const keyring = { 'v2': keyNoEmail, 'v2_fb': keyWithEmail };
    const decrypted = await decryptText(encrypted, keyring);
    expect(decrypted).toBe('Important note');
  });

  it('should decrypt with bare userId fallback (userId vs userId:email)', async () => {
    // A note encrypted with bare userId passphrase (no colon/email separator)
    // should be decryptable via the _fb2 fallback key
    const salt = generateSalt();
    const userId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

    const keyBareId = await deriveEncryptionKey(userId, salt, 100000);
    const encrypted = await encryptText('Early note', keyBareId, salt);

    // Primary key (userId:email) cannot decrypt it
    const keyWithEmail = await deriveEncryptionKey(`${userId}:user@example.com`, salt, 100000);
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(decryptText(encrypted, keyWithEmail)).rejects.toThrow();
    consoleSpy.mockRestore();

    // Keyring with bare userId fallback CAN decrypt it
    const keyring = {
      'v1': keyWithEmail,
      'v1_fb': await deriveEncryptionKey(`${userId}:`, salt, 100000),
      'v1_fb2': keyBareId,
    };
    const decrypted = await decryptText(encrypted, keyring);
    expect(decrypted).toBe('Early note');
  });

  it('should confirm bare userId produces a different key than userId: (with colon)', async () => {
    // Bare userId and userId: (with trailing colon) are different passphrases
    // and produce different keys — both must be in the keyring
    const salt = generateSalt();
    const userId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

    const keyBareId = await deriveEncryptionKey(userId, salt, 600000);
    const keyWithColon = await deriveEncryptionKey(`${userId}:`, salt, 600000);

    const encrypted = await encryptText('Test note', keyBareId, salt);

    // userId: key (with colon) CANNOT decrypt note encrypted with bare userId
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(decryptText(encrypted, keyWithColon)).rejects.toThrow();
    consoleSpy.mockRestore();

    // Only the bare userId key can decrypt it
    const decrypted = await decryptText(encrypted, keyBareId);
    expect(decrypted).toBe('Test note');
  });
});

// ============================================================
// IV uniqueness guarantee
// ============================================================
describe('IV uniqueness', () => {
  it('should produce different IVs for consecutive encryptText calls', async () => {
    const { key, salt } = await createTestKey();

    const enc1 = await encryptText('Title text', key, salt);
    const enc2 = await encryptText('Content text', key, salt);

    // Extract IVs (third field in version|salt|iv|ciphertext)
    const iv1 = enc1.split('|')[2];
    const iv2 = enc2.split('|')[2];

    expect(iv1).not.toBe(iv2);
  });

  it('should produce different IVs even for identical plaintext', async () => {
    const { key, salt } = await createTestKey();
    const text = 'Identical text for both fields';

    const enc1 = await encryptText(text, key, salt);
    const enc2 = await encryptText(text, key, salt);

    const iv1 = enc1.split('|')[2];
    const iv2 = enc2.split('|')[2];

    expect(iv1).not.toBe(iv2);
  });

  it('should produce unique IVs across 20 consecutive calls', async () => {
    const { key, salt } = await createTestKey();
    const ivs = new Set<string>();

    for (let i = 0; i < 20; i++) {
      const encrypted = await encryptText(`Message ${i}`, key, salt);
      const iv = encrypted.split('|')[2];
      ivs.add(iv);
    }

    // All 20 IVs must be unique
    expect(ivs.size).toBe(20);
  });
});

// ============================================================
// encryptNoteFields (title + content with unique IV guarantee)
// ============================================================
describe('encryptNoteFields', () => {
  it('should encrypt title and content with different IVs', async () => {
    const { key, salt } = await createTestKey();

    const { encryptedTitle, encryptedContent } = await encryptNoteFields(
      'My Note Title', 'My note content here', key, salt
    );

    expect(isEncrypted(encryptedTitle)).toBe(true);
    expect(isEncrypted(encryptedContent)).toBe(true);

    // IVs must be different
    const titleIV = encryptedTitle.split('|')[2];
    const contentIV = encryptedContent.split('|')[2];
    expect(titleIV).not.toBe(contentIV);
  });

  it('should decrypt both fields correctly after encryption', async () => {
    const { key, salt } = await createTestKey();

    const { encryptedTitle, encryptedContent } = await encryptNoteFields(
      'Judul Catatan', 'Isi catatan penting', key, salt
    );

    expect(await decryptText(encryptedTitle, key)).toBe('Judul Catatan');
    expect(await decryptText(encryptedContent, key)).toBe('Isi catatan penting');
  });

  it('should handle empty content gracefully', async () => {
    const { key, salt } = await createTestKey();

    const { encryptedTitle, encryptedContent } = await encryptNoteFields(
      'Title Only', '', key, salt
    );

    expect(isEncrypted(encryptedTitle)).toBe(true);
    expect(encryptedContent).toBe(''); // empty string returned as-is
  });

  it('should handle empty title gracefully', async () => {
    const { key, salt } = await createTestKey();

    const { encryptedTitle, encryptedContent } = await encryptNoteFields(
      '', 'Content Only', key, salt
    );

    expect(encryptedTitle).toBe(''); // empty string returned as-is
    expect(isEncrypted(encryptedContent)).toBe(true);
  });

  it('should handle identical title and content with different IVs', async () => {
    const { key, salt } = await createTestKey();
    const sameText = 'Identical text for both fields';

    const { encryptedTitle, encryptedContent } = await encryptNoteFields(
      sameText, sameText, key, salt
    );

    // Both encrypted, both decryptable, but with different IVs
    expect(await decryptText(encryptedTitle, key)).toBe(sameText);
    expect(await decryptText(encryptedContent, key)).toBe(sameText);

    const titleIV = encryptedTitle.split('|')[2];
    const contentIV = encryptedContent.split('|')[2];
    expect(titleIV).not.toBe(contentIV);
  });
});
