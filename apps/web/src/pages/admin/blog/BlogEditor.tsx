import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowLeft, Save, Eye, Send } from 'lucide-react';
import { blogService } from '@/services/BlogService';
import { BlogMarkdown } from '@/components/blog/BlogMarkdown';
import { BlogWysiwygEditor } from '@/components/admin/blog/BlogWysiwygEditor';
import type { BlogCategory, BlogPostStatus } from '@/types/blog';
import { generateSlug } from '@/utils/blogUtils';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useToast } from '@/hooks/use-toast';
import { BlogFeaturedImage } from '@/components/admin/blog/BlogFeaturedImage';
import { Separator } from '@/components/ui/separator';

// datetime-local shows wall clock time without a zone, so the stored UTC
// instant is converted to the browser's local time before display.
function toLocalDateTimeInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const BlogEditor = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();
  const { toast } = useToast();
  const isEditing = Boolean(id);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [content, setContent] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [status, setStatus] = useState<BlogPostStatus>('draft');
  const [publishedAt, setPublishedAt] = useState('');
  const [featuredImage, setFeaturedImage] = useState('');
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const [wordCount, setWordCount] = useState(0);
  const [isDirty, setIsDirty] = useState(false);

  // Mark as dirty when content changes
  useEffect(() => {
    if (title || content || excerpt || metaTitle || metaDescription) {
      setIsDirty(true);
    }
  }, [title, content, excerpt, metaTitle, metaDescription]);

  // Prevent accidental navigation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Draft Recovery & Autosave
  useEffect(() => {
    const draftKey = `blog-draft-${id || 'new'}`;

    // Autosave timer
    const timer = setTimeout(() => {
      if (isDirty) {
        const draft = {
          title, slug, content, excerpt, categoryId, metaTitle, metaDescription,
          status, publishedAt, featuredImage,
          updatedAt: new Date().toISOString()
        };
        localStorage.setItem(draftKey, JSON.stringify(draft));
      }
    }, 5000);

    return () => clearTimeout(timer);
  }, [title, slug, content, excerpt, categoryId, metaTitle, metaDescription, status, publishedAt, featuredImage, isDirty, id]);

  // Check for existing draft on mount
  useEffect(() => {
    if (id === undefined) { // Only for new posts or once on mount
      const draftKey = `blog-draft-${id || 'new'}`;
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft && !title && !content) {
        try {
          const draft = JSON.parse(savedDraft);
          const confirmRestore = window.confirm('Draf yang belum tersimpan ditemukan. Ingin memulihkan pekerjaan Anda?');
          if (confirmRestore) {
            setTitle(draft.title || '');
            setSlug(draft.slug || '');
            setContent(draft.content || '');
            setExcerpt(draft.excerpt || '');
            setCategoryId(draft.categoryId || '');
            setMetaTitle(draft.metaTitle || '');
            setMetaDescription(draft.metaDescription || '');
            setStatus(draft.status || 'draft');
            setPublishedAt(draft.publishedAt || '');
            setFeaturedImage(draft.featuredImage || '');
            setSlugManuallyEdited(true);
            setIsDirty(true);
          }
        } catch (e) {
          console.log('[ERROR] Failed to parse draft', e);
        }
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally runs once on mount/id change only
  }, [id]); // Intentional: only check once or when id changes

  // Auto-generate slug from title
  useEffect(() => {
    if (!slugManuallyEdited && title) {
      setSlug(generateSlug(title));
    }
  }, [title, slugManuallyEdited]);

  // Fetch categories
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const data = await blogService.getCategories();
        setCategories(data);
      } catch {
        // Non-critical — categories can be empty
      }
    };
    void fetchCategories();
  }, []);

  // Load existing post for editing
  useEffect(() => {
    if (!id) return;

    const fetchPost = async () => {
      try {
        const data = await blogService.getById(id);

        if (data) {
          setTitle(data.title);
          setSlug(data.slug);
          setContent(data.content);
          setExcerpt(data.excerpt ?? '');
          setCategoryId(data.category_id ?? '');
          setMetaTitle(data.meta_title ?? '');
          setMetaDescription(data.meta_description ?? '');
          setStatus(data.status as BlogPostStatus);
          setPublishedAt(data.published_at ?? '');
          setFeaturedImage(data.featured_image ?? '');
          setSlugManuallyEdited(true);
        }
      } catch (error: unknown) {
        if (import.meta.env.DEV) {
          console.log('[ERROR] Failed to load post:', error);
        }
        toast({ title: 'Failed to load post', variant: 'destructive' });
      }
    };

    void fetchPost();
  }, [id, toast]);

  const handleSave = useCallback(async (publishStatus?: BlogPostStatus) => {
    if (!user) return;
    if (!title.trim() || !content.trim()) {
      toast({ title: 'Title and content are required', variant: 'destructive' });
      return;
    }

    setSaving(true);
    const targetStatus = publishStatus || status;

    try {
      const postData = {
        title: title.trim(),
        slug: slug.trim(),
        content,
        status: targetStatus,
        published_at: targetStatus === 'published' && !publishedAt ? new Date().toISOString() : publishedAt || undefined,
        updated_by: user.id,
      };
      const clearable = {
        excerpt: excerpt.trim(),
        category_id: categoryId,
        meta_title: metaTitle.trim(),
        meta_description: metaDescription.trim(),
        featured_image: featuredImage,
      };

      if (isEditing && id) {
        // The update drops undefined keys, so an emptied field must be sent as
        // null or the stored value is never cleared.
        await blogService.update(id, {
          ...postData,
          excerpt: clearable.excerpt || null,
          category_id: clearable.category_id || null,
          meta_title: clearable.meta_title || null,
          meta_description: clearable.meta_description || null,
          featured_image: clearable.featured_image || null,
        });
        toast({ title: 'Post updated successfully' });
      } else {
        await blogService.create({
          ...postData,
          excerpt: clearable.excerpt || undefined,
          category_id: clearable.category_id || undefined,
          meta_title: clearable.meta_title || undefined,
          meta_description: clearable.meta_description || undefined,
          featured_image: clearable.featured_image || undefined,
          author_id: user.id,
        });
        toast({ title: 'Post created successfully' });
      }

      // Success: Clear draft and mark as clean
      localStorage.removeItem(`blog-draft-${id || 'new'}`);
      setIsDirty(false);

      navigate('/app/admin/blog');
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to save post:', error);
      }
      toast({ title: 'Failed to save post', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }, [user, title, slug, content, excerpt, categoryId, metaTitle, metaDescription, status, publishedAt, featuredImage, isEditing, id, navigate, toast]);

  return (
    <>
      <Helmet>
        <title>{isEditing ? 'Edit Post' : 'New Post'} — Blog Admin — Satset</title>
      </Helmet>

      <main className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Link to="/app/admin/blog">
              <Button variant="ghost" size="icon" aria-label="Back to admin">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <h1 className="text-2xl font-bold">
              {isEditing ? 'Edit Post' : 'New Post'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setShowPreview(!showPreview)}
            >
              <Eye className="h-4 w-4 mr-1" />
              {showPreview ? 'Editor' : 'Preview'}
            </Button>
            <Button
              variant="outline"
              onClick={() => handleSave('draft')}
              disabled={saving}
            >
              <Save className="h-4 w-4 mr-1" />
              Save Draft
            </Button>
            <Button
              onClick={() => handleSave('published')}
              disabled={saving}
            >
              <Send className="h-4 w-4 mr-1" />
              Publish
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main editor area */}
          <div className="lg:col-span-2 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                placeholder="Post title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                placeholder="post-url-slug"
                value={slug}
                onChange={(e) => { setSlug(e.target.value); setSlugManuallyEdited(true); }}
              />
            </div>

            {showPreview ? (
              <Card>
                <CardContent className="pt-6">
                  <BlogMarkdown content={content} />
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="content">Isi / Body Artikel</Label>
                <BlogWysiwygEditor
                  content={content}
                  onChange={setContent}
                  onWordCountChange={setWordCount}
                  placeholder="Mulai menulis konten blog yang menarik..."
                />
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Status & Action */}
            <Card className="shadow-xs border-none bg-muted/30">
              <CardHeader className="pb-3 px-4">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status & Publikasi</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 pb-4">
                <div className="space-y-2">
                  <Label htmlFor="status" className="text-xs">Status Post</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as BlogPostStatus)}>
                    <SelectTrigger className="h-9 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {status === 'scheduled' && (
                  <div className="space-y-2">
                    <Label htmlFor="publishedAt" className="text-xs">Jadwalkan Untuk (waktu lokal)</Label>
                    <Input
                      id="publishedAt"
                      type="datetime-local"
                      className="h-9 bg-background"
                      value={toLocalDateTimeInput(publishedAt)}
                      onChange={(e) => setPublishedAt(e.target.value ? new Date(e.target.value).toISOString() : '')}
                    />
                  </div>
                )}

                <Separator className="my-2 opacity-50" />

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-muted-foreground">Jumlah Kata</span>
                  <span className="text-sm font-semibold">{wordCount} kata</span>
                </div>
              </CardContent>
            </Card>

            {/* Categories */}
            <Card className="shadow-xs">
              <CardHeader className="pb-3 px-4">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Kategori</CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.length === 0 ? (
                      <div className="p-2 text-xs text-center text-muted-foreground italic">
                        Belum ada kategori
                      </div>
                    ) : (
                      categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            {/* Featured Image */}
            <Card className="shadow-xs">
              <CardHeader className="pb-3 px-4">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Gambar Utama</CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <BlogFeaturedImage value={featuredImage} onChange={setFeaturedImage} />
              </CardContent>
            </Card>

            {/* Excerpt */}
            <Card className="shadow-xs">
              <CardHeader className="pb-3 px-4 flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ringkasan (Excerpt)</CardTitle>
                <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                  {excerpt.length}/300
                </span>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <Textarea
                  id="excerpt"
                  placeholder="Ringkasan singkat untuk post ini..."
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value.slice(0, 300))}
                  maxLength={300}
                  className="text-sm resize-none"
                  rows={4}
                />
              </CardContent>
            </Card>

            {/* SEO Settings */}
            <Card className="shadow-xs">
              <CardHeader className="pb-3 px-4">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">SEO & Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 pb-4">
                <div className="space-y-1.5">
                  <Label htmlFor="metaTitle" className="text-xs">Meta Title</Label>
                  <Input
                    id="metaTitle"
                    placeholder="Judul SEO kustom"
                    className="h-9"
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="metaDescription" className="text-xs">Meta Description</Label>
                    <span className="text-[10px] text-muted-foreground">{metaDescription.length}/160</span>
                  </div>
                  <Textarea
                    id="metaDescription"
                    placeholder="Deskripsi SEO kustom"
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value.slice(0, 160))}
                    maxLength={160}
                    className="text-sm resize-none"
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </>
  );
};

export default BlogEditor;
