import { generateAIContent } from '@/utils/aiContentUtils';

export const generateSummary = async (content: string): Promise<string> => {
    return generateAIContent<string>(
        content,
        'summarizer',
        {},
        '', // empty string signals failure — caller should handle
        "Batas penggunaan AI (Summarizer) bulanan telah tercapai.",
        "Gagal mendapatkan ringkasan dari AI."
    );
};
