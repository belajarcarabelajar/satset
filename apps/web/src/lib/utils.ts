import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format a date as a relative time string (e.g., "5 menit lalu", "2 jam lalu", "Kemarin")
 * @param date - The date to format (ISO string or Date object)
 * @returns Relative time string in Indonesian
 * @note Uses approximations: 30 days/month, 365 days/year for simplicity and consistency
 */
export function formatRelativeTime(date: string | Date): string {
  const now = new Date();
  const past = typeof date === 'string' ? new Date(date) : date;
  const diffMs = now.getTime() - past.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) {
    return 'Baru saja';
  } else if (diffMinutes < 60) {
    return `${diffMinutes} menit lalu`;
  } else if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  } else if (diffDays === 1) {
    return 'Kemarin';
  } else if (diffDays < 7) {
    return `${diffDays} hari lalu`;
  } else if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} minggu lalu`;
  } else if (diffDays < 365) {
    // Approximation: 30 days per month for consistent UI display
    const months = Math.floor(diffDays / 30);
    return `${months} bulan lalu`;
  } else {
    // Approximation: 365 days per year (ignores leap years for simplicity)
    const years = Math.floor(diffDays / 365);
    return `${years} tahun lalu`;
  }
}
