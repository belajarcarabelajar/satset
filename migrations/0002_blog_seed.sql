-- migrations/0002_blog_seed.sql
-- Seed data for the blog (D1 / SQLite), carried over from the archived
-- docs/archive/migrations-legacy/0003_blog_seed.sql. Every column below exists in
-- the production blog_categories and blog_posts tables (0001_prod_baseline.sql),
-- so no row or column was dropped. The em dashes in the post excerpt and
-- meta_description were replaced with a colon.
--
-- Idempotent: every INSERT uses OR REPLACE on the deterministic UUIDs below, so
-- re-running it rewrites the same rows in place rather than duplicating them.
--
-- Author UUID: a stable demo user with no row in profiles. The public blog page
-- tolerates a missing profiles object on the row. To rewire the author to a real
-- profile later, UPDATE the row's author_id after signup.

INSERT OR REPLACE INTO blog_categories (id, name, slug, description, sort_order, created_at)
VALUES (
  '00000000-0000-4000-8000-00000000c001',
  'Announcements',
  'announcements',
  'Product news and release notes from the Satset team.',
  1,
  '2026-07-01T00:00:00.000Z'
);

INSERT OR REPLACE INTO blog_posts (
  id, title, slug, content, excerpt, featured_image,
  author_id, category_id, status, published_at,
  meta_title, meta_description, deleted_at, created_at, updated_at
) VALUES (
  '00000000-0000-4000-8000-00000000b001',
  'Welcome to the Satset Blog',
  'welcome-to-satset',
  'This is the first post on the new Satset blog. We migrated our
infrastructure to Cloudflare D1 and D1-backed object storage, and
we''re using this post to verify the public reader is wired up
end-to-end. If you can read this on /blog, the migration is working.

More posts are on the way. Thanks for following along.',
  'We just finished migrating to Cloudflare D1: this post verifies the public blog reader works end-to-end.',
  NULL,
  '00000000-0000-4000-8000-00000000a001',
  '00000000-0000-4000-8000-00000000c001',
  'published',
  '2026-07-01T00:00:00.000Z',
  'Welcome to the Satset Blog',
  'We just finished migrating to Cloudflare D1: this post verifies the public blog reader works end-to-end.',
  NULL,
  '2026-07-01T00:00:00.000Z',
  '2026-07-01T00:00:00.000Z'
);
