import { supabase } from '@/integrations/supabase/client';
import type {
  BlogPost,
  BlogCategory,
  BlogTag,
  BlogPostInsert,
  BlogPostUpdate,
} from '@/types/blog';
import { blogPostInsertSchema, blogPostUpdateSchema } from '@/lib/blogValidation';
import { escapeLikePattern, safeOrIlike } from '@/lib/queryUtils';

export type { BlogPost, BlogCategory, BlogTag };

const POSTS_PER_PAGE = 12;

/**
 * Allowed sort columns for admin list queries.
 * Only this explicit whitelist is accepted to prevent column-injection attacks
 * where an untrusted `sortBy` value could manipulate query behavior.
 */
const ALLOWED_SORT_COLUMNS = new Set(['title', 'updated_at', 'published_at', 'created_at', 'status']);

export const blogService = {
  // ─── Public Queries ─────────────────────────────────────

  /** List published posts with pagination (public). */
  async listPublished(page: number = 1, pageSize: number = POSTS_PER_PAGE) {
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    const { data, error, count } = await supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url)',
        { count: 'exact' }
      )
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .range(start, end);

    if (error) throw error;
    return { data: data as BlogPost[], count: count ?? 0 };
  },

  /** Get a single published post by slug (public). */
  async getBySlug(slug: string) {
    const { data, error } = await supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url), blog_post_tags(blog_tags(*))'
      )
      .eq('slug', slug)
      // Only return published, non-deleted posts whose publish time has passed.
      // This mirrors the RLS "blog_posts_public_read" policy so that drafts,
      // scheduled future posts, and soft-deleted posts are never exposed.
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .single();

    if (error) throw error;
    return data as BlogPost;
  },

  /**
   * Get a single post by ID (admin).
   *
   * Authorization is enforced by Row Level Security at the database layer:
   * - Admins can read any post (including drafts and soft-deleted).
   * - Authors can only read their own non-deleted posts.
   * - Unauthenticated / reader-role callers can only read published posts.
   */
  async getById(id: string) {
    const { data, error } = await supabase
      .from('blog_posts')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;
    return data as BlogPost;
  },

  /** List all categories sorted by sort_order. */
  async getCategories() {
    const { data, error } = await supabase
      .from('blog_categories')
      .select('*')
      .order('sort_order');

    if (error) throw error;
    return data as BlogCategory[];
  },

  /** Get a single category by slug. */
  async getCategoryBySlug(slug: string) {
    const { data, error } = await supabase
      .from('blog_categories')
      .select('*')
      .eq('slug', slug)
      .single();

    if (error) throw error;
    return data as BlogCategory;
  },

  /** List posts by category slug (public). */
  async listByCategory(categorySlug: string, page: number = 1, pageSize: number = POSTS_PER_PAGE) {
    const category = await blogService.getCategoryBySlug(categorySlug);
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    const { data, error, count } = await supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url)',
        { count: 'exact' }
      )
      .eq('category_id', category.id)
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .range(start, end);

    if (error) throw error;
    return { data: data as BlogPost[], count: count ?? 0, category };
  },

  /** List all tags. */
  async getTags() {
    const { data, error } = await supabase
      .from('blog_tags')
      .select('*')
      .order('name');

    if (error) throw error;
    return data as BlogTag[];
  },

  /** Get a tag by slug. */
  async getTagBySlug(slug: string) {
    const { data, error } = await supabase
      .from('blog_tags')
      .select('*')
      .eq('slug', slug)
      .single();

    if (error) throw error;
    return data as BlogTag;
  },

  /** List posts by tag slug (public). */
  async listByTag(tagSlug: string, page: number = 1, pageSize: number = POSTS_PER_PAGE) {
    // One roundtrip to resolve the tag slug → tag object.
    const tag = await blogService.getTagBySlug(tagSlug);

    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    // One roundtrip using an INNER JOIN via PostgREST embedded filter, replacing
    // the previous approach of fetching all post_ids then querying blog_posts.
    const { data, error, count } = await supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url), blog_post_tags!inner(tag_id)',
        { count: 'exact' }
      )
      .eq('blog_post_tags.tag_id', tag.id)
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .range(start, end);

    if (error) throw error;
    return { data: data as BlogPost[], count: count ?? 0, tag };
  },

  /** Get related posts via RPC. */
  async getRelatedPosts(postId: string, limit: number = 3) {
    const { data, error } = await supabase.rpc('get_related_posts', {
      p_post_id: postId,
      p_limit: limit,
    });

    if (error) throw error;
    return data as BlogPost[];
  },

  /** Search published posts by title and excerpt (public). */
  async searchPublished(query: string, page: number = 1, pageSize: number = POSTS_PER_PAGE) {
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    const filter = [
      safeOrIlike('title', query),
      safeOrIlike('excerpt', query),
    ].join(',');

    const { data, error, count } = await supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url)',
        { count: 'exact' }
      )
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .or(filter)
      .order('published_at', { ascending: false })
      .range(start, end);

    if (error) throw error;
    return { data: data as BlogPost[], count: count ?? 0 };
  },

  // ─── Admin Mutations ───────────────────────────────────

  /** Create a new blog post (author/admin). */
  async create(postData: BlogPostInsert) {
    const parsed = blogPostInsertSchema.safeParse(postData);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((e) => e.message).join('; ');
      throw new Error(messages);
    }

    const { data, error } = await supabase
      .from('blog_posts')
      .insert(parsed.data)
      .select()
      .single();

    if (error) throw error;
    return data as BlogPost;
  },

  /** Update a blog post (author/admin). */
  async update(id: string, postData: BlogPostUpdate) {
    const parsed = blogPostUpdateSchema.safeParse(postData);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((e) => e.message).join('; ');
      throw new Error(messages);
    }

    const { data, error } = await supabase
      .from('blog_posts')
      .update(parsed.data)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as BlogPost;
  },

  /** Soft-delete a blog post. */
  async softDelete(id: string) {
    const { error } = await supabase
      .from('blog_posts')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw error;
  },

  /** Permanently delete a blog post. */
  async deletePermanent(id: string) {
    const { error } = await supabase
      .from('blog_posts')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },

  /** Restore a soft-deleted blog post. */
  async restore(id: string) {
    const { error } = await supabase
      .from('blog_posts')
      .update({ deleted_at: null })
      .eq('id', id);

    if (error) throw error;
  },

  /** List all posts for admin (includes drafts, scheduled, soft-deleted). */
  async listAll(options: {
    status?: string;
    includeDeleted?: boolean;
    page?: number;
    pageSize?: number;
    search?: string;
    sortBy?: string;
  } = {}) {
    const { 
      status, 
      includeDeleted = false, 
      page = 1, 
      pageSize = POSTS_PER_PAGE,
      search,
      sortBy = 'updated_at_desc'
    } = options;
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    let query = supabase
      .from('blog_posts')
      .select(
        '*, blog_categories(*), profiles!author_id(display_name, avatar_url)',
        { count: 'exact' }
      );

    if (status) {
      query = query.eq('status', status);
    }

    if (!includeDeleted) {
      query = query.is('deleted_at', null);
    } else {
      query = query.not('deleted_at', 'is', null);
    }

    if (search) {
      query = query.ilike('title', `%${escapeLikePattern(search)}%`);
    }
    
    // Parse and validate sorting (e.g., 'updated_at_desc', 'title_asc').
    // Only columns in ALLOWED_SORT_COLUMNS are accepted to prevent column injection.
    const lastUnderscore = sortBy.lastIndexOf('_');
    const parsedColumn = lastUnderscore !== -1 ? sortBy.substring(0, lastUnderscore) : sortBy;
    const order = lastUnderscore !== -1 ? sortBy.substring(lastUnderscore + 1) : 'desc';
    const ascending = order === 'asc';
    const column = ALLOWED_SORT_COLUMNS.has(parsedColumn) ? parsedColumn : 'updated_at';
    
    query = query.order(column, { ascending }).range(start, end);

    const { data, error, count } = await query;

    if (error) throw error;
    return { data: data as BlogPost[], count: count ?? 0 };
  },

  // ─── Tag Management ────────────────────────────────────

  /** Set tags for a post (replace all existing) — atomic via database RPC. */
  async setPostTags(postId: string, tagIds: string[]) {
    // Uses the set_post_tags RPC which wraps the delete + insert in a single
    // transaction, preventing the race condition where a failed insert could
    // leave the post with no tags at all.
    const { error } = await supabase.rpc('set_post_tags', {
      p_post_id: postId,
      p_tag_ids: tagIds,
    });

    if (error) throw error;
  },

  /** Create a new tag (admin). */
  async createTag(name: string, slug: string) {
    const { data, error } = await supabase
      .from('blog_tags')
      .insert({ name, slug })
      .select()
      .single();

    if (error) throw error;
    return data as BlogTag;
  },

  // ─── Category Management ───────────────────────────────

  /** Create a new category (admin). */
  async createCategory(categoryData: Partial<BlogCategory>) {
    const { data, error } = await supabase
      .from('blog_categories')
      .insert(categoryData)
      .select()
      .single();

    if (error) throw error;
    return data as BlogCategory;
  },

  /** Update a category (admin). */
  async updateCategory(id: string, categoryData: Partial<BlogCategory>) {
    const { data, error } = await supabase
      .from('blog_categories')
      .update(categoryData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as BlogCategory;
  },

  /** Delete a category (admin). Throws if any non-deleted posts still use it. */
  async deleteCategory(id: string) {
    // Prevent orphaned category_id references on live posts.
    const { count, error: checkError } = await supabase
      .from('blog_posts')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id)
      .is('deleted_at', null);

    if (checkError) throw checkError;
    if (count && count > 0) {
      throw new Error(
        `Cannot delete category: ${count} post(s) are still using it. Reassign or remove those posts first.`
      );
    }

    const { error } = await supabase
      .from('blog_categories')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },
};
