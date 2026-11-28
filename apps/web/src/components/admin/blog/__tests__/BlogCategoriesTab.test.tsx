import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BlogCategoriesTab } from '../BlogCategoriesTab';
import { blogService } from '@/services/BlogService';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

vi.mock('@/services/BlogService', () => ({
  blogService: {
    getCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
  },
}));

vi.mock('@/utils/blogUtils', () => ({
  generateSlug: (name: string) => name.toLowerCase().replace(/ /g, '-'),
}));

describe('BlogCategoriesTab Component Tests', () => {
  const sampleCategories = [
    {
      id: 'cat-1',
      name: 'Technology',
      slug: 'technology',
      description: 'Tech posts',
      sort_order: 1,
    },
    {
      id: 'cat-2',
      name: 'Productivity',
      slug: 'productivity',
      description: 'Productivity posts',
      sort_order: 2,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(blogService.getCategories).mockResolvedValue(sampleCategories);
  });

  it('renders categories loading state then table list', async () => {
    render(<BlogCategoriesTab />);

    // Loader/header should be shown
    expect(screen.getByText(/Manage Categories/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(blogService.getCategories).toHaveBeenCalled();
      expect(screen.getByText('Technology')).toBeInTheDocument();
      expect(screen.getByText('Productivity')).toBeInTheDocument();
    });
  });

  it('renders empty state when no categories exist', async () => {
    vi.mocked(blogService.getCategories).mockResolvedValue([]);
    render(<BlogCategoriesTab />);

    await waitFor(() => {
      expect(screen.getByText('No categories found.')).toBeInTheDocument();
    });
  });

  it('opens dialog to add a new category, validates input and saves it', async () => {
    vi.mocked(blogService.createCategory).mockResolvedValue({} as never);
    render(<BlogCategoriesTab />);

    await waitFor(() => {
      expect(screen.getByText('Technology')).toBeInTheDocument();
    });

    // Click Add Category button
    fireEvent.click(screen.getByRole('button', { name: /Add Category/i }));

    // Dialog should open
    expect(screen.getAllByText('Add Category').length).toBeGreaterThan(0);

    // Click Save Category with blank name (should trigger validation toast)
    fireEvent.click(screen.getByRole('button', { name: /Save Category/i }));
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Name is required' }));

    // Input Name and Description
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Health & Fitness' } });
    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: 'Healthy lifestyle tips' } });

    // Click Save
    fireEvent.click(screen.getByRole('button', { name: /Save Category/i }));

    await waitFor(() => {
      expect(blogService.createCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Health & Fitness',
          slug: 'health-&-fitness',
          description: 'Healthy lifestyle tips',
          sort_order: 2, // length of sampleCategories
        })
      );
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Category created' }));
    });
  });

  it('opens dialog to edit an existing category and saves updates', async () => {
    vi.mocked(blogService.updateCategory).mockResolvedValue({} as never);
    render(<BlogCategoriesTab />);

    await waitFor(() => {
      expect(screen.getByText('Technology')).toBeInTheDocument();
    });

    // Edit button for Technology (first action button group)
    const editBtns = screen.getAllByRole('button').filter(btn => {
      const svg = btn.querySelector('svg');
      if (!svg) return false;
      const isDelete = svg.classList.contains('text-destructive') || svg.className.toString().includes('trash') || svg.className.toString().includes('destructive');
      return !isDelete && !btn.textContent?.includes('Add Category');
    });
    expect(editBtns.length).toBeGreaterThan(0);

    fireEvent.click(editBtns[0]);

    // Dialog should open with "Edit Category"
    expect(screen.getByText('Edit Category')).toBeInTheDocument();
    expect(screen.getByLabelText(/Name/i)).toHaveValue('Technology');

    // Change description and Save
    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: 'Updated tech posts description' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Category/i }));

    await waitFor(() => {
      expect(blogService.updateCategory).toHaveBeenCalledWith(
        'cat-1',
        expect.objectContaining({
          id: 'cat-1',
          name: 'Technology',
          slug: 'technology',
          description: 'Updated tech posts description',
          sort_order: 1,
        })
      );
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Category updated' }));
    });
  });

  it('deletes category after confirmation', async () => {
    vi.mocked(blogService.deleteCategory).mockResolvedValue({} as never);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<BlogCategoriesTab />);

    await waitFor(() => {
      expect(screen.getByText('Technology')).toBeInTheDocument();
    });

    // Click Trash button for Technology (first row)
    const deleteBtns = screen.getAllByRole('button').filter(btn => {
      const svg = btn.querySelector('svg');
      if (!svg) return false;
      return svg.classList.contains('text-destructive') || svg.className.toString().includes('trash') || svg.className.toString().includes('destructive');
    });
    expect(deleteBtns.length).toBeGreaterThan(0);

    fireEvent.click(deleteBtns[0]);

    expect(confirmSpy).toHaveBeenCalledWith('Are you sure you want to delete this category? This might affect posts using it.');

    await waitFor(() => {
      expect(blogService.deleteCategory).toHaveBeenCalledWith('cat-1');
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Category deleted' }));
    });

    confirmSpy.mockRestore();
  });
});
