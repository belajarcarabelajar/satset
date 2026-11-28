/**
 * @file BlogCategoriesTab.tsx
 * @description Admin panel tab for managing blog categories.  Provides a table
 * view with create, edit, and delete actions backed by `BlogService`.  Slugs are
 * auto-generated from the category name when left blank.
 *
 * Key exports:
 * - `BlogCategoriesTab` — admin tab component (no external props)
 *
 * Related modules:
 * - `@/services/BlogService` — CRUD operations for blog categories
 * - `@/types/blog` — `BlogCategory` type definition
 * - `@/utils/blogUtils` — `generateSlug` utility
 */

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Edit, Trash2, Loader2 } from 'lucide-react';
import { blogService } from '@/services/BlogService';
import type { BlogCategory } from '@/types/blog';
import { useToast } from '@/hooks/use-toast';
import { generateSlug } from '@/utils/blogUtils';

/**
 * Admin tab for viewing and managing blog categories.
 *
 * Fetches all categories from `BlogService.getCategories()` on mount.
 * Opens a modal dialog for create and edit operations.  Delete requires
 * a second confirmation click via a two-stage inline UI.
 */
export function BlogCategoriesTab() {
    const { toast } = useToast();
    const [categories, setCategories] = useState<BlogCategory[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingCategory, setEditingCategory] = useState<Partial<BlogCategory> | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    const fetchCategories = useCallback(async () => {
        setLoading(true);
        try {
            const data = await blogService.getCategories();
            setCategories(data);
        } catch (error) {
            console.log('[ERROR] Failed to fetch categories:', error);
            toast({ title: 'Failed to load categories', variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        void fetchCategories();
    }, [fetchCategories]);

    const handleOpenDialog = (category?: BlogCategory) => {
        if (category) {
            setEditingCategory(category);
        } else {
            setEditingCategory({ name: '', slug: '', description: '', sort_order: categories.length });
        }
        setIsDialogOpen(true);
    };

    const handleSave = async () => {
        if (!editingCategory?.name?.trim()) {
            toast({ title: 'Name is required', variant: 'destructive' });
            return;
        }

        setSaving(true);
        try {
            const slug = editingCategory.slug || generateSlug(editingCategory.name);
            const data = { ...editingCategory, slug };

            if (editingCategory.id) {
                await blogService.updateCategory(editingCategory.id, data);
                toast({ title: 'Category updated' });
            } else {
                await blogService.createCategory(data);
                toast({ title: 'Category created' });
            }
            setIsDialogOpen(false);
            void fetchCategories();
        } catch (error) {
            console.log('[ERROR] Failed to save category:', error);
            toast({ title: 'Failed to save category', variant: 'destructive' });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this category? This might affect posts using it.')) {
            return;
        }

        try {
            await blogService.deleteCategory(id);
            toast({ title: 'Category deleted' });
            void fetchCategories();
        } catch (error) {
            console.log('[ERROR] Failed to delete category:', error);
            toast({ title: 'Failed to delete category. It might be in use.', variant: 'destructive' });
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h2 className="text-lg font-semibold">Manage Categories</h2>
                <Button onClick={() => handleOpenDialog()} size="sm">
                    <Plus className="h-4 w-4 mr-1" />
                    Add Category
                </Button>
            </div>

            {loading ? (
                <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
            ) : categories.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground border rounded-lg bg-muted/50">
                    No categories found.
                </div>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Slug</TableHead>
                            <TableHead>Order</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {categories.map((cat) => (
                            <TableRow key={cat.id}>
                                <TableCell className="font-medium">{cat.name}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{cat.slug}</TableCell>
                                <TableCell>{cat.sort_order}</TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-1">
                                        <Button variant="ghost" size="icon" onClick={() => handleOpenDialog(cat)}>
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="icon" onClick={() => handleDelete(cat.id)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingCategory?.id ? 'Edit Category' : 'Add Category'}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">Name</Label>
                            <Input
                                id="name"
                                value={editingCategory?.name || ''}
                                onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                                placeholder="Category name"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="cat-slug">Slug (Optional)</Label>
                            <Input
                                id="cat-slug"
                                value={editingCategory?.slug || ''}
                                onChange={(e) => setEditingCategory({ ...editingCategory, slug: e.target.value })}
                                placeholder="category-slug"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="desc">Description</Label>
                            <Textarea
                                id="desc"
                                value={editingCategory?.description || ''}
                                onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                                placeholder="What is this category about?"
                                rows={3}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="order">Sort Order</Label>
                            <Input
                                id="order"
                                type="number"
                                value={editingCategory?.sort_order ?? 0}
                                onChange={(e) => setEditingCategory({ ...editingCategory, sort_order: parseInt(e.target.value) || 0 })}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave} disabled={saving}>
                            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Save Category
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
