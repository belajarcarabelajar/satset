import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, relative, resolve } from 'path';

const SRC = resolve(__dirname, '..');

// A year up to 40 characters after the mark, on the same line.
const FIXED_YEAR = /(?:©|&copy;|\bcopyright\b|\bhak cipta\b)[^\n]{0,40}?\b(?:19|20)\d{2}\b/i;
// The year of a law is part of its name: "UU No. 28 Tahun 2014 tentang Hak Cipta".
const LAW_CITATION = /\b(?:UU|Undang-Undang)\s+(?:No\.|Nomor)\s*\d+\s+Tahun\s+\d{4}/gi;

function hasFixedYear(line: string): boolean {
  return FIXED_YEAR.test(line.replace(LAW_CITATION, ''));
}

function sourceFiles(): string[] {
  return (readdirSync(SRC, { recursive: true }) as string[])
    .filter((rel) => /\.(tsx?|jsx?|html|css|json|md)$/.test(rel))
    .filter((rel) => !rel.split(/[\\/]/).includes('__tests__') && !/\.(test|spec)\.tsx?$/.test(rel))
    .map((rel) => join(SRC, rel));
}

describe('copyright year', () => {
  it.each([
    '© 2026 Satset',
    '&copy; 2026 Satset',
    'Copyright (c) 2026 Satset',
    'Hak Cipta Satset 2026',
    'Hak Cipta 2026, lihat UU No. 28 Tahun 2014 tentang Hak Cipta',
  ])('rejects %s', (line) => {
    expect(hasFixedYear(line)).toBe(true);
  });

  it.each([
    '© {new Date().getFullYear()} Satset',
    'UU No. 28 Tahun 2014 tentang Hak Cipta',
    'hukum hak cipta (UU No. 28 Tahun 2014 tentang Hak Cipta)',
    'Hak Cipta diatur Undang-Undang Nomor 28 Tahun 2014',
  ])('accepts %s', (line) => {
    expect(hasFixedYear(line)).toBe(false);
  });

  it('is never hard-coded under src', () => {
    const files = sourceFiles();
    // Positive control: the scan must reach the page that carried a fixed year.
    expect(files).toContain(join(SRC, 'pages', 'Home.tsx'));

    const hits = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (hasFixedYear(line) ? [`${relative(SRC, file)}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
