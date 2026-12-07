import { describe, expect, it } from 'vitest';
import {
  getCategory,
  getPost,
  getTag,
  listCategories,
  listPosts,
  listTags,
  parsePosts,
  postsByCategory,
  postsByTag,
  relatedPosts,
  searchPosts,
} from '../blogContent';

interface FixtureFields {
  slug: string;
  title?: string;
  date?: string;
  metaTitle?: string;
  cover?: string;
}

function postFile(fields: FixtureFields, body = 'Isi tulisan.'): string {
  const lines = [
    fields.title === undefined ? null : `title: ${JSON.stringify(fields.title)}`,
    `slug: ${JSON.stringify(fields.slug)}`,
    `date: ${JSON.stringify(fields.date ?? '2026-03-10T17:48:18.038+00:00')}`,
    'updated: "2026-03-20T14:47:31.838948+00:00"',
    'category: {"name":"Produktivitas","slug":"produktivitas"}',
    'tags: [{"name":"Telegram","slug":"telegram"}]',
    'excerpt: "Ringkasan pendek."',
    fields.metaTitle === undefined ? null : `metaTitle: ${JSON.stringify(fields.metaTitle)}`,
    'metaDescription: "Deskripsi meta."',
    fields.cover === undefined ? null : `cover: ${JSON.stringify(fields.cover)}`,
    'author: "Iwan Kurniawan"',
  ].filter((line): line is string => line !== null);
  return ['---', ...lines, '---', '', body].join('\n');
}

const path = (slug: string) => `../../content/blog/${slug}.md`;

describe('parsePosts', () => {
  it('parses a good post and keeps values with colons, hashes and quotes', () => {
    const title = 'Telegram Inbox: Tangkap Ide #1 dengan "bot" it\'s fast';
    const body = '## Judul\n\nParagraf: dengan titik dua.\n';
    const [post] = parsePosts({
      [path('satu')]: postFile({ slug: 'satu', title, metaTitle: 'Meta: "judul" #x', cover: '/blog/covers/a.png' }, body),
    });
    expect(post).toEqual({
      slug: 'satu',
      title,
      date: '2026-03-10T17:48:18.038+00:00',
      updated: '2026-03-20T14:47:31.838948+00:00',
      category: { name: 'Produktivitas', slug: 'produktivitas' },
      tags: [{ name: 'Telegram', slug: 'telegram' }],
      excerpt: 'Ringkasan pendek.',
      metaTitle: 'Meta: "judul" #x',
      metaDescription: 'Deskripsi meta.',
      cover: '/blog/covers/a.png',
      author: 'Iwan Kurniawan',
      body,
    });
  });

  it('accepts a post without metaTitle and cover', () => {
    const [post] = parsePosts({ [path('dua')]: postFile({ slug: 'dua', title: 'Dua' }) });
    expect(post.slug).toBe('dua');
    expect(post.metaTitle).toBeUndefined();
    expect(post.cover).toBeUndefined();
  });

  it('throws on a duplicate slug and names the file', () => {
    const files = {
      [path('sama')]: postFile({ slug: 'sama', title: 'A' }),
      '../../content/blog/sub/sama.md': postFile({ slug: 'sama', title: 'B' }),
    };
    expect(() => parsePosts(files)).toThrow(/sub\/sama\.md.*duplicate|duplicate.*sub\/sama\.md/i);
  });

  it('throws on a missing title and names the file', () => {
    expect(() => parsePosts({ [path('tanpa')]: postFile({ slug: 'tanpa' }) })).toThrow(/tanpa\.md[\s\S]*title/);
  });

  it('throws when the slug differs from the file name', () => {
    expect(() => parsePosts({ [path('nama-file')]: postFile({ slug: 'slug-lain', title: 'X' }) })).toThrow(
      /nama-file\.md/,
    );
  });

  it('returns posts newest first', () => {
    const posts = parsePosts({
      [path('lama')]: postFile({ slug: 'lama', title: 'Lama', date: '2025-01-01T00:00:00+00:00' }),
      [path('baru')]: postFile({ slug: 'baru', title: 'Baru', date: '2026-06-01T00:00:00+00:00' }),
      [path('tengah')]: postFile({ slug: 'tengah', title: 'Tengah', date: '2025-08-01T00:00:00+00:00' }),
    });
    expect(posts.map((p) => p.slug)).toEqual(['baru', 'tengah', 'lama']);
  });
});

const REAL_SLUGS = [
  'aes-gcm-256-bit-enkripsi-paling-aman-internet',
  'cara-membangun-kebiasaan-mencatat-yang-konsisten',
  'dari-suara-ke-teks-ai-powered-note-taking-workflow-lebih-cepat',
  'digital-clutter-vs-satset-second-brain',
  'kenapa-catatan-butuh-enkripsi-e2e',
  'kenapa-rajin-mencatat-lupa-membuka',
  'manifesto-satset-alat-pencatat-berbeda',
  'produktivitas-telegram-bot-catatan',
  'satset-obsidian-sync-plugin',
  'satset-telegram-inbox',
  'tips-mencatat-cepat-pelajar-mahasiswa',
];

describe('the content directory', () => {
  it('loads the 11 posts and skips NOTICE.md and README.md', () => {
    const slugs = listPosts().map((p) => p.slug);
    expect(slugs).toHaveLength(11);
    expect([...slugs].sort()).toEqual(REAL_SLUGS);
  });

  it('lists the two categories', () => {
    expect(listCategories().map((c) => c.slug).sort()).toEqual(['produktivitas', 'technology']);
    expect(getCategory('produktivitas')?.slug).toBe('produktivitas');
    expect(getCategory('productivity')).toBeUndefined();
    expect(postsByCategory('produktivitas').length).toBeGreaterThan(0);
  });

  it('has the obsidian tag and not the misspelled one', () => {
    expect(getTag('obsidian')?.slug).toBe('obsidian');
    expect(getTag('obsididan')).toBeUndefined();
    expect(listTags().some((t) => t.slug === 'obsidian')).toBe(true);
    expect(postsByTag('obsidian').map((p) => p.slug)).toContain('satset-obsidian-sync-plugin');
  });

  it('finds a post by slug and returns undefined for an unknown one', () => {
    expect(getPost('satset-telegram-inbox')?.title).toMatch(/Telegram Inbox/);
    expect(getPost('tidak-ada')).toBeUndefined();
  });

  it('relatedPosts leaves out the post itself and respects the limit', () => {
    const related = relatedPosts('satset-telegram-inbox');
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(3);
    expect(related.map((p) => p.slug)).not.toContain('satset-telegram-inbox');
    expect(relatedPosts('satset-telegram-inbox', 1)).toHaveLength(1);
  });

  it('searchPosts matches title or excerpt case-insensitively, blank returns all', () => {
    expect(searchPosts('TELEGRAM').map((p) => p.slug)).toContain('satset-telegram-inbox');
    expect(searchPosts('   ')).toHaveLength(11);
    expect(searchPosts('zzz-tidak-ada')).toEqual([]);
  });
});
