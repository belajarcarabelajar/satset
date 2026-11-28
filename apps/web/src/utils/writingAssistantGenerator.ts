import { invokeAIContent, MIN_CONTENT_LENGTH, type AIContentOptions } from '@/utils/aiContentUtils';

/**
 * Selection metadata for Smart Highlight feature.
 * Tracks the position of the highlighted text within the full note content.
 */
export interface SelectionMeta {
    /** Character offset where the selection starts in the full content */
    startOffset: number;
    /** Character offset where the selection ends in the full content */
    endOffset: number;
}

/**
 * Options for the writing assistant generator with Smart Highlight support.
 */
export interface WritingAssistantOptions {
    /** The full content of the note (always required for splice-back) */
    fullContent: string;
    /** The highlighted/selected text. If empty/null, fullContent is processed. */
    selectedText?: string | null;
    /** Position metadata for the selection within fullContent */
    selectionMeta?: SelectionMeta | null;
}

/**
 * Result from the writing assistant including splice-back info.
 */
export interface WritingAssistantResult {
    /** The improved text (either full rewrite or partial improvement) */
    improvedText: string;
    /** Whether the result is a partial replacement (Smart Highlight) */
    isPartial: boolean;
    /** The full merged content (partial spliced back, or full rewrite) */
    mergedContent: string;
}

/**
 * Generate improved writing using the AI writing assistant.
 *
 * Supports Smart Highlight: if selectedText is provided, only that portion
 * is sent to the AI for processing. The result is then spliced back into
 * the full content at the correct position using selectionMeta offsets.
 *
 * Backward compatible: still accepts a plain string for legacy callers.
 *
 * @param contentOrOptions - Either a plain string (legacy) or WritingAssistantOptions
 * @returns WritingAssistantResult (new) or plain string (legacy)
 */
export const generateWritingAssistant = async (
    contentOrOptions: string | WritingAssistantOptions
): Promise<string | WritingAssistantResult> => {
    // Backward compatibility: if called with a string, use legacy behavior
    if (typeof contentOrOptions === 'string') {
        return generateLegacy(contentOrOptions);
    }

    const { fullContent, selectedText, selectionMeta } = contentOrOptions;
    const hasSelection = !!(selectedText && selectedText.trim().length > 0 && selectionMeta);

    // Determine what content to send to AI
    const contentToProcess = hasSelection ? selectedText! : fullContent;

    if (!contentToProcess || contentToProcess.length < MIN_CONTENT_LENGTH) {
        throw new Error("Konten terlalu pendek untuk disempurnakan.");
    }

    // Validate selection bounds if partial
    if (hasSelection && selectionMeta) {
        if (selectionMeta.startOffset < 0 || selectionMeta.endOffset > fullContent.length) {
            throw new Error("Posisi seleksi tidak valid. Silakan coba highlight ulang.");
        }
        if (selectionMeta.startOffset >= selectionMeta.endOffset) {
            throw new Error("Seleksi kosong. Silakan highlight teks yang ingin disempurnakan.");
        }
    }

    const options: AIContentOptions = {
        isPartialSelection: hasSelection,
    };

    const response = await invokeAIContent<string>(contentToProcess, 'writing_assistant', options);

    if (!response) {
        throw new Error("Layanan AI tidak memberikan respon (timeout/network error). Silakan coba lagi.");
    }

    if (response.error) {
        if (response.error.isLimitExceeded) {
            throw new Error(response.error.error || "Batas penggunaan AI (Writing Assistant) bulanan telah tercapai.");
        }
        throw new Error(response.error.error || "Gagal menyempurnakan tulisan.");
    }

    const improvedText = response?.result;

    if (!improvedText || typeof improvedText !== 'string' || improvedText.trim() === '') {
        throw new Error("Gagal menyempurnakan tulisan.");
    }

    // If partial selection (Smart Highlight): splice improved text back into full content
    if (hasSelection && selectionMeta) {
        const before = fullContent.slice(0, selectionMeta.startOffset);
        const after = fullContent.slice(selectionMeta.endOffset);
        const mergedContent = before + improvedText + after;

        return {
            improvedText,
            isPartial: true,
            mergedContent,
        };
    }

    // Full content mode
    return {
        improvedText,
        isPartial: false,
        mergedContent: improvedText,
    };
};

/**
 * Legacy function signature for backward compatibility.
 * Used when generateWritingAssistant is called with a plain string argument.
 */
async function generateLegacy(content: string): Promise<string> {
    if (!content || content.length < MIN_CONTENT_LENGTH) {
        throw new Error("Konten terlalu pendek untuk disempurnakan.");
    }

    const response = await invokeAIContent<string>(content, 'writing_assistant');

    if (!response) {
        throw new Error("Layanan AI tidak memberikan respon (timeout/network error). Silakan coba lagi.");
    }

    if (response.error) {
        if (response.error.isLimitExceeded) {
            throw new Error(response.error.error || "Batas penggunaan AI (Writing Assistant) bulanan telah tercapai.");
        }
        throw new Error(response.error.error || "Gagal menyempurnakan tulisan.");
    }

    const data = response?.result;

    if (!data || typeof data !== 'string' || data.trim() === '') {
        throw new Error("Gagal menyempurnakan tulisan.");
    }

    return data;
}
