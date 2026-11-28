import { describe, it, expect, vi } from 'vitest';
import {
  generateDek,
  wrapDek,
  unwrapDek,
  rewrapDek,
  kekFromPassphrase,
  newRecoveryKey,
  parseRecoveryKey,
  kekFromRecovery,
  encryptV3,
  decryptV3,
  isV3,
  PassphraseTooShortError,
  InvalidRecoveryKeyError,
} from '../keys';

// PBKDF2 at 600k iterations is slow on shared CI machines.
vi.setConfig({ testTimeout: 60_000 });

// Exactly 12 characters, the minimum the plan allows.
const PASSPHRASE = 'kuda-lari-12';
const WRONG_PASSPHRASE = 'kuda-lari-13';
const NEW_PASSPHRASE = 'passphrase-baru-2026';
const SALT = Uint8Array.from({ length: 16 }, (_, i) => i);

// Independent vectors from Python's hashlib/hmac (RFC 4648, RFC 8018, RFC 5869).
const BYTES_0_TO_31 = Uint8Array.from({ length: 32 }, (_, i) => i);
const BYTES_0_TO_31_BASE32 = 'AAAQ-EAYE-AUDA-OCAJ-BIFQ-YDIO-B4IB-CEQT-CQKR-MFYY-DENB-WHA5-DYPQ';
const BYTES_ALL_FF_BASE32 = '7777-7777-7777-7777-7777-7777-7777-7777-7777-7777-7777-7777-777Q';
const PBKDF2_KEK_HEX = '510b53069962d613ea0c670c6b7f097983f40c322aee1ba9b998cae13e0668e2';
const HKDF_KEK_HEX = '0000b9bad6bae6f8e7931351d6d9faf747af1fd5a5b1a2f500ef1a987db6e0f3';

const hexToBytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

const importRawKek = (hex: string): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', hexToBytes(hex) as BufferSource, 'AES-GCM', false, [
    'wrapKey',
    'unwrapKey',
  ]);

// Derived once per file and shared; a lazy promise keeps a failure inside each test.
let passphraseKeks: Promise<{ kek: CryptoKey; kekAgain: CryptoKey; kekWrong: CryptoKey; kekNew: CryptoKey }> | undefined;
const getPassphraseKeks = () =>
  (passphraseKeks ??= (async () => ({
    kek: await kekFromPassphrase(PASSPHRASE, SALT),
    kekAgain: await kekFromPassphrase(PASSPHRASE, SALT),
    kekWrong: await kekFromPassphrase(WRONG_PASSPHRASE, SALT),
    kekNew: await kekFromPassphrase(NEW_PASSPHRASE, crypto.getRandomValues(new Uint8Array(16))),
  }))());

describe('passphrase KEK', () => {
  it('opens the DEK with the same passphrase and salt (round trip)', async () => {
    const { kek, kekAgain } = await getPassphraseKeks();
    const dek = await generateDek();
    const blob = await encryptV3('isi catatan rahasia', dek, 'k1');

    const wrapped = await wrapDek(dek, kek);
    expect(wrapped).toMatch(/^[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]+=*$/);

    const reopened = await unwrapDek(wrapped, kekAgain);
    expect(await decryptV3(blob, reopened)).toBe('isi catatan rahasia');
  });

  it('rejects a wrong passphrase', async () => {
    const { kek, kekWrong } = await getPassphraseKeks();
    const wrapped = await wrapDek(await generateDek(), kek);

    await expect(unwrapDek(wrapped, kekWrong)).rejects.toThrow();
    await expect(unwrapDek(wrapped, kek)).resolves.toMatchObject({ type: 'secret' });
  });

  it('changing the passphrase keeps the DEK, so old v3 blobs still decrypt', async () => {
    const { kek, kekNew } = await getPassphraseKeks();
    const dek = await generateDek();
    const oldBlob = await encryptV3('catatan lama', dek, 'k1');
    const wrappedOld = await wrapDek(dek, kek);

    // Starts from the stored bundle, as a device does: it never holds an extractable DEK.
    const wrappedNew = await rewrapDek(wrappedOld, kek, kekNew);

    expect(wrappedNew).not.toBe(wrappedOld);
    const reopened = await unwrapDek(wrappedNew, kekNew);
    expect(await decryptV3(oldBlob, reopened)).toBe('catatan lama');
    await expect(unwrapDek(wrappedNew, kek)).rejects.toThrow();
  });

  it('uses PBKDF2-SHA256 with 600000 iterations and a non-extractable wrap-only AES-GCM-256 KEK', async () => {
    const { kek } = await getPassphraseKeks();
    expect(kek.extractable).toBe(false);
    expect([...kek.usages].sort()).toEqual(['unwrapKey', 'wrapKey']);
    expect(kek.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });

    const dek = await generateDek();
    const blob = await encryptV3('vektor pbkdf2', dek, 'k1');
    const reopened = await unwrapDek(await wrapDek(dek, kek), await importRawKek(PBKDF2_KEK_HEX));
    expect(await decryptV3(blob, reopened)).toBe('vektor pbkdf2');
  });

  it('throws PassphraseTooShortError for 11 characters before any KDF work', async () => {
    expect(PASSPHRASE).toHaveLength(12);
    const importSpy = vi.spyOn(crypto.subtle, 'importKey');
    const deriveSpy = vi.spyOn(crypto.subtle, 'deriveKey');
    try {
      await expect(kekFromPassphrase('a'.repeat(11), SALT)).rejects.toBeInstanceOf(PassphraseTooShortError);
      expect(importSpy).not.toHaveBeenCalled();
      expect(deriveSpy).not.toHaveBeenCalled();

      // Positive control: the spies do see KDF calls the module makes.
      await kekFromRecovery(BYTES_0_TO_31);
      expect(importSpy).toHaveBeenCalled();
      expect(deriveSpy).toHaveBeenCalled();
    } finally {
      importSpy.mockRestore();
      deriveSpy.mockRestore();
    }
  });
});

describe('recovery key', () => {
  it.each([
    ['bytes 0..31', BYTES_0_TO_31_BASE32, BYTES_0_TO_31],
    ['all 0xff', BYTES_ALL_FF_BASE32, new Uint8Array(32).fill(0xff)],
  ])('parseRecoveryKey decodes the RFC 4648 base32 vector for %s', (_name, display, bytes) => {
    expect(Array.from(parseRecoveryKey(display))).toEqual(Array.from(bytes));
  });

  it('parseRecoveryKey ignores case, whitespace, and dashes', () => {
    const messy = `  ${BYTES_0_TO_31_BASE32.toLowerCase().replace(/-/g, ' ')}\n`;
    expect(Array.from(parseRecoveryKey(messy))).toEqual(Array.from(BYTES_0_TO_31));
  });

  it('newRecoveryKey returns 32 random bytes shown as 13 groups of 4 that parse back', () => {
    const a = newRecoveryKey();
    const b = newRecoveryKey();
    expect(a.bytes).toHaveLength(32);
    expect(a.display).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(Array.from(parseRecoveryKey(a.display))).toEqual(Array.from(a.bytes));
    expect(b.display).not.toBe(a.display);
  });

  it('rejects a character outside the base32 alphabet with InvalidRecoveryKeyError', () => {
    expect(() => parseRecoveryKey(BYTES_0_TO_31_BASE32)).not.toThrow();
    for (const bad of ['1', '8', '0', '!']) {
      const typo = bad + BYTES_0_TO_31_BASE32.slice(1);
      expect(() => parseRecoveryKey(typo)).toThrow(InvalidRecoveryKeyError);
    }
  });

  it('rejects a missing or extra character with InvalidRecoveryKeyError', () => {
    expect(() => parseRecoveryKey(BYTES_0_TO_31_BASE32.slice(1))).toThrow(InvalidRecoveryKeyError);
    expect(() => parseRecoveryKey(`${BYTES_0_TO_31_BASE32}A`)).toThrow(InvalidRecoveryKeyError);
    expect(() => parseRecoveryKey('')).toThrow(InvalidRecoveryKeyError);
  });

  it('rejects a last character whose unused bits are not zero', () => {
    expect(() => parseRecoveryKey(`${BYTES_ALL_FF_BASE32.slice(0, -1)}A`)).not.toThrow();
    expect(() => parseRecoveryKey(`${BYTES_ALL_FF_BASE32.slice(0, -1)}R`)).toThrow(InvalidRecoveryKeyError);
  });

  it('opens the DEK with the recovery key typed back in (round trip)', async () => {
    const recovery = newRecoveryKey();
    const dek = await generateDek();
    const blob = await encryptV3('catatan dipulihkan', dek, 'k1');
    const wrapped = await wrapDek(dek, await kekFromRecovery(recovery.bytes));

    const typedKek = await kekFromRecovery(parseRecoveryKey(recovery.display.toLowerCase()));
    const reopened = await unwrapDek(wrapped, typedKek);
    expect(await decryptV3(blob, reopened)).toBe('catatan dipulihkan');

    await expect(unwrapDek(wrapped, await kekFromRecovery(newRecoveryKey().bytes))).rejects.toThrow();
  });

  it('kekFromRecovery uses HKDF-SHA256 with empty salt and info "satset-e2ee-recovery-v1"', async () => {
    const kek = await kekFromRecovery(BYTES_0_TO_31);
    expect(kek.extractable).toBe(false);
    expect([...kek.usages].sort()).toEqual(['unwrapKey', 'wrapKey']);
    expect(kek.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });

    const dek = await generateDek();
    const blob = await encryptV3('vektor hkdf', dek, 'k1');
    const reopened = await unwrapDek(await wrapDek(dek, kek), await importRawKek(HKDF_KEK_HEX));
    expect(await decryptV3(blob, reopened)).toBe('vektor hkdf');
  });
});

describe('DEK', () => {
  it('generateDek makes an extractable AES-GCM-256 key for encrypt and decrypt', async () => {
    const dek = await generateDek();
    expect(dek.extractable).toBe(true);
    expect(dek.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });
    expect([...dek.usages].sort()).toEqual(['decrypt', 'encrypt']);
  });

  it('unwrapDek returns a non-extractable DEK that cannot be exported or wrapped again', async () => {
    const kek = await kekFromRecovery(newRecoveryKey().bytes);
    const unwrapped = await unwrapDek(await wrapDek(await generateDek(), kek), kek);

    expect(unwrapped.extractable).toBe(false);
    expect([...unwrapped.usages].sort()).toEqual(['decrypt', 'encrypt']);
    // Match the reason, not the name: Node 20 and 22 call it InvalidAccessException, Node 24 InvalidAccessError.
    await expect(crypto.subtle.exportKey('raw', unwrapped)).rejects.toMatchObject({
      message: expect.stringMatching(/not extractable/),
    });
    await expect(wrapDek(unwrapped, kek)).rejects.toThrow();
  });

  it('unwrapDek rejects a malformed bundle', async () => {
    const kek = await kekFromRecovery(newRecoveryKey().bytes);
    await expect(unwrapDek('not-a-bundle', kek)).rejects.toThrow();
    await expect(unwrapDek(await wrapDek(await generateDek(), kek), kek)).resolves.toMatchObject({ type: 'secret' });
  });
});

describe('v3 format', () => {
  const freshDek = async () => {
    const kek = await kekFromRecovery(newRecoveryKey().bytes);
    return unwrapDek(await wrapDek(await generateDek(), kek), kek);
  };

  it('encryptV3 writes v3|keyId|iv|ct and decryptV3 reads it back', async () => {
    const dek = await freshDek();
    const text = 'Catatan penting 日本語 🔐 | dengan pipa';
    const blob = await encryptV3(text, dek, 'key-1');

    const parts = blob.split('|');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('v3');
    expect(parts[1]).toBe('key-1');
    expect(atob(parts[2])).toHaveLength(12);
    expect(await decryptV3(blob, dek)).toBe(text);
  });

  it('title and content get different IVs even for the same text', async () => {
    const dek = await freshDek();
    const title = await encryptV3('teks sama', dek, 'key-1');
    const content = await encryptV3('teks sama', dek, 'key-1');

    expect(title.split('|')[2]).not.toBe(content.split('|')[2]);
    expect(title).not.toBe(content);
    expect(await decryptV3(title, dek)).toBe('teks sama');
    expect(await decryptV3(content, dek)).toBe('teks sama');
  });

  it('keeps an empty string empty', async () => {
    const dek = await freshDek();
    expect(await encryptV3('', dek, 'key-1')).toBe('');
    expect(await decryptV3('', dek)).toBe('');
  });

  it('decryptV3 rejects a wrong DEK and non-v3 input', async () => {
    const dek = await freshDek();
    const blob = await encryptV3('rahasia', dek, 'key-1');

    expect(await decryptV3(blob, dek)).toBe('rahasia');
    await expect(decryptV3(blob, await freshDek())).rejects.toThrow();
    await expect(decryptV3('v2|c2FsdA==|aXY=|Y3Q=', dek)).rejects.toThrow();
    await expect(decryptV3('teks polos', dek)).rejects.toThrow();
  });

  it('encryptV3 rejects a keyId that contains the separator', async () => {
    const dek = await freshDek();
    await expect(encryptV3('x', dek, 'key-1')).resolves.toMatch(/^v3\|key-1\|/);
    await expect(encryptV3('x', dek, 'a|b')).rejects.toThrow();
    await expect(encryptV3('x', dek, '')).rejects.toThrow();
  });

  it('isV3 recognizes only the v3 format', async () => {
    const dek = await freshDek();
    expect(isV3(await encryptV3('x', dek, 'key-1'))).toBe(true);
    expect(isV3('v2|c2FsdA==|aXY=|Y3Q=')).toBe(false);
    expect(isV3('v3|tanpa-bagian')).toBe(false);
    expect(isV3('teks polos')).toBe(false);
    expect(isV3('')).toBe(false);
  });
});
