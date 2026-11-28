import { generateAIContent, MIN_CONTENT_LENGTH } from '@/utils/aiContentUtils';

const generateFallbackLabels = (content: string): string[] => {
    const stopwords = ["the", "and", "untitled", "with", "note", "ini", "itu", "catatan", "a", "an", "is", "are", "on", "in"];
    const words = content
        .toLowerCase()
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter((w) => w && !stopwords.includes(w));
    const freq: { [w: string]: number } = {};
    words.forEach((w) => (freq[w] = (freq[w] || 0) + 1));
    const sorted = Object.entries(freq).sort(([, a], [, b]) => b - a);
    const labels = sorted.slice(0, 2).map(([w]) => w[0].toUpperCase() + w.slice(1));
    if (labels.length < 2) labels.push("General");
    return labels.slice(0, 2);
};

export const generateLabels = async (content: string): Promise<string[]> => {
    if (!content || content.length < MIN_CONTENT_LENGTH) {
        return ["General", "Note"];
    }

    return generateAIContent<string[]>(
        content,
        'labels',
        {},
        generateFallbackLabels(content),
        "Batas penggunaan AI (Label) harian/bulanan telah tercapai.",
        "Gagal mendapatkan label AI."
    );
};
