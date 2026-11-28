import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, relative, resolve } from 'path';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import Terms from '@/pages/Terms';

const SRC = resolve(__dirname, '../..');

// Exact, case-sensitive claim sentences from the site copy before E2EE phase B.
const OLD_ABSOLUTE_PHRASES = [
  'Bahkan admin server tidak bisa membaca catatan Anda',
  'privasi mutlak terjamin',
  'Catatan terenkripsi otomatis dengan E2EE',
  'dengan keamanan end-to-end encryption',
  'We use End-to-End Encryption for all notes',
  'End-to-End Encryption (sejak v1.0.0)',
  'bukan end-to-end encryption (E2EE) berbasis passphrase',
  // T18b: each fragment sits on one source line, because the scan reads raw source text.
  'Privasi mutlak dengan End-to-End Encryption',
  'E2EE: hanya ciphertext di server',
  'keamanan end-to-end encryption, kecerdasan AI',
  'filosofi produktivitas dengan end-to-end encryption AES-GCM 256-bit',
  'Bahkan admin Satset tidak bisa membaca note Anda',
  'Ya, 100% aman!',
  'E2EE aktif otomatis untuk semua note',
  'encryption key di-derive otomatis dari data sesi Anda',
  'Catatan otomatis didekripsi saat Anda login dengan sesi yang valid',
  'agar kunci bisa di-derive ulang',
  'aman di cloud dengan E2EE',
  'E2EE untuk privasi',
  'Enkripsi end-to-end tetap aktif di semua perangkat',
  'Kunci enkripsi diturunkan dari identitas akun Anda',
  'secara teknis bukan end-to-end encryption (E2EE) berbasis',
  'dari identitas unik akun Anda',
  'Jika Anda kehilangan akses ke akun Anda, kunci enkripsi yang tersimpan',
  'sehingga ini bukan zero-knowledge E2EE',
  'Kedua data ini diketahui oleh server',
  'encryption key di-derive dari User ID dan email',
  'userId:userEmail',
  'Derived from userId:email',
  'key bisa di-derive ulang',
  'merekonstruksi key dari userId + email + salt',
  'Email Anda adalah bagian dari key derivation',
  'Kunci derivasi terkait dengan sesi browser, bukan passphrase terpisah',
  'bukan End-to-End Encryption (E2EE) murni',
  'Metadata: judul catatan, tanggal, label',
  'Kunci enkripsi dihasilkan via PBKDF2 dan disimpan hanya di browser Anda',
  'Disimpan di browser Anda (local storage)',
  'secara lokal dengan enkripsi end-to-end',
  'dengan enkripsi end-to-end yang menjaga kerahasiaan data Anda',
  'bahkan server pun tidak bisa',
  'menggunakan password Anda sebagai kunci enkripsi',
  'Catatan didekripsi secara lokal di perangkat Anda menggunakan password',
  'login dan derivasi kunci enkripsi',
  'menurunkan kunci enkripsi menggunakan algoritma PBKDF2',
  'PBKDF2 (100,000 iterasi)',
  'mencatat dengan cepat dan aman menggunakan enkripsi end-to-end',
];

// index.html and manifest.json are read by crawlers and the PWA installer before React runs.
const WEB_ROOT = resolve(__dirname, '../../..');
const STATIC_FILES = [join(WEB_ROOT, 'index.html'), join(WEB_ROOT, 'public', 'manifest.json')];
const OLD_STATIC_PHRASES = [
  'dengan enkripsi end-to-end, fokus pada kecepatan',
  'Super Cepat dengan E2E Encryption',
  'Aplikasi pencatat super cepat dengan enkripsi end-to-end',
];

const LIMIT_TOPICS = ['ai', 'telegram', 'legacyUsers', 'lostKeys'] as const;

// A glob instead of import(): Vite rejects an import of a missing file at transform
// time, which would hide the phrase scan's own result while the module is absent.
const claimsModules = import.meta.glob<typeof import('../securityClaims')>('../securityClaims.ts');

async function loadClaims() {
  const loader = claimsModules['../securityClaims.ts'];
  expect(loader, 'src/content/securityClaims.ts must exist').toBeDefined();
  return (await loader!()).securityClaims;
}

function isTestFile(rel: string): boolean {
  return rel.split(/[\\/]/).includes('__tests__') || /\.(test|spec)\.tsx?$/.test(rel);
}

function sourceFiles(): string[] {
  return (readdirSync(SRC, { recursive: true }) as string[])
    .filter((rel) => /\.tsx?$/.test(rel) && !isTestFile(rel))
    .map((rel) => join(SRC, rel));
}

describe('security claims', () => {
  it('no source file under src keeps an old absolute E2EE claim', () => {
    const files = sourceFiles();
    // Positive control: the scan must actually reach a page that carried the claims.
    expect(files).toContain(join(SRC, 'pages', 'Home.tsx'));

    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const phrase of OLD_ABSOLUTE_PHRASES) {
        if (text.includes(phrase)) hits.push(`${relative(SRC, file)}: ${phrase}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('index.html and manifest.json drop the old claims and copy the JSON-LD description', async () => {
    const securityClaims = await loadClaims();
    const html = readFileSync(STATIC_FILES[0], 'utf8');
    const manifestText = readFileSync(STATIC_FILES[1], 'utf8');
    // Positive control: the right files were read.
    expect(html).toContain('<title>');
    const manifest = JSON.parse(manifestText) as { description: string };

    const hits: string[] = [];
    for (const [file, text] of [[STATIC_FILES[0], html], [STATIC_FILES[1], manifestText]] as const) {
      for (const phrase of OLD_STATIC_PHRASES) {
        if (text.includes(phrase)) hits.push(`${relative(WEB_ROOT, file)}: ${phrase}`);
      }
    }
    expect(hits).toEqual([]);
    expect(html).toContain(securityClaims.jsonLdDescription);
    expect(manifest.description).toBe(securityClaims.jsonLdDescription);
  });

  it('securityClaims exports a limit for each of the four topics', async () => {
    const securityClaims = await loadClaims();
    for (const topic of LIMIT_TOPICS) {
      expect(typeof securityClaims.limits[topic]).toBe('string');
      expect(securityClaims.limits[topic].trim().length).toBeGreaterThan(0);
    }
  });

  it('the Terms page shows every limit and the list of unencrypted fields', async () => {
    const securityClaims = await loadClaims();
    const { container } = render(
      createElement(HelmetProvider, null, createElement(MemoryRouter, null, createElement(Terms))),
    );
    const text = container.textContent ?? '';
    for (const topic of LIMIT_TOPICS) {
      expect(text).toContain(securityClaims.limits[topic]);
    }
    expect(text).toContain(securityClaims.notEncrypted);
  });

  it('the Terms page no longer ties note decryption to account access', () => {
    const { container } = render(
      createElement(HelmetProvider, null, createElement(MemoryRouter, null, createElement(Terms))),
    );
    const text = container.textContent ?? '';
    expect(text).not.toContain('Kunci enkripsi diturunkan dari identitas akun Anda');
    expect(text).not.toContain('kehilangan data yang disebabkan oleh hilangnya akses akun');
  });
});
