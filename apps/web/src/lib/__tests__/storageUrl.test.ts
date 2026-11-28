import { describe, it, expect } from 'vitest';
import { toMediaUrl } from '../storageUrl';

describe('toMediaUrl', () => {
    it('remaps api.belajarcarabelajar.com storage URLs to /api/storage/ with cache-buster', () => {
        const input = 'https://api.belajarcarabelajar.com/storage/v1/object/public/avatars/user-id/photo.webp';
        expect(toMediaUrl(input)).toBe('/api/storage/avatars/user-id/photo.webp?v=2');
    });

    it('remaps media.belajarcarabelajar.com storage URLs to /api/storage/ with cache-buster', () => {
        const input = 'https://media.belajarcarabelajar.com/storage/v1/object/public/blog-images/covers/post.png';
        expect(toMediaUrl(input)).toBe('/api/storage/blog-images/covers/post.png?v=2');
    });

    it('appends cache-buster to relative storage URLs if not already present', () => {
        const relative = '/api/storage/blog-images/covers/post.png';
        expect(toMediaUrl(relative)).toBe('/api/storage/blog-images/covers/post.png?v=2');

        const external = 'https://lh3.googleusercontent.com/a/ACg8ocI_avatar';
        expect(toMediaUrl(external)).toBe(external);
    });

    it('returns an empty string when given null, undefined, or empty string', () => {
        expect(toMediaUrl('')).toBe('');
        expect(toMediaUrl(null)).toBe('');
        expect(toMediaUrl(undefined)).toBe('');
    });
});

