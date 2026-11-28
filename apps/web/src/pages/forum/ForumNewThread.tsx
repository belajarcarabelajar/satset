import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useToast } from '@/hooks/use-toast';
import AttachmentUploader, { type Attachment } from '@/components/forum/AttachmentUploader';

interface ForumCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  is_restricted: boolean;
}

interface UserProfile {
  forum_role: string;
}

const ForumNewThread = () => {
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();
  const { toast } = useToast();

  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [_userForumRole, _setUserForumRole] = useState<string>('member');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({
    category: '',
    title: '',
    content: '',
  });

  // Redirect if not logged in
  useEffect(() => {
    if (!user && !loading) {
      toast({
        title: 'Login diperlukan',
        description: 'Anda harus login untuk membuat thread baru',
        variant: 'destructive',
      });
      navigate('/auth');
    }
  }, [user, loading, navigate, toast]);

  // Fetch categories and user forum role
  const fetchData = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    try {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('forum_role')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;
      const profile = profileData as UserProfile;
      _setUserForumRole(profile.forum_role || 'member');

      const { data: categoriesData, error: categoriesError } = await supabase
        .from('forum_categories')
        .select('id, name, slug, icon, is_restricted')
        .order('sort_order');

      if (categoriesError) throw categoriesError;

      const isAdminOrMod = profile.forum_role === 'admin' || profile.forum_role === 'moderator';
      const filteredCategories = (categoriesData || []).filter(
        (cat: ForumCategory) => !cat.is_restricted || isAdminOrMod
      );

      setCategories(filteredCategories);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching data:', error);
      }
      toast({
        title: 'Gagal memuat data',
        description: 'Terjadi kesalahan saat mengambil data kategori',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const validateForm = (): boolean => {
    const newErrors = {
      category: '',
      title: '',
      content: '',
    };

    if (!selectedCategory) {
      newErrors.category = 'Pilih kategori untuk thread Anda';
    }

    if (title.trim().length < 5) {
      newErrors.title = 'Judul minimal 5 karakter';
    }

    if (content.trim().length < 20) {
      newErrors.content = 'Konten minimal 20 karakter';
    }

    setErrors(newErrors);
    return !newErrors.category && !newErrors.title && !newErrors.content;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) return;

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: newThread, error } = await supabase
        .from('forum_threads')
        .insert({
          category_id: selectedCategory,
          user_id: user.id,
          title: title.trim(),
          content: content.trim(),
          attachments: attachments.length > 0 ? (attachments as unknown as Record<string, unknown>[]) : [],
        })
        .select('id')
        .single();

      if (error) throw error;

      toast({
        title: 'Thread dibuat!',
        description: 'Thread Anda berhasil dipublikasikan',
      });

      // Redirect to the new thread
      navigate(`/app/community/forum/t/${newThread.id}`);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error creating thread:', error);
      }
      toast({
        title: 'Gagal membuat thread',
        description: 'Terjadi kesalahan saat membuat thread. Silakan coba lagi.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Buat Thread Baru — Satset Notetaking</title>
        <meta name="description" content="Buat diskusi baru di forum komunitas Satset" />
      </Helmet>

      <div className="container max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6">
          <Button
            onClick={() => navigate(-1)}
            variant="ghost"
            size="sm"
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Kembali
          </Button>
          <h1 className="text-3xl font-bold">Buat Thread Baru</h1>
          <p className="text-muted-foreground mt-2">
            Mulai diskusi baru dengan komunitas Satset
          </p>
        </div>

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle>Informasi Thread</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Category Selection */}
              <div className="space-y-2">
                <Label htmlFor="category">
                  Kategori <span className="text-destructive">*</span>
                </Label>
                <select
                  id="category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  disabled={isSubmitting}
                  className={`flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${errors.category ? 'border-destructive' : ''}`}
                >
                  <option value="">Pilih kategori</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.icon} {category.name}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="text-sm text-destructive">{errors.category}</p>
                )}
              </div>

              {/* Title Input */}
              <div className="space-y-2">
                <Label htmlFor="title">
                  Judul <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Tulis judul yang jelas dan deskriptif"
                  disabled={isSubmitting}
                  className={errors.title ? 'border-destructive' : ''}
                />
                {errors.title && (
                  <p className="text-sm text-destructive">{errors.title}</p>
                )}
              </div>

              {/* Content Textarea */}
              <div className="space-y-2">
                <Label htmlFor="content">
                  Konten <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Jelaskan topik diskusi Anda dengan detail..."
                  disabled={isSubmitting}
                  className={`min-h-[200px] ${errors.content ? 'border-destructive' : ''}`}
                />
                <div className="flex justify-between items-center">
                  <p className="text-xs text-muted-foreground">
                    {content.length} karakter (minimal 20)
                  </p>
                  {errors.content && (
                    <p className="text-sm text-destructive">{errors.content}</p>
                  )}
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <Label>Lampiran</Label>
                <AttachmentUploader
                  userId={user.id}
                  attachments={attachments}
                  onAttachmentsChange={setAttachments}
                  disabled={isSubmitting}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 justify-end">
                <Button
                  type="button"
                  onClick={() => navigate(-1)}
                  variant="ghost"
                  disabled={isSubmitting}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Buat Thread
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default ForumNewThread;
