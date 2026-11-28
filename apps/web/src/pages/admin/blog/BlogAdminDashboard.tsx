import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ArrowLeft, Plus, Edit, Trash2, FileText, Clock, CheckCircle, Search, Settings2, ExternalLink } from 'lucide-react';
import { blogService } from '@/services/BlogService';
import type { BlogPost } from '@/types/blog';
import { formatBlogDate } from '@/utils/blogUtils';
import { useToast } from '@/hooks/use-toast';
import { BlogCategoriesTab } from '@/components/admin/blog/BlogCategoriesTab';
import { ColumnSettingsModal } from '@/components/admin/blog/ColumnSettingsModal';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'draft', label: 'Drafts' },
  { value: 'published', label: 'Published' },
  { value: 'scheduled', label: 'Scheduled' },
];

function getStatusBadge(status: string) {
  switch (status) {
    case 'published':
      return <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"><CheckCircle className="h-3 w-3 mr-1" />Published</Badge>;
    case 'scheduled':
      return <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"><Clock className="h-3 w-3 mr-1" />Scheduled</Badge>;
    default:
      return <Badge variant="secondary"><FileText className="h-3 w-3 mr-1" />Draft</Badge>;
  }
}

const BlogAdminDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'posts' | 'categories'>('posts');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updated_at_desc');
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem('blog_admin_columns');
    return saved ? JSON.parse(saved) : ['title', 'status', 'category', 'updated', 'word_count'];
  });
  const [isColumnModalOpen, setIsColumnModalOpen] = useState(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const result = await blogService.listAll({
        status: statusFilter === 'all' ? undefined : statusFilter,
        page: currentPage,
        pageSize: 20,
        search: searchQuery || undefined,
        sortBy: sortBy,
      });
      setPosts(result.data);
      setTotalCount(result.count);
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to fetch admin posts:', error);
      }
      toast({ title: 'Failed to load posts', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, currentPage, searchQuery, sortBy, toast]);

  useEffect(() => {
    localStorage.setItem('blog_admin_columns', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  const handleSoftDelete = async (id: string) => {
    try {
      await blogService.softDelete(id);
      toast({ title: 'Post moved to trash' });
      void fetchPosts();
    } catch {
      toast({ title: 'Failed to delete post', variant: 'destructive' });
    }
  };

  return (
    <>
      <Helmet>
        <title>Blog Admin — Satset</title>
      </Helmet>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header Section */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Link to="/app">
              <Button variant="ghost" size="icon" aria-label="Back to app">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <h1 className="text-2xl font-bold text-foreground">Blog Admin</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/app/admin/blog/trash">
              <Button variant="outline" size="sm" className="h-9">
                <Trash2 className="h-4 w-4 mr-1" />
                Trash
              </Button>
            </Link>
            <Button onClick={() => navigate('/app/admin/blog/new')} className="h-9">
              <Plus className="h-4 w-4 mr-1" />
              New Post
            </Button>
          </div>
        </div>

        {/* Navigation & Controls Section */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex gap-1 bg-muted/60 p-1 rounded-lg w-fit">
            <button
              onClick={() => setActiveTab('posts')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === 'posts' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
            >
              Posts
            </button>
            <button
              onClick={() => setActiveTab('categories')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === 'categories' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
            >
              Categories
            </button>
          </div>

          {activeTab === 'posts' && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-[300px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari post..."
                  className="pl-9 h-9"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                />
              </div>
              <Button variant="outline" size="sm" className="h-9 shrink-0" onClick={() => setIsColumnModalOpen(true)}>
                <Settings2 className="h-4 w-4 mr-1" />
                Kolom
              </Button>
            </div>
          )}
        </div>

        {activeTab === 'categories' ? (
          <Card>
            <CardContent className="pt-6">
              <BlogCategoriesTab />
            </CardContent>
          </Card>
        ) : (
          <Card className="border shadow-xs overflow-hidden">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                    Daftar Post ({totalCount})
                  </CardTitle>
                  <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setCurrentPage(1); }}>
                    <SelectTrigger className="w-[130px] h-8 text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="text-xs">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground text-nowrap">Urutkan:</span>
                  <Select value={sortBy} onValueChange={(v) => { setSortBy(v); setCurrentPage(1); }}>
                    <SelectTrigger className="w-[180px] h-8 text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="published_at_desc" className="text-xs">Waktu Publikasi (Terbaru)</SelectItem>
                      <SelectItem value="published_at_asc" className="text-xs">Waktu Publikasi (Terlama)</SelectItem>
                      <SelectItem value="created_at_desc" className="text-xs">Waktu Dibuat (Terbaru)</SelectItem>
                      <SelectItem value="created_at_asc" className="text-xs">Waktu Dibuat (Terlama)</SelectItem>
                      <SelectItem value="title_asc" className="text-xs">Judul (A-Z)</SelectItem>
                      <SelectItem value="title_desc" className="text-xs">Judul (Z-A)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                </div>
              ) : posts.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground flex flex-col items-center gap-2">
                  <FileText className="h-12 w-12 opacity-20" />
                  <p>Tidak ada post ditemukan.</p>
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader className="bg-muted/10">
                      <TableRow className="hover:bg-transparent">
                        {visibleColumns.includes('title') && <TableHead className="font-semibold text-foreground">Judul</TableHead>}
                        {visibleColumns.includes('status') && <TableHead className="font-semibold text-foreground">Status</TableHead>}
                        {visibleColumns.includes('category') && <TableHead className="font-semibold text-center text-foreground">Kategori</TableHead>}
                        {visibleColumns.includes('word_count') && <TableHead className="font-semibold text-center text-foreground">Jumlah Kata</TableHead>}
                        {visibleColumns.includes('updated') && <TableHead className="font-semibold text-foreground">Waktu Publikasi</TableHead>}
                        <TableHead className="text-right font-semibold text-foreground">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {posts.map((post) => (
                        <TableRow key={post.id} className="hover:bg-muted/5">
                          {visibleColumns.includes('title') && (
                            <TableCell className="font-medium max-w-[400px] py-4 group">
                              <span className="block truncate">{post.title}</span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] text-muted-foreground truncate max-w-[300px]">
                                  {window.location.origin}/blog/{post.slug}
                                </span>
                                <a
                                  href={`/blog/${post.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-muted-foreground hover:text-primary transition-colors inline-flex opacity-0 group-hover:opacity-100 focus:opacity-100"
                                  title="Buka di tab baru"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </TableCell>
                          )}
                          {visibleColumns.includes('status') && (
                            <TableCell className="py-4">{getStatusBadge(post.status)}</TableCell>
                          )}
                          {visibleColumns.includes('category') && (
                            <TableCell className="text-sm text-muted-foreground text-center py-4">
                              {post.blog_categories?.name ?? '—'}
                            </TableCell>
                          )}
                          {visibleColumns.includes('word_count') && (
                            <TableCell className="text-sm text-center py-4">
                              {post.content ? post.content.trim().split(/\s+/).length : 0}
                            </TableCell>
                          )}
                          {visibleColumns.includes('updated') && (
                            <TableCell className="text-sm text-muted-foreground py-4">
                              {formatBlogDate(post.published_at || post.updated_at)}
                            </TableCell>
                          )}
                          <TableCell className="text-right py-4">
                            <div className="flex items-center justify-end gap-1">
                              <a
                                href={`/blog/${post.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:bg-muted text-muted-foreground hover:text-primary h-8 w-8"
                                title="View published post"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 hover:text-primary hover:bg-primary/5"
                                onClick={() => navigate(`/app/admin/blog/edit/${post.id}`)}
                                title="Edit post"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 hover:text-destructive hover:bg-destructive/5"
                                onClick={() => handleSoftDelete(post.id)}
                                title="Hapus ke Trash"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  {totalCount > 20 && (
                    <div className="flex items-center justify-between px-6 py-4 border-t bg-muted/5">
                      <p className="text-sm text-muted-foreground">
                        Menampilkan {posts.length} dari {totalCount} post
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage <= 1}
                          onClick={() => setCurrentPage((p) => p - 1)}
                        >
                          Previous
                        </Button>
                        <div className="flex items-center justify-center min-w-[32px] font-medium text-sm">
                          {currentPage}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage >= Math.ceil(totalCount / 20)}
                          onClick={() => setCurrentPage((p) => p + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </main>

      <ColumnSettingsModal
        open={isColumnModalOpen}
        onOpenChange={setIsColumnModalOpen}
        visibleColumns={visibleColumns}
        onChange={setVisibleColumns}
      />
    </>
  );
};

export default BlogAdminDashboard;
