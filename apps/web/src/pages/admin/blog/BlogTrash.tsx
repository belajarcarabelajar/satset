import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { blogService } from '@/services/BlogService';
import type { BlogPost } from '@/types/blog';
import { formatBlogDate } from '@/utils/blogUtils';
import { useToast } from '@/hooks/use-toast';

const BlogTrash = () => {
  const { toast } = useToast();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTrashedPosts = useCallback(async () => {
    setLoading(true);
    try {
      const result = await blogService.listAll({
        includeDeleted: true,
        pageSize: 50,
      });
      setPosts(result.data);
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to fetch trashed posts:', error);
      }
      toast({ title: 'Failed to load trash', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchTrashedPosts();
  }, [fetchTrashedPosts]);

  const handleRestore = async (id: string) => {
    try {
      await blogService.restore(id);
      toast({ title: 'Post restored successfully' });
      void fetchTrashedPosts();
    } catch {
      toast({ title: 'Failed to restore post', variant: 'destructive' });
    }
  };

  const handlePermanentDelete = async (id: string) => {
    try {
      await blogService.deletePermanent(id);
      toast({ title: 'Post deleted permanently' });
      void fetchTrashedPosts();
    } catch {
      toast({ title: 'Failed to delete post permanently', variant: 'destructive' });
    }
  };

  return (
    <>
      <Helmet>
        <title>Trash — Blog Admin — Satset</title>
      </Helmet>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/app/admin/blog">
            <Button variant="ghost" size="icon" aria-label="Back to admin">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">Trash</h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Deleted Posts</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
              </div>
            ) : posts.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>Trash is empty</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Deleted</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {posts.map((post) => (
                    <TableRow key={post.id}>
                      <TableCell className="font-medium max-w-[400px] truncate">
                        {post.title}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {post.deleted_at ? formatBlogDate(post.deleted_at) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRestore(post.id)}
                            className="h-8"
                          >
                            <RotateCcw className="h-4 w-4 mr-1" />
                            Restore
                          </Button>

                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="destructive"
                                size="sm"
                                className="h-8"
                              >
                                <Trash2 className="h-4 w-4 mr-1" />
                                Delete
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Hapus Permanen?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Tindakan ini tidak dapat dibatalkan. Post "{post.title}" akan dihapus selamanya dari database.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Batal</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handlePermanentDelete(post.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Hapus Selamanya
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
};

export default BlogTrash;
