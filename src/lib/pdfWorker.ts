import * as pdfjsLib from 'pdfjs-dist';
import type { PdfErrorInfo } from '../types/pdf';

// Configure PDF.js worker via Vite-resolved module URL so it works completely offline/locally
let workerInitialized = false;

export function ensurePdfWorker(): void {
  if (workerInitialized) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  workerInitialized = true;
}

export const MAX_PDF_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export async function validateAndReadPdfFile(
  file: File,
  maxBytes: number = MAX_PDF_FILE_SIZE_BYTES
): Promise<Uint8Array> {
  if (file.size === 0) {
    throw createPdfError(
      'CORRUPTED',
      'Empty file detected',
      `"${file.name}" is 0 bytes and contains no PDF data.`,
      'Select a valid PDF file that has been saved completely.'
    );
  }

  if (file.size > maxBytes) {
    throw createPdfError(
      'FILE_TOO_LARGE',
      'File exceeds supported size limit',
      `"${file.name}" (${formatBytes(file.size)}) exceeds the ${formatBytes(maxBytes)} browser processing limit.`,
      'Try splitting or compressing the document into smaller parts before editing.'
    );
  }

  const ext = file.name.toLowerCase().split('.').pop();
  const isPdfMime = file.type === 'application/pdf' || file.type === '' || ext === 'pdf';
  if (!isPdfMime) {
    throw createPdfError(
      'UNSUPPORTED_FORMAT',
      'Unsupported file format',
      `"${file.name}" does not appear to be a PDF document.`,
      'Upload a .pdf file, or use our JPG/PNG to PDF or Word to PDF converter.'
    );
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Verify %PDF- header within first 1024 bytes (per PDF spec)
  const headerSlice = bytes.slice(0, Math.min(1024, bytes.length));
  const headerStr = new TextDecoder('latin1').decode(headerSlice);
  if (!headerStr.includes('%PDF-')) {
    throw createPdfError(
      'INVALID_PDF',
      'Invalid PDF header',
      `"${file.name}" is missing a valid %PDF- file signature.`,
      'Verify that the file is not renamed from another format or partially downloaded.'
    );
  }

  return bytes;
}

export function createPdfError(
  code: PdfErrorInfo['code'],
  title: string,
  message: string,
  suggestion: string
): PdfErrorInfo {
  return { code, title, message, suggestion };
}

export function isPdfErrorInfo(err: unknown): err is PdfErrorInfo {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    'title' in err &&
    'message' in err &&
    'suggestion' in err
  );
}

export function classifyPdfError(err: unknown, fileName?: string): PdfErrorInfo {
  if (isPdfErrorInfo(err)) return err;

  const e = err as { name?: string; code?: number; message?: string } | null;
  const name = e?.name || '';
  const msg = e?.message || String(err);

  if (name === 'PasswordException') {
    if (e?.code === 2 || msg.toLowerCase().includes('incorrect')) {
      return createPdfError(
        'INCORRECT_PASSWORD',
        'Incorrect document password',
        'The password entered could not decrypt this PDF document.',
        'Double-check capitalization and try entering the authorized password again.'
      );
    }
    return createPdfError(
      'PASSWORD_REQUIRED',
      'Password-protected PDF',
      `${fileName ? `"${fileName}"` : 'This PDF'} is encrypted and requires a password to open.`,
      'Enter the authorized document password to unlock and preview the file locally.'
    );
  }

  if (name === 'InvalidPDFException' || msg.includes('Invalid PDF')) {
    return createPdfError(
      'CORRUPTED',
      'Damaged or unreadable PDF',
      `The PDF structure in ${fileName ? `"${fileName}"` : 'this document'} appears corrupted or truncated.`,
      'Try re-exporting the PDF from its original application or opening a backup copy.'
    );
  }

  if (msg.toLowerCase().includes('encrypted')) {
    return createPdfError(
      'PASSWORD_REQUIRED',
      'Encrypted PDF restrictions detected',
      'This PDF contains encryption restrictions that block direct stream modification.',
      'Use our Unlock PDF tool with your authorized password first, then edit the unlocked copy.'
    );
  }

  return createPdfError(
    'PROCESSING_ERROR',
    'PDF processing error',
    msg || 'An unexpected error occurred while reading or writing this PDF.',
    'Verify the document is intact and try again. Very complex PDFs can be split into smaller sections.'
  );
}

export function cloneBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes.slice(0));
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export { pdfjsLib };
