import { describe, it, expect } from 'vitest';
import {
  generateEncryptionKey,
  exportKeyToHex,
  importKeyFromHex,
  encryptContent,
  decryptContent,
} from '../sharedNoteCrypto';

describe('sharedNoteCrypto', () => {
  it('should roundtrip encrypt/decrypt content', async () => {
    const key = await generateEncryptionKey();
    const plaintext = 'Hello, shared note! 🔒';
    const { encryptedHex, nonceHex } = await encryptContent(plaintext, key);
    const decrypted = await decryptContent(encryptedHex, nonceHex, key);
    expect(decrypted).toBe(plaintext);
  });

  it('should roundtrip export/import key via hex', async () => {
    const key = await generateEncryptionKey();
    const hex = await exportKeyToHex(key);
    const imported = await importKeyFromHex(hex);

    // Verify by encrypting with original and decrypting with imported
    const plaintext = 'Test content';
    const { encryptedHex, nonceHex } = await encryptContent(plaintext, key);
    const decrypted = await decryptContent(encryptedHex, nonceHex, imported);
    expect(decrypted).toBe(plaintext);
  });

  it('should produce different ciphertexts for same plaintext (random IV)', async () => {
    const key = await generateEncryptionKey();
    const plaintext = 'Same content';
    const result1 = await encryptContent(plaintext, key);
    const result2 = await encryptContent(plaintext, key);
    expect(result1.encryptedHex).not.toBe(result2.encryptedHex);
    expect(result1.nonceHex).not.toBe(result2.nonceHex);
  });
});
