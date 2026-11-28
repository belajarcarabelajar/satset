import { z } from 'zod';

/** Slug: lowercase alphanumeric and hyphens only, no leading/trailing hyphens. */
export const blogSlugSchema = z
  .string()
  .min(1, 'Slug is required')
  .max(255, 'Slug must be less than 255 characters')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may only contain lowercase letters, numbers, and hyphens, and must not start or end with a hyphen'
  );

/** Blog post creation schema. */
export const blogPostInsertSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(500, 'Title must be less than 500 characters'),
  slug: blogSlugSchema,
  content: z.string().min(1, 'Content is required'),
  excerpt: z.string().max(500, 'Excerpt must be less than 500 characters').optional(),
  featured_image: z.string().url('Featured image must be a valid URL').optional(),
  author_id: z.guid('author_id must be a valid UUID'),
  category_id: z.guid('category_id must be a valid UUID').optional(),
  status: z.enum(['draft', 'published', 'scheduled']).optional(),
  published_at: z.string().datetime({ offset: true, message: 'published_at must be a valid ISO 8601 datetime' }).optional(),
  meta_title: z.string().max(255, 'Meta title must be less than 255 characters').optional(),
  meta_description: z.string().max(500, 'Meta description must be less than 500 characters').optional(),
});

/** Blog post update schema (all fields optional). */
export const blogPostUpdateSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(500, 'Title must be less than 500 characters')
    .optional(),
  slug: blogSlugSchema.optional(),
  content: z.string().min(1, 'Content is required').optional(),
  excerpt: z.string().max(500, 'Excerpt must be less than 500 characters').nullable().optional(),
  featured_image: z.string().url('Featured image must be a valid URL').nullable().optional(),
  category_id: z.guid('category_id must be a valid UUID').nullable().optional(),
  status: z.enum(['draft', 'published', 'scheduled']).optional(),
  published_at: z.string().datetime({ offset: true, message: 'published_at must be a valid ISO 8601 datetime' }).nullable().optional(),
  meta_title: z.string().max(255, 'Meta title must be less than 255 characters').nullable().optional(),
  meta_description: z.string().max(500, 'Meta description must be less than 500 characters').nullable().optional(),
  deleted_at: z.string().datetime({ offset: true, message: 'deleted_at must be a valid ISO 8601 datetime' }).nullable().optional(),
  updated_by: z.guid('updated_by must be a valid UUID').optional(),
});
