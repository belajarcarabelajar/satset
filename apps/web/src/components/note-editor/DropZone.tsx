/**
 * @file DropZone.tsx
 * @description Drag-and-drop wrapper component for the note editor.
 * Accepts document files (.txt, .md, .csv, .json, .xml, .html, .eml,
 * .pdf, .docx, .xlsx, .pptx) and images (JPG, PNG, GIF, WebP) dropped
 * anywhere over its children.
 *
 * Document files are processed via {@link processFile} from `@/lib/fileImport`
 * and the extracted text is forwarded through `onFileImport`. Image files are
 * read by Claude (after the photo consent) via {@link extractTextFromImage} and forwarded
 * through `onImageText` (or `onFileImport` as a fallback).
 *
 * A full-viewport overlay with a visual drop target is shown while dragging,
 * and a loading overlay is shown while processing. The component uses a
 * drag-counter to handle nested drag-enter/drag-leave events correctly.
 *
 * @module components/note-editor
 */

import { useState, useCallback, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { processFile } from '@/lib/fileImport';
import { isImageFile, validateImageFile, extractTextFromImage } from '@/utils/imageOCR';

/** Props for the {@link DropZone} component. */
interface DropZoneProps {
    /** Called with the extracted text content and original filename after a
     *  successful document-file drop. Also used as fallback for OCR results
     *  when `onImageText` is not provided. */
    onFileImport: (content: string, filename: string) => void;
    /** Optional dedicated handler for OCR-extracted text from image drops. */
    onImageText?: (text: string) => void;
    /** Whether dark mode is active; controls overlay colours. */
    isDarkMode: boolean;
    /** The editor content to wrap with drag-and-drop behaviour. */
    children: ReactNode;
}

/**
 * DropZone wraps its children in a drag-and-drop surface that accepts
 * documents and images. It shows a visual overlay during drag and a loading
 * spinner while the dropped file is being processed.
 */
const DropZone = ({ onFileImport, onImageText, isDarkMode, children }: DropZoneProps) => {
    const [isDragging, setIsDragging] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [processingLabel, setProcessingLabel] = useState('');
    const [_dragCounter, setDragCounter] = useState(0);

    const handleDragEnter = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();

        setDragCounter((prev) => prev + 1);

        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            setIsDragging(true);
        }
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();

        setDragCounter((prev) => {
            const newCounter = prev - 1;
            if (newCounter === 0) {
                setIsDragging(false);
            }
            return newCounter;
        });
    }, []);

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDrop = useCallback(
        async (e: React.DragEvent) => {
            e.preventDefault();
            e.stopPropagation();

            setIsDragging(false);
            setDragCounter(0);

            const files = e.dataTransfer.files;
            if (!files || files.length === 0) return;

            const file = files[0];

            if (isImageFile(file)) {
                const validationError = validateImageFile(file);
                if (validationError) {
                    toast.error(validationError);
                    return;
                }

                setIsProcessing(true);
                setProcessingLabel('Mengekstrak teks dari gambar...');

                try {
                    const text = await extractTextFromImage(file);
                    if (onImageText) {
                        onImageText(text);
                    } else {
                        onFileImport(text, 'image-ocr.txt');
                    }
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
                return;
            }

            if (files.length > 1) {
                toast.info(
                    'Multiple files detected. Only the first file will be imported.'
                );
            }

            setIsProcessing(true);
            setProcessingLabel('Membaca file...');

            try {
                const result = await processFile(file);
                onFileImport(result.content, result.filename);
                toast.success(`"${result.filename}" imported successfully.`);
            } catch (error) {
                const message =
                    error instanceof Error
                        ? error.message
                        : 'Failed to read file.';
                toast.error(message);
            } finally {
                setIsProcessing(false);
            }
        },
        [onFileImport, onImageText]
    );

    return (
        <div
            className="relative w-full h-full"
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
        >
            {children}

            {isDragging && (
                <div
                    className={cn(
                        'absolute inset-0 z-50 flex items-center justify-center',
                        'border-4 border-dashed rounded-lg',
                        'backdrop-blur-xs transition-all duration-200',
                        isDarkMode
                            ? 'bg-black/80 border-blue-400'
                            : 'bg-white/80 border-blue-500'
                    )}
                >
                    <div className="flex flex-col items-center gap-4 pointer-events-none">
                        <FileText
                            className={cn(
                                'w-16 h-16',
                                isDarkMode ? 'text-blue-400' : 'text-blue-500'
                            )}
                        />
                        <div className="text-center">
                            <p
                                className={cn(
                                    'text-xl font-semibold mb-2',
                                    isDarkMode
                                        ? 'text-blue-400'
                                        : 'text-blue-500'
                                )}
                            >
                                Lepaskan file di sini
                            </p>
                            <p
                                className={cn(
                                    'text-sm',
                                    isDarkMode
                                        ? 'text-gray-400'
                                        : 'text-gray-600'
                                )}
                            >
                                Dokumen: .txt, .md, .csv, .json, .xml, .html, .eml, .pdf, .docx, .xlsx, .pptx
                            </p>
                            <p
                                className={cn(
                                    'text-sm',
                                    isDarkMode
                                        ? 'text-gray-400'
                                        : 'text-gray-600'
                                )}
                            >
                                Gambar (OCR): JPG, PNG, GIF, WebP
                            </p>
                            <p
                                className={cn(
                                    'text-xs mt-1',
                                    isDarkMode
                                        ? 'text-gray-500'
                                        : 'text-gray-500'
                                )}
                            >
                                Maksimum 10MB
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {isProcessing && (
                <div
                    className={cn(
                        'absolute inset-0 z-50 flex items-center justify-center',
                        'backdrop-blur-xs transition-all duration-200',
                        isDarkMode ? 'bg-black/70' : 'bg-white/70'
                    )}
                >
                    <div className="flex flex-col items-center gap-3">
                        <Loader2
                            className={cn(
                                'w-10 h-10 animate-spin',
                                isDarkMode ? 'text-blue-400' : 'text-blue-500'
                            )}
                        />
                        <p
                            className={cn(
                                'text-sm font-medium',
                                isDarkMode ? 'text-gray-300' : 'text-gray-600'
                            )}
                        >
                            {processingLabel}
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DropZone;
