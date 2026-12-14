import React, { useState } from 'react';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument, PageSizes, StandardFonts, rgb } from 'pdf-lib';
import {
  FileText,
  Table,
  Download,
  LockOpen,
  AlertTriangle,
  FileCode2,
} from 'lucide-react';
import { analyzePdfPage, disposePdfDocument, loadPdfDocument } from '../../lib/pdfAnalyzer';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  triggerDownload,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { ExportResult, PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a real, standards-compliant OpenXML .docx archive from page text paragraphs.
 */
async function buildDocxBlob(pagesLines: Array<Array<{ text: string; isHeading: boolean }>>): Promise<Blob> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  let bodyXml = '';
  pagesLines.forEach((lines, pageIdx) => {
    if (pageIdx > 0) {
      bodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
    }
    for (const ln of lines) {
      const safe = escapeXml(ln.text);
      if (ln.isHeading) {
        bodyXml += `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${safe}</w:t></w:r></w:p>`;
      } else {
        bodyXml += `<w:p><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${safe}</w:t></w:r></w:p>`;
      }
    }
  });

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr/>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export const PdfToWordTool: React.FC = () => {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [docxBlob, setDocxBlob] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState('');

  const convertBytes = async (bytes: Uint8Array, name: string) => {
    setProcessing(true);
    setError(null);
    setDocxBlob(null);
    try {
      const doc = await loadPdfDocument(bytes);
      const pagesLines: Array<Array<{ text: string; isHeading: boolean }>> = [];
      const previewParts: string[] = [];

      for (let i = 0; i < doc.numPages; i++) {
        const meta = await analyzePdfPage(doc, i);
        // Group spans by baseline Y so lines read naturally
        const sorted = [...meta.textSpans].sort((a, b) =>
          Math.abs(a.origY - b.origY) < 4 ? a.origX - b.origX : a.origY - b.origY
        );
        const lines: Array<{ text: string; isHeading: boolean }> = [];
        let curY: number | null = null;
        let curText = '';
        let curMaxSize = 0;

        for (const span of sorted) {
          if (curY === null || Math.abs(span.origY - curY) > Math.max(6, span.fontSize * 0.6)) {
            if (curText.trim()) {
              lines.push({ text: curText.trim(), isHeading: curMaxSize >= 13.5 });
            }
            curY = span.origY;
            curText = span.originalText;
            curMaxSize = span.fontSize;
          } else {
            curText += `   ${span.originalText}`;
            curMaxSize = Math.max(curMaxSize, span.fontSize);
          }
        }
        if (curText.trim()) {
          lines.push({ text: curText.trim(), isHeading: curMaxSize >= 13.5 });
        }

        pagesLines.push(lines);
        previewParts.push(`--- Page ${i + 1} ---\n${lines.map((l) => l.text).join('\n')}`);
      }
      disposePdfDocument(doc);

      const blob = await buildDocxBlob(pagesLines);
      const base = name.replace(/\.pdf$/i, '') || 'document';
      setDocxBlob(blob);
      setOutputName(`${base}.docx`);
      setPreviewText(previewParts.join('\n\n'));
    } catch (err) {
      setError(classifyPdfError(err, name));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Convert PDF to Word (.docx)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Extract structured headings, paragraphs, and page breaks from native PDFs into an editable Microsoft Word (.docx) document.
        </p>
      </div>

      <PdfDropzone
        title="Drop a PDF to convert to Word (.docx)"
        description="Generates a real OpenXML .docx file directly inside your browser. Complex vector graphics or scanned pages require OCR first."
        buttonLabel="Select PDF File"
        error={error}
        loading={processing}
        loadingLabel="Extracting structured document text into .docx..."
        onFilesSelected={async (files) => {
          const f = files[0];
          if (!f) return;
          try {
            const bytes = await validateAndReadPdfFile(f);
            await convertBytes(bytes, f.name);
          } catch (err) {
            setError(classifyPdfError(err, f.name));
          }
        }}
        onLoadSample={async () => {
          const s = await createSampleFinancialPdf();
          await convertBytes(s.bytes, s.fileName);
        }}
      />

      {docxBlob && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-red-600" />
              <div>
                <p className="font-semibold text-sm">{outputName}</p>
                <p className="text-xs text-slate-500">Ready for Microsoft Word, Google Docs, or LibreOffice</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => triggerDownload(docxBlob, outputName)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              Download Word (.docx)
            </button>
          </div>
          <pre className="max-h-72 overflow-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-300">
            {previewText}
          </pre>
        </div>
      )}
    </div>
  );
};

export const WordToPdfTool: React.FC = () => {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setProcessing(true);
    setError(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const { value: rawText } = await mammoth.extractRawText({ arrayBuffer });
      const cleanText = rawText
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u2013|\u2014/g, '-')
        .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, ' ');

      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const [pageW, pageH] = PageSizes.A4;
      const margin = 52;
      const maxWidth = pageW - margin * 2;
      const fontSize = 11;
      const lineHeight = 16;

      let page = pdfDoc.addPage([pageW, pageH]);
      let cursorY = pageH - margin;

      const paragraphs = cleanText.split(/\r?\n/);
      for (const para of paragraphs) {
        if (!para.trim()) {
          cursorY -= lineHeight * 0.7;
          if (cursorY < margin) {
            page = pdfDoc.addPage([pageW, pageH]);
            cursorY = pageH - margin;
          }
          continue;
        }
        const words = para.split(/\s+/);
        let line = '';
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth || !line) {
            line = candidate;
          } else {
            if (cursorY < margin) {
              page = pdfDoc.addPage([pageW, pageH]);
              cursorY = pageH - margin;
            }
            page.drawText(line, { x: margin, y: cursorY, size: fontSize, font, color: rgb(0.1, 0.12, 0.16) });
            cursorY -= lineHeight;
            line = word;
          }
        }
        if (line) {
          if (cursorY < margin) {
            page = pdfDoc.addPage([pageW, pageH]);
            cursorY = pageH - margin;
          }
          page.drawText(line, { x: margin, y: cursorY, size: fontSize, font, color: rgb(0.1, 0.12, 0.16) });
          cursorY -= lineHeight;
        }
      }

      const outBytes = await pdfDoc.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = file.name.replace(/\.docx?$/i, '') || 'document';
      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: file.size,
        pageCount: pdfDoc.getPageCount(),
        warnings: [
          'Browser-based Word to PDF converts text paragraphs cleanly onto A4 pages. Complex Word tables or custom embedded macros may simplify.',
        ],
      });
    } catch (err) {
      setError(classifyPdfError(err, file.name));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Convert Word (.docx) to PDF
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Parse Microsoft Word .docx documents locally in your browser and export clean, properly paginated A4 PDFs.
        </p>
      </div>

      <PdfDropzone
        title="Drop a Word (.docx) document"
        description="Converts .docx text content cleanly into a paginated PDF document without uploading to any server."
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        buttonLabel="Select Word (.docx) File"
        error={error}
        loading={processing}
        loadingLabel="Converting Word document to PDF..."
        onFilesSelected={handleFilesSelected}
      />

      {exportResult && (
        <ExportPreviewModal
          result={exportResult}
          onClose={() => {
            URL.revokeObjectURL(exportResult.blobUrl);
            setExportResult(null);
          }}
        />
      )}
    </div>
  );
};

export const PdfToExcelTool: React.FC = () => {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [rows, setRows] = useState<string[][]>([]);
  const [outputName, setOutputName] = useState('');

  const extractTables = async (bytes: Uint8Array, name: string) => {
    setProcessing(true);
    setError(null);
    setRows([]);

    try {
      const doc = await loadPdfDocument(bytes);
      const extractedRows: string[][] = [];

      for (let i = 0; i < doc.numPages; i++) {
        const meta = await analyzePdfPage(doc, i);
        // Group spans into rows by Y coordinate tolerance
        const lineBuckets: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];

        for (const span of meta.textSpans) {
          const bucket = lineBuckets.find((b) => Math.abs(b.y - span.origY) <= Math.max(5, span.fontSize * 0.55));
          if (bucket) {
            bucket.cells.push({ x: span.origX, text: span.originalText.trim() });
          } else {
            lineBuckets.push({
              y: span.origY,
              cells: [{ x: span.origX, text: span.originalText.trim() }],
            });
          }
        }

        lineBuckets.sort((a, b) => a.y - b.y);
        for (const bucket of lineBuckets) {
          bucket.cells.sort((a, b) => a.x - b.x);
          extractedRows.push(bucket.cells.map((c) => c.text));
        }
      }
      disposePdfDocument(doc);

      const base = name.replace(/\.pdf$/i, '') || 'spreadsheet';
      setRows(extractedRows);
      setOutputName(`${base}.csv`);
    } catch (err) {
      setError(classifyPdfError(err, name));
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadCsv = () => {
    const csv = rows
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, outputName);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Convert PDF to Excel / CSV
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Detects horizontal rows and columnar cells using PDF coordinate clustering and exports a UTF-8 CSV spreadsheet ready for Microsoft Excel.
        </p>
      </div>

      <PdfDropzone
        title="Drop a PDF containing tables or statements"
        description="Ideal for financial statements, invoices, and structured reports. Preview detected rows before downloading."
        buttonLabel="Select PDF File"
        error={error}
        loading={processing}
        loadingLabel="Detecting table rows and columns..."
        onFilesSelected={async (files) => {
          const f = files[0];
          if (!f) return;
          try {
            const bytes = await validateAndReadPdfFile(f);
            await extractTables(bytes, f.name);
          } catch (err) {
            setError(classifyPdfError(err, f.name));
          }
        }}
        onLoadSample={async () => {
          const s = await createSampleFinancialPdf();
          await extractTables(s.bytes, s.fileName);
        }}
      />

      {rows.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Table className="w-5 h-5 text-red-600" />
              <div>
                <p className="text-sm font-semibold">{outputName}</p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {rows.length} rows detected
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              Download Excel CSV
            </button>
          </div>

          <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs text-left border-collapse">
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.slice(0, 60).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2 border-r border-slate-100 dark:border-slate-800 last:border-r-0 text-slate-800 dark:text-slate-200"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const UnlockPdfTool: React.FC = () => {
  const [lockedFile, setLockedFile] = useState<{ bytes: Uint8Array; fileName: string } | null>(null);
  const [password, setPassword] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockedFile || !authorized) return;
    setProcessing(true);
    setError(null);

    try {
      // Authenticate via PDF.js using the authorized password and rebuild an unlocked PDF copy
      const doc = await loadPdfDocument(lockedFile.bytes, password || undefined);
      const outPdf = await PDFDocument.create();
      const total = doc.numPages;

      for (let i = 0; i < total; i++) {
        const page = await doc.getPage(i + 1);
        const unscaled = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;

        const pngData = await (await fetch(canvas.toDataURL('image/png'))).arrayBuffer();
        const embedded = await outPdf.embedPng(pngData);
        const outPage = outPdf.addPage([unscaled.width, unscaled.height]);
        outPage.drawImage(embedded, { x: 0, y: 0, width: unscaled.width, height: unscaled.height });
      }
      disposePdfDocument(doc);

      const outBytes = await outPdf.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = lockedFile.fileName.replace(/\.pdf$/i, '') || 'document';
      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_unlocked.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: lockedFile.bytes.byteLength,
        pageCount: total,
        warnings: [
          'Browser-local unlocking authenticates with your authorized password and exports a high-resolution (2x) unlocked copy.',
        ],
      });
    } catch (err) {
      setError(classifyPdfError(err, lockedFile.fileName));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Unlock PDF (Authorized Access)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Remove password prompts from PDFs you own or are authorized to modify by supplying the document password locally in your browser.
        </p>
      </div>

      {!lockedFile ? (
        <PdfDropzone
          title="Drop a password-protected PDF"
          description="Requires your authorized document password. FolioCraft never cracks or bypasses unauthorized encryption."
          buttonLabel="Select Protected PDF"
          error={error}
          onFilesSelected={async (files) => {
            const f = files[0];
            if (!f) return;
            try {
              const bytes = await validateAndReadPdfFile(f);
              setLockedFile({ bytes, fileName: f.name });
              setError(null);
            } catch (err) {
              setError(classifyPdfError(err, f.name));
            }
          }}
        />
      ) : (
        <form
          onSubmit={handleUnlock}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <FileCode2 className="w-5 h-5 text-red-600" />
              <span className="text-sm font-semibold">{lockedFile.fileName}</span>
            </div>
            <button
              type="button"
              onClick={() => setLockedFile(null)}
              className="text-xs text-slate-500 hover:text-red-600"
            >
              Change File
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error.message}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Authorized Document Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PDF password"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 accent-red-600 rounded"
            />
            <span>
              I confirm that I am the owner or legally authorized to remove password protection from this document.
            </span>
          </label>

          <button
            type="submit"
            disabled={processing || !authorized}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold"
          >
            <LockOpen className="w-4 h-4" />
            {processing ? 'Decrypting & Generating Copy...' : 'Unlock & Export PDF'}
          </button>
        </form>
      )}

      {exportResult && (
        <ExportPreviewModal
          result={exportResult}
          onClose={() => {
            URL.revokeObjectURL(exportResult.blobUrl);
            setExportResult(null);
          }}
        />
      )}
    </div>
  );
};
