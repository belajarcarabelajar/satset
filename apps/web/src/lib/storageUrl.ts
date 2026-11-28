export function toMediaUrl(url: string | null | undefined): string {
    if (!url) return '';
    // Map legacy /storage/v1/ object URLs (media.belajarcarabelajar.com or api.belajarcarabelajar.com)
    // to the Cloudflare Pages storage route (/api/storage/...)
    const cleanUrl = url.replace(
        /^https?:\/\/(?:media|api)\.belajarcarabelajar\.com\/storage\/v1\/object\/public\//,
        '/api/storage/'
    );
    if (cleanUrl.startsWith('/api/storage/') && !cleanUrl.includes('?v=')) {
        return `${cleanUrl}?v=2`;
    }
    return cleanUrl;
}

