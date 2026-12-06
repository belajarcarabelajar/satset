export type BlogPostStatus = 'draft' | 'published' | 'scheduled';
export type BlogRole = 'reader' | 'author' | 'admin';

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  created_at: string;
}

export interface BlogTag {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface BlogPostTag {
  post_id: string;
  tag_id: string;
  blog_tags?: BlogTag;
}

export interface BlogAuthor {
  display_name: string;
  avatar_url: string | null;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  featured_image: string | null;
  category_id: string | null;
  status: BlogPostStatus;
  published_at: string | null;
  meta_title: string | null;
  meta_description: string | null;
  deleted_at: string | null;
  /** Set by the server: true only when the signed-in caller wrote this post. */
  is_mine: boolean;
  created_at: string;
  updated_at: string;
  blog_categories?: BlogCategory | null;
  profiles?: BlogAuthor;
  blog_post_tags?: BlogPostTag[];
}

export interface BlogPostInsert {
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  featured_image?: string;
  author_id: string;
  category_id?: string;
  status?: BlogPostStatus;
  published_at?: string;
  meta_title?: string;
  meta_description?: string;
}

export interface BlogPostUpdate {
  title?: string;
  slug?: string;
  content?: string;
  excerpt?: string | null;
  featured_image?: string | null;
  category_id?: string | null;
  status?: BlogPostStatus;
  published_at?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  deleted_at?: string | null;
  updated_by?: string;
}
