// Dynamic imports are used inline to prevent bundling heavy libraries in the main chunk

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_SIZE_LABEL = '10MB';

interface FileImportResult {
  content: string;
  filename: string;
}

interface FileImportError {
  message: string;
}

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.substring(idx).toLowerCase() : '';
}

function validateFile(file: File): FileImportError | null {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { message: `File is too large. Maximum size is ${MAX_FILE_SIZE_LABEL}.` };
  }
  if (file.size === 0) {
    return { message: 'The file is empty.' };
  }
  return null;
}

function isValidTextContent(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return false;
  const nullBytes = (trimmed.match(/\0/g) || []).length;
  if (nullBytes > trimmed.length * 0.01) return false;
  return true;
}

async function readPdf(file: File): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist');
  const pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker.default;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .filter((item: unknown): item is { str: string } => typeof item === 'object' && item !== null && 'str' in item)
      .map((item) => item.str)
      .join(' ');
    fullText += pageText + '\n\n';
  }

  return fullText.trim();
}

const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_UNCOMPRESSED_LABEL = '50MB';

type LoadedZip = import('jszip');

// A small archive can expand to gigabytes (zip bomb), so the sizes declared in
// the central directory are checked before any entry is decompressed.
async function loadZipWithinLimit(file: File): Promise<LoadedZip> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    const data = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    total += data?.uncompressedSize ?? 0;
  }
  if (total > MAX_UNCOMPRESSED_BYTES) {
    throw new Error(`File is too large when uncompressed. Maximum is ${MAX_UNCOMPRESSED_LABEL}.`);
  }
  return zip;
}

async function readPowerPoint(file: File): Promise<string> {
  const zip = await loadZipWithinLimit(file);
  let fullText = '';

  const slideFiles = Object.keys(zip.files).filter(
    (filename) => filename.startsWith('ppt/slides/slide') && filename.endsWith('.xml')
  );

  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || '0');
    const numB = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || '0');
    return numA - numB;
  });

  for (const slideFile of slideFiles) {
    const content = await zip.file(slideFile)?.async('text');
    if (content) {
      const textMatches = content.match(/<a:t>([^<]+)<\/a:t>/g);
      if (textMatches) {
        const slideText = textMatches
          .map((match) => match.replace(/<\/?a:t>/g, ''))
          .join(' ');
        fullText += slideText + '\n\n';
      }
    }
  }

  return fullText.trim();
}

async function readExcel(file: File): Promise<string> {
  const zip = await loadZipWithinLimit(file);

  const sharedStringsFile = zip.file('xl/sharedStrings.xml');
  const sharedStrings: string[] = [];
  if (sharedStringsFile) {
    const ssContent = await sharedStringsFile.async('text');
    const matches = ssContent.match(/<t[^>]*>([^<]*)<\/t>/g);
    if (matches) {
      for (const match of matches) {
        sharedStrings.push(match.replace(/<\/?t[^>]*>/g, ''));
      }
    }
  }

  const sheetFiles = Object.keys(zip.files).filter(
    (name) => name.startsWith('xl/worksheets/sheet') && name.endsWith('.xml')
  );

  sheetFiles.sort((a, b) => {
    const numA = parseInt(a.match(/sheet(\d+)\.xml/)?.[1] || '0');
    const numB = parseInt(b.match(/sheet(\d+)\.xml/)?.[1] || '0');
    return numA - numB;
  });

  let fullText = '';

  for (const sheetFile of sheetFiles) {
    const content = await zip.file(sheetFile)?.async('text');
    if (!content) continue;

    const rows = content.match(/<row[^>]*>[\s\S]*?<\/row>/g);
    if (!rows) continue;

    for (const row of rows) {
      const cells = row.match(/<c[^>]*>[\s\S]*?<\/c>/g);
      if (!cells) continue;

      const cellValues: string[] = [];
      for (const cell of cells) {
        const isSharedString = /t="s"/.test(cell);
        const valueMatch = cell.match(/<v>([^<]*)<\/v>/);
        if (valueMatch) {
          if (isSharedString) {
            const idx = parseInt(valueMatch[1]);
            cellValues.push(sharedStrings[idx] || '');
          } else {
            cellValues.push(valueMatch[1]);
          }
        }
      }
      if (cellValues.length > 0) {
        fullText += cellValues.join('\t') + '\n';
      }
    }
    fullText += '\n';
  }

  return fullText.trim();
}

function isDocxFormat(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, 4);
  return bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04;
}

async function readWordDocument(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();

  if (!isDocxFormat(arrayBuffer)) {
    throw new Error(
      'Legacy .doc format is not supported. Please save or convert the file to .docx and try again.'
    );
  }

  const mammoth = (await import('mammoth')).default;
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Failed to read file as text.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('An error occurred while reading the file.'));
    };
    reader.readAsText(file);
  });
}

async function readEml(file: File): Promise<string> {
  const PostalMime = (await import('postal-mime')).default;
  const parser = new PostalMime();
  const arrayBuffer = await file.arrayBuffer();
  
  // Need to decode as text first or pass ArrayBuffer directly if supported (postal-mime supports strings or buffers)
  // Converting ArrayBuffer to Uint8Array as postal-mime may prefer
  const email = await parser.parse(new Uint8Array(arrayBuffer));
  
  let result = '';
  if (email.subject) result += `Subject: ${email.subject}\n`;
  if (email.from) {
    result += `From: ${email.from.name ? email.from.name + ' ' : ''}<${email.from.address}>\n`;
  }
  if (email.date) result += `Date: ${new Date(email.date).toLocaleString()}\n`;
  result += '\n';
  
  if (email.text) {
    result += email.text;
  } else if (email.html) {
    // Only HTML is available. DOMParser builds an inert document: no script runs and no image loads.
    const doc = new DOMParser().parseFromString(email.html, 'text/html');
    doc.querySelectorAll('script, style').forEach((el) => el.remove());
    result += doc.body.textContent ?? '';
  }
  
  return result.trim();
}

export async function processFile(file: File): Promise<FileImportResult> {
  const validationError = validateFile(file);
  if (validationError) {
    throw new Error(validationError.message);
  }

  const ext = getExtension(file.name);
  let content: string;

  if (ext === '.pdf') {
    content = await readPdf(file);
  } else if (ext === '.ppt' || ext === '.pptx') {
    content = await readPowerPoint(file);
  } else if (ext === '.xlsx') {
    content = await readExcel(file);
  } else if (ext === '.doc' || ext === '.docx') {
    content = await readWordDocument(file);
  } else if (ext === '.eml') {
    content = await readEml(file);
  } else {
    content = await readTextFile(file);
  }

  if (!isValidTextContent(content)) {
    throw new Error('No readable text content found in this file.');
  }

  return { content, filename: file.name };
}
