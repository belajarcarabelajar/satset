import { generateAIContent } from '@/utils/aiContentUtils';

export const generateTitle = async (content: string): Promise<string> => {
    return generateAIContent<string>(
        content,
        'title',
        {},
        'Untitled Note',
        "Batas penggunaan AI (Title) harian/bulanan telah tercapai.",
        "Gagal mendapatkan judul AI."
    );
};
