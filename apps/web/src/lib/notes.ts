export interface Note {
  id: string;
  title: string;
  content: string;
  contentLoaded?: boolean;
  timestamp: number;
  pinned: boolean;
  labels?: string[];       // User-defined label strings (variable length)
  archived?: boolean;
  encrypted?: boolean;     // True when note content is AES-GCM encrypted
  encryption_version?: string;
}

export const getFormattedDate = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const getStats = (text: string) => {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const characters = text.length;
  const sentences = text.trim() ? text.split(/[.!?]+\s/).filter(Boolean).length : 0;
  
  return { words, characters, sentences };
};
