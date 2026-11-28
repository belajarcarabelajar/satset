/**
 * @file ImageUploadButton.tsx
 * @description Toolbar button that opens a file picker limited to image
 * formats (JPEG, PNG, GIF, WebP, BMP), runs OCR via
 * {@link extractTextFromImage}, and passes the extracted text to the parent
 * via the `onTextExtracted` callback.
 *
 * Validation is performed by {@link validateImageFile} before processing
 * starts. The button is disabled and shows a spinner while OCR is in progress.
 *
 * @module components/note-editor
 */

import { useState, useCallback } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { validateImageFile, extractTextFromImage } from '@/utils/imageOCR';

/** Props for the {@link ImageUploadButton} component. */
interface ImageUploadButtonProps {
    /** Called with the OCR-extracted text after a successful image upload. */
    onTextExtracted: (text: string) => void;
}

/**
 * ImageUploadButton renders a toolbar icon button that triggers a detached
 * file input. On file selection the image is validated and processed with OCR;
 * the resulting text is forwarded via `onTextExtracted`.
 *
 * Uses `document.createElement('input')` (detached from DOM) for reliable
 * file picker triggering — this is consistent with how MobileToolbarDropdown
 * and TabletToolbarDropdown open file pickers.
 */
const ImageUploadButton = ({ onTextExtracted }: ImageUploadButtonProps) => {
    const [isProcessing, setIsProcessing] = useState(false);

    const handleClick = useCallback(() => {
        if (isProcessing) return;

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/jpeg,image/png,image/gif,image/webp,image/bmp';

        input.onchange = async (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (!file) return;

            const validationError = validateImageFile(file);
            if (validationError) {
                toast.error(validationError);
                return;
            }

            setIsProcessing(true);
            try {
                const text = await extractTextFromImage(file);
                onTextExtracted(text);
                toast.success(
                    `Teks berhasil diekstrak (${text.length} karakter)`
                );
            } catch (err) {
                const message =
                    err instanceof Error
                        ? err.message
                        : 'Gagal memproses gambar.';
                toast.error(message);
            } finally {
                setIsProcessing(false);
            }
        };

        input.click();
    }, [isProcessing, onTextExtracted]);

    return (
        <button
            data-tour="image-upload"
            onClick={handleClick}
            disabled={isProcessing}
            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded disabled:opacity-50"
            title="Upload gambar untuk ekstrak teks (OCR)"
            aria-label="Upload gambar untuk OCR"
        >
            {isProcessing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
                <ImagePlus className="h-5 w-5" />
            )}
        </button>
    );
};

export default ImageUploadButton;

