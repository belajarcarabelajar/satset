export function rateLimitMessage(error: { message: string; code?: string; retryAfter?: number }): string | null {
  if (error.code !== 'rate_limited') return null;
  if (error.retryAfter !== undefined && error.retryAfter > 0) {
    return `Terlalu banyak percobaan. Coba lagi dalam ${String(Math.ceil(error.retryAfter / 60))} menit.`;
  }
  return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
}
