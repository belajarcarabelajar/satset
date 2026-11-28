/**
 * @file ImportButton.tsx
 * @description Toolbar button that opens a file picker for importing document
 * files into the current note. Supported formats: .txt, .md, .csv, .json,
 * .xml, .html, .pdf, .ppt(x), .doc(x), .xlsx.
 *
 * File processing is delegated to {@link processFile} from `@/lib/fileImport`.
 * The extracted content and filename are forwarded via `onImportFile`.
 * Keyboard shortcut: Ctrl+I (wired externally by the parent toolbar).
 *
 * @module components/note-editor
 */

import { Upload, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { processFile } from '@/lib/fileImport';

/** Props for the {@link ImportButton} component. */
interface ImportButtonProps {
  /**
   * Called with the extracted text content and the original filename after a
   * file has been successfully parsed.
   */
  onImportFile: (content: string, filename: string) => void;
}

/**
 * ImportButton renders a toolbar icon button that triggers a hidden file
 * input. After a file is selected it is parsed by {@link processFile} and
 * the resulting content is forwarded to the parent via `onImportFile`.
 * A spinner replaces the icon while the file is being processed.
 */
const ImportButton = ({ onImportFile }: ImportButtonProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      const result = await processFile(file);
      onImportFile(result.content, result.filename);
      toast.success(`"${result.filename}" imported successfully.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read file.';
      toast.error(message);
    } finally {
      setIsProcessing(false);
      event.target.value = '';
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <>
      <button
        data-tour="import"
        onClick={handleClick}
        disabled={isProcessing}
        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded disabled:opacity-50"
        title="Import file (Ctrl+I)"
        aria-label="Import file"
      >
        {isProcessing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <Upload className="h-5 w-5" />
        )}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileImport}
        className="hidden"
        id="file-input"
      />
    </>
  );
};

export default ImportButton;
