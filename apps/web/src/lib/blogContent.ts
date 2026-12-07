import { z } from 'zod';

export interface BlogTerm {
  name: string;
  slug: string;
}

export interface BlogEntry {
  slug: string;
  title: string;
  date: string;
  updated: string;
  category: BlogTerm;
  tags: BlogTerm[];
  excerpt: string;
  metaTitle?: string;
  metaDescription: string;
  cover?: string;
  author: string;
  body: string;
}

const termSchema = z.object({ name: z.string().min(1), slug: z.string().min(1) });

const frontmatterSchema = z.object({
  title: z.string().min(1),
  slug: z.string().min(1),
  date: z.string().min(1),
  updated: z.string().min(1),
  category: termSchema,
  tags: z.array(termSchema),
  excerpt: z.string(),
  metaTitle: z.string().optional(),
  metaDescription: z.string(),
  cover: z.string().optional(),
  author: z.string().min(1),
});

const FENCE = '---';

function baseName(path: string): string {
  return (path.split('/').pop() ?? path).replace(/\.md$/, '');
}

function splitFile(path: string, raw: string): { header: string[]; body: string } {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const end = lines.indexOf(FENCE, 1);
  if (lines[0] !== FENCE || end < 0) throw new Error(`${path}: missing frontmatter fences`);
  const rest = lines.slice(end + 1);
  // The file shape puts one blank line between the closing fence and the body.
  if (rest[0] === '') rest.shift();
  return { header: lines.slice(1, end), body: rest.join('\n') };
}

function parseHeaderLine(path: string, line: string): [string, unknown] {
  const match = /^([A-Za-z]+): (.*)$/.exec(line);
  if (!match) throw new Error(`${path}: bad frontmatter line "${line}"`);
  try {
    return [match[1], JSON.parse(match[2])];
  } catch {
    throw new Error(`${path}: value of "${match[1]}" is not a JSON literal`);
  }
}

function parseFile(path: string, raw: string): BlogEntry {
  const { header, body } = splitFile(path, raw);
  const fields = Object.fromEntries(header.filter((l) => l.trim() !== '').map((l) => parseHeaderLine(path, l)));
  const result = frontmatterSchema.safeParse(fields);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`${path}: invalid frontmatter (${issues})`);
  }
  if (result.data.slug !== baseName(path)) {
    throw new Error(`${path}: slug "${result.data.slug}" differs from the file name`);
  }
  return { ...result.data, body };
}

const newestFirst = (a: BlogEntry, b: BlogEntry) => Date.parse(b.date) - Date.parse(a.date);

export function parsePosts(files: Record<string, string>): BlogEntry[] {
  const seen = new Map<string, string>();
  const posts = Object.entries(files).map(([path, raw]) => {
    const post = parseFile(path, raw);
    const first = seen.get(post.slug);
    if (first) throw new Error(`${path}: duplicate slug "${post.slug}" (also in ${first})`);
    seen.set(post.slug, path);
    return post;
  });
  return posts.sort(newestFirst);
}

const posts = parsePosts(
  import.meta.glob<string>('../../content/blog/[a-z0-9]*.md', { query: '?raw', import: 'default', eager: true }),
);

function uniqueTerms(terms: BlogTerm[]): BlogTerm[] {
  const bySlug = new Map(terms.map((t) => [t.slug, t]));
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const listPosts = (): BlogEntry[] => [...posts];

export const getPost = (slug: string): BlogEntry | undefined => posts.find((p) => p.slug === slug);

export const listCategories = (): BlogTerm[] => uniqueTerms(posts.map((p) => p.category));

export const getCategory = (slug: string): BlogTerm | undefined => listCategories().find((c) => c.slug === slug);

export const listTags = (): BlogTerm[] => uniqueTerms(posts.flatMap((p) => p.tags));

export const getTag = (slug: string): BlogTerm | undefined => listTags().find((t) => t.slug === slug);

export const postsByCategory = (slug: string): BlogEntry[] => posts.filter((p) => p.category.slug === slug);

export const postsByTag = (slug: string): BlogEntry[] => posts.filter((p) => p.tags.some((t) => t.slug === slug));

function relatedRank(target: BlogEntry, post: BlogEntry): number {
  if (post.category.slug === target.category.slug) return 0;
  const tagSlugs = new Set(target.tags.map((t) => t.slug));
  return post.tags.some((t) => tagSlugs.has(t.slug)) ? 1 : 2;
}

export function relatedPosts(slug: string, limit = 3): BlogEntry[] {
  const target = getPost(slug);
  if (!target) return [];
  return posts
    .filter((p) => p.slug !== slug)
    .map((post) => ({ post, rank: relatedRank(target, post) }))
    .filter((r) => r.rank < 2)
    .sort((a, b) => a.rank - b.rank || newestFirst(a.post, b.post))
    .slice(0, limit)
    .map((r) => r.post);
}

export function searchPosts(query: string): BlogEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...posts];
  return posts.filter((p) => p.title.toLowerCase().includes(needle) || p.excerpt.toLowerCase().includes(needle));
}
