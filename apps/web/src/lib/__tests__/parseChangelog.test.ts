import { describe, it, expect } from 'vitest';
import { parseChangelog } from '../parseChangelog';
import type { ChangelogEntry } from '../parseChangelog';

describe('parseChangelog', () => {
  describe('empty and invalid input', () => {
    it('should return empty array for empty string', () => {
      expect(parseChangelog('')).toEqual([]);
    });

    it('should return empty array for whitespace-only input', () => {
      expect(parseChangelog('   \n\n  ')).toEqual([]);
    });

    it('should return empty array when no version headers exist', () => {
      const md = '# Changelog\nSome intro text\n- item';
      expect(parseChangelog(md)).toEqual([]);
    });

    it('should return empty array for version header with no changes', () => {
      const md = '## [v1.0.0] — 2025-01-15';
      expect(parseChangelog(md)).toEqual([]);
    });
  });

  describe('version header parsing', () => {
    it('should parse version with v prefix', () => {
      const md = `## [v1.2.3] — 2025-01-15\n### Added\n- feature`;
      const result = parseChangelog(md);
      expect(result[0].version).toBe('1.2.3');
    });

    it('should parse version without v prefix', () => {
      const md = `## [1.2.3] — 2025-01-15\n### Added\n- feature`;
      const result = parseChangelog(md);
      expect(result[0].version).toBe('1.2.3');
    });

    it('should format date to Indonesian locale', () => {
      const md = `## [v1.0.0] — 2025-01-15\n### Added\n- feature`;
      const result = parseChangelog(md);
      expect(result[0].date).toBe('15 Januari 2025');
    });

    it('should format date with leading zero day correctly', () => {
      const md = `## [v1.0.0] — 2025-03-05\n### Added\n- feature`;
      const result = parseChangelog(md);
      expect(result[0].date).toBe('5 Maret 2025');
    });

    it('should format all 12 months correctly', () => {
      const months: [string, string][] = [
        ['01', 'Januari'], ['02', 'Februari'], ['03', 'Maret'],
        ['04', 'April'], ['05', 'Mei'], ['06', 'Juni'],
        ['07', 'Juli'], ['08', 'Agustus'], ['09', 'September'],
        ['10', 'Oktober'], ['11', 'November'], ['12', 'Desember'],
      ];
      for (const [num, name] of months) {
        const md = `## [v1.0.0] — 2025-${num}-10\n### Added\n- x`;
        const result = parseChangelog(md);
        expect(result[0].date).toBe(`10 ${name} 2025`);
      }
    });
  });

  describe('version type detection', () => {
    it('should detect patch version (z > 0)', () => {
      const md = `## [v1.2.3] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('patch');
    });

    it('should detect patch version with z=1', () => {
      const md = `## [v0.0.1] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('patch');
    });

    it('should detect major version (x.0.0)', () => {
      const md = `## [v2.0.0] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('major');
    });

    it('should detect major version 1.0.0', () => {
      const md = `## [v1.0.0] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('major');
    });

    it('should detect minor version (x.y.0 where y > 0)', () => {
      const md = `## [v1.3.0] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('minor');
    });

    it('should treat two-part version as minor', () => {
      const md = `## [v1.2] — 2025-01-15\n### Added\n- item`;
      expect(parseChangelog(md)[0].type).toBe('minor');
    });
  });

  describe('category mapping', () => {
    it('should map "Added" to "feature"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Added\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('feature');
    });

    it('should map "Changed" to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Changed\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should map "Fixed" to "bugfix"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('bugfix');
    });

    it('should map "Security" to "security"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Security\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('security');
    });

    it('should map "Improved" to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Improved\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should map "Performance" to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Performance\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should map "Performance Improvements" to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Performance Improvements\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should map "Breaking Changes" to "security"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Breaking Changes\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('security');
    });

    it('should map "Supported Formats" to "feature"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Supported Formats\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('feature');
    });

    it('should map "Known Issues" to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Known Issues\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should map "Action Required" to "security"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Action Required\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('security');
    });

    it('should default unknown categories to "improvement"', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Miscellaneous\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('improvement');
    });

    it('should handle case-insensitive category matching', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### ADDED\n- item`;
      expect(parseChangelog(md)[0].changes[0].category).toBe('feature');
    });
  });

  describe('list item parsing', () => {
    it('should parse top-level unordered list items', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Added\n- first item\n- second item`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['first item', 'second item']);
    });

    it('should parse numbered list items', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Added\n1. first\n2. second\n10. tenth`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['first', 'second', 'tenth']);
    });

    it('should parse sub-items with tab prefix', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Added\n- parent\n  - child`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['parent', '\tchild']);
    });

    it('should handle mixed list types', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '- unordered item',
        '1. ordered item',
        '  - sub item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual([
        'unordered item',
        'ordered item',
        '\tsub item',
      ]);
    });

    it('should trim whitespace from item text', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Added\n-   spaced item  `;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['spaced item']);
    });
  });

  describe('PR reference cleanup', () => {
    it('should shorten full PR references to short form', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n- fix bug belajarcarabelajar/satset-notetaking#123`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items[0]).toBe('fix bug #123');
    });

    it('should handle multiple PR references in one item', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n- fix belajarcarabelajar/satset-notetaking#10 and belajarcarabelajar/satset-notetaking#20`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items[0]).toBe('fix #10 and #20');
    });

    it('should clean PR references in sub-items', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n- parent\n  - child belajarcarabelajar/satset-notetaking#99`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items[1]).toBe('\tchild #99');
    });

    it('should clean PR references in numbered items', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n1. fix belajarcarabelajar/satset-notetaking#42`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items[0]).toBe('fix #42');
    });

    it('should leave short PR references unchanged', () => {
      const md = `## [v1.0.0] — 2025-01-01\n### Fixed\n- fix #123`;
      const result = parseChangelog(md);
      expect(result[0].changes[0].items[0]).toBe('fix #123');
    });
  });

  describe('skipped lines', () => {
    it('should skip ## [Unreleased] header', () => {
      const md = [
        '## [Unreleased]',
        '### Added',
        '- unreleased item',
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '- released item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result).toHaveLength(1);
      expect(result[0].version).toBe('1.0.0');
    });

    it('should skip blockquote lines', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '> blockquote',
        '- actual item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['actual item']);
    });

    it('should skip table rows', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '| col1 | col2 |',
        '- actual item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['actual item']);
    });

    it('should skip empty lines', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '',
        '- item one',
        '',
        '- item two',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['item one', 'item two']);
    });

    it('should skip horizontal rules (---)', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '---',
        '- item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes[0].items).toEqual(['item']);
    });

    it('should skip items before any category header', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '- orphan item',
        '### Added',
        '- real item',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes).toHaveLength(1);
      expect(result[0].changes[0].items).toEqual(['real item']);
    });
  });

  describe('multiple entries', () => {
    it('should parse multiple version entries', () => {
      const md = [
        '## [v2.0.0] — 2025-06-01',
        '### Added',
        '- new feature',
        '## [v1.1.0] — 2025-03-15',
        '### Fixed',
        '- bug fix',
        '## [v1.0.1] — 2025-01-10',
        '### Changed',
        '- improvement',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result).toHaveLength(3);
      expect(result[0].version).toBe('2.0.0');
      expect(result[0].type).toBe('major');
      expect(result[0].date).toBe('1 Juni 2025');
      expect(result[1].version).toBe('1.1.0');
      expect(result[1].type).toBe('minor');
      expect(result[1].date).toBe('15 Maret 2025');
      expect(result[2].version).toBe('1.0.1');
      expect(result[2].type).toBe('patch');
      expect(result[2].date).toBe('10 Januari 2025');
    });

    it('should handle multiple categories in one entry', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '- feature one',
        '### Fixed',
        '- bug one',
        '### Security',
        '- security fix',
      ].join('\n');
      const result = parseChangelog(md);
      expect(result[0].changes).toHaveLength(3);
      expect(result[0].changes[0]).toEqual({ category: 'feature', items: ['feature one'] });
      expect(result[0].changes[1]).toEqual({ category: 'bugfix', items: ['bug one'] });
      expect(result[0].changes[2]).toEqual({ category: 'security', items: ['security fix'] });
    });

    it('should merge items when same category appears twice', () => {
      const md = [
        '## [v1.0.0] — 2025-01-01',
        '### Added',
        '- feature A',
        '### Fixed',
        '- bug',
        '### Added',
        '- feature B',
      ].join('\n');
      const result = parseChangelog(md);
      const featureChanges = result[0].changes.filter(c => c.category === 'feature');
      expect(featureChanges).toHaveLength(1);
      expect(featureChanges[0].items).toEqual(['feature A', 'feature B']);
    });
  });

  describe('full changelog integration', () => {
    it('should parse a realistic changelog', () => {
      const md = [
        '# Changelog',
        '',
        '## [Unreleased]',
        '',
        '## [v2.1.0] — 2025-07-20',
        '',
        '### Added',
        '- Telegram photo OCR support',
        '- Audio transcription',
        '  - Supports WAV format',
        '  - Supports MP3 format',
        '',
        '### Fixed',
        '- Resolved sidebar truncation on mobile belajarcarabelajar/satset-notetaking#45',
        '',
        '### Security',
        '- Harden encryption key derivation',
        '',
        '> Note: this release requires migration',
        '',
        '---',
        '',
        '## [v2.0.0] — 2025-05-01',
        '',
        '### Added',
        '1. End-to-end encryption',
        '2. Offline sync engine',
        '',
        '### Breaking Changes',
        '- Database schema v2 required',
      ].join('\n');

      const result = parseChangelog(md);

      expect(result).toHaveLength(2);

      const first: ChangelogEntry = result[0];
      expect(first.version).toBe('2.1.0');
      expect(first.date).toBe('20 Juli 2025');
      expect(first.type).toBe('minor');
      expect(first.changes).toHaveLength(3);

      const addedChanges = first.changes.find(c => c.category === 'feature');
      expect(addedChanges?.items).toEqual([
        'Telegram photo OCR support',
        'Audio transcription',
        '\tSupports WAV format',
        '\tSupports MP3 format',
      ]);

      const fixedChanges = first.changes.find(c => c.category === 'bugfix');
      expect(fixedChanges?.items).toEqual([
        'Resolved sidebar truncation on mobile #45',
      ]);

      const securityChanges = first.changes.find(c => c.category === 'security');
      expect(securityChanges?.items).toEqual([
        'Harden encryption key derivation',
      ]);

      const second: ChangelogEntry = result[1];
      expect(second.version).toBe('2.0.0');
      expect(second.type).toBe('major');
      expect(second.date).toBe('1 Mei 2025');
      expect(second.changes).toHaveLength(2);

      const addedSecond = second.changes.find(c => c.category === 'feature');
      expect(addedSecond?.items).toEqual([
        'End-to-end encryption',
        'Offline sync engine',
      ]);

      const breakingChanges = second.changes.find(c => c.category === 'security');
      expect(breakingChanges?.items).toEqual([
        'Database schema v2 required',
      ]);
    });
  });
});
