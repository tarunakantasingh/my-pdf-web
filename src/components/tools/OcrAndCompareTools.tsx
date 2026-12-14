import React, { useEffect, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ScanText,
  Download,
  Copy,
  Check,
  AlertTriangle,
  GitCompare,
  ChevronLeft,
  ChevronRight,
  FileText,
} from 'lucide-react';
import { analyzePdfPage, disposePdfDocument, loadPdfDocument, renderPageToCanvas } from '../../lib/pdfAnalyzer';
import { createSampleAppendixPdf, createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  triggerDownload,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { ExportResult, PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

interface OcrPageOutput {
  pageNumber: number;
  text: string;
  confidence: number;
  imageDataUrl: string;
  widthPts: number;
  heightPts: number;
}

export const OcrPdfTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [language, setLanguage] = useState('eng');
  const [running, setRunning] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<OcrPageOutput[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const loadPdf = async (bytes: Uint8Array, name: string) => {
    setError(null);
    setResults([]);
    try {
      const doc = await loadPdfDocument(bytes);
      setPageCount(doc.numPages);
      disposePdfDocument(doc);
      setOriginalBytes(bytes);
      setFileName(name);
    } catch (err) {
      setError(classifyPdfError(err, name));
    }
  };

  const runOcr = async () => {
    if (!originalBytes) return;
    setRunning(true);
    setProgress(2);
    setResults([]);
    setError(null);

    try {
      const doc = await loadPdfDocument(originalBytes);
      const maxPages = Math.min(doc.numPages, 15);
      const outputs: OcrPageOutput[] = [];

      for (let i = 0; i < maxPages; i++) {
        setStatusText(`Rendering page ${i + 1} of ${maxPages} for OCR...`);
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

        const imgDataUrl = canvas.toDataURL('image/png');
        setStatusText(`Running Tesseract OCR on page ${i + 1} of ${maxPages}...`);

        const ocrRes = await Tesseract.recognize(imgDataUrl, language, {
          logger: (m) => {
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              const overall = ((i + m.progress) / maxPages) * 100;
              setProgress(Math.round(overall));
            }
          },
        });

        outputs.push({
          pageNumber: i + 1,
          text: ocrRes.data.text || '',
          confidence: Math.round(ocrRes.data.confidence || 0),
          imageDataUrl: imgDataUrl,
          widthPts: unscaled.width,
          heightPts: unscaled.height,
        });
      }

      disposePdfDocument(doc);
      setResults(outputs);
      setProgress(100);
      setStatusText('OCR Complete');
    } catch (err) {
      setError({
        code: 'OCR_ERROR',
        title: 'OCR processing failed',
        message: err instanceof Error ? err.message : 'Unable to initialize local OCR worker.',
        suggestion: 'Ensure your browser allows WebAssembly workers and try again with a clearer scan.',
      });
    } finally {
      setRunning(false);
    }
  };

  const fullText = results
    .map((r) => `=== Page ${r.pageNumber} (${r.confidence}% confidence) ===\n${r.text.trim()}`)
    .join('\n\n');

  const handleExportSearchablePdf = async () => {
    if (!originalBytes || results.length === 0) return;
    try {
      const outPdf = await PDFDocument.create();
      const font = await outPdf.embedFont(StandardFonts.Helvetica);

      for (const r of results) {
        const pngBytes = await (await fetch(r.imageDataUrl)).arrayBuffer();
        const img = await outPdf.embedPng(pngBytes);
        const page = outPdf.addPage([r.widthPts, r.heightPts]);

        // Place subtle selectable OCR text layer behind the page scan
        const lines = r.text
          .replace(/[^\x0A\x20-\x7E]/g, ' ')
          .split('\n')
          .filter((l) => l.trim().length > 0);
        const lineStep = Math.max(10, (r.heightPts - 60) / Math.max(1, lines.length));
        lines.forEach((ln, idx) => {
          page.drawText(ln.slice(0, 120), {
            x: 32,
            y: Math.max(24, r.heightPts - 36 - idx * lineStep),
            size: 9,
            font,
            color: rgb(0, 0, 0),
            opacity: 0.01,
          });
        });

        page.drawImage(img, { x: 0, y: 0, width: r.widthPts, height: r.heightPts });
      }

      const outBytes = await outPdf.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = fileName.replace(/\.pdf$/i, '') || 'scanned';
      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_ocr_searchable.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: originalBytes.byteLength,
        pageCount: results.length,
        warnings: [
          'OCR-based text recognition may contain recognition errors on low-contrast scans and cannot guarantee exact typographic reproduction.',
        ],
      });
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          OCR Scanned PDFs (Local Engine)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Extract selectable text from scanned image PDFs privately in your browser using Tesseract OCR, and export plain text or a searchable PDF.
        </p>
      </div>

      {/* Explicit OCR Formatting Accuracy Notice */}
      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">OCR Formatting Accuracy Notice</p>
          <p className="mt-0.5 leading-relaxed">
            Optical Character Recognition interprets raster pixel imagery rather than native vector fonts. OCR-based editing may not reproduce the original typography, kerning, or complex tables identically.
          </p>
        </div>
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a scanned PDF for OCR text extraction"
          description="Runs Tesseract.js locally in browser Web Workers—your scanned documents never leave your device."
          buttonLabel="Select Scanned PDF"
          error={error}
          onFilesSelected={async (files) => {
            const f = files[0];
            if (!f) return;
            try {
              const bytes = await validateAndReadPdfFile(f);
              await loadPdf(bytes, f.name);
            } catch (err) {
              setError(classifyPdfError(err, f.name));
            }
          }}
          onLoadSample={async () => {
            const s = await createSampleFinancialPdf();
            await loadPdf(s.bytes, s.fileName);
          }}
        />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="text-sm font-semibold">{fileName}</p>
                <p className="text-xs font-mono text-slate-500">
                  {pageCount} page{pageCount > 1 ? 's' : ''} (up to 15 pages per local OCR batch)
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="eng">English (eng)</option>
                  <option value="spa">Spanish (spa)</option>
                  <option value="fra">French (fra)</option>
                  <option value="deu">German (deu)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOriginalBytes(null);
                  setResults([]);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Change File
              </button>
              <button
                type="button"
                disabled={running}
                onClick={runOcr}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold"
              >
                <ScanText className="w-4 h-4" />
                {running ? `Recognizing ${progress}%...` : 'Start Local OCR'}
              </button>
            </div>
          </div>

          {running && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{statusText}</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {results.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold">Extracted OCR Text</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(fullText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Text'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const base = fileName.replace(/\.pdf$/i, '') || 'ocr';
                      triggerDownload(new Blob([fullText], { type: 'text/plain;charset=utf-8' }), `${base}_ocr.txt`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .TXT
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSearchablePdf}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Export Searchable PDF
                  </button>
                </div>
              </div>

              <textarea
                rows={12}
                readOnly
                value={fullText}
                className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200"
              />
            </div>
          )}
        </div>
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

interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

function computeLineDiff(linesA: string[], linesB: string[]): DiffLine[] {
  const setA = new Set(linesA);
  const setB = new Set(linesB);
  const out: DiffLine[] = [];

  for (const line of linesA) {
    if (!setB.has(line)) {
      out.push({ type: 'removed', text: line });
    } else {
      out.push({ type: 'same', text: line });
    }
  }
  for (const line of linesB) {
    if (!setA.has(line)) {
      out.push({ type: 'added', text: line });
    }
  }
  return out;
}

export const ComparePdfsTool: React.FC = () => {
  const [docA, setDocA] = useState<{ proxy: PDFDocumentProxy; name: string; pageLines: string[][] } | null>(null);
  const [docB, setDocB] = useState<{ proxy: PDFDocumentProxy; name: string; pageLines: string[][] } | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);

  const canvasARef = useRef<HTMLCanvasElement>(null);
  const canvasBRef = useRef<HTMLCanvasElement>(null);

  const loadSide = async (side: 'A' | 'B', bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError(null);
    try {
      const proxy = await loadPdfDocument(bytes);
      const pageLines: string[][] = [];
      for (let i = 0; i < proxy.numPages; i++) {
        const meta = await analyzePdfPage(proxy, i);
        pageLines.push(meta.textSpans.map((s) => s.originalText.trim()).filter(Boolean));
      }
      if (side === 'A') {
        disposePdfDocument(docA?.proxy);
        setDocA({ proxy, name, pageLines });
      } else {
        disposePdfDocument(docB?.proxy);
        setDocB({ proxy, name, pageLines });
      }
      setPageIdx(0);
    } catch (err) {
      setError(classifyPdfError(err, name));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (docA && canvasARef.current && pageIdx < docA.proxy.numPages) {
      renderPageToCanvas(docA.proxy, pageIdx, canvasARef.current, 0.72).catch(() => {});
    }
    if (docB && canvasBRef.current && pageIdx < docB.proxy.numPages) {
      renderPageToCanvas(docB.proxy, pageIdx, canvasBRef.current, 0.72).catch(() => {});
    }
  }, [docA, docB, pageIdx]);

  const maxPages = Math.max(docA?.proxy.numPages || 0, docB?.proxy.numPages || 0);
  const diffLines =
    docA && docB
      ? computeLineDiff(docA.pageLines[pageIdx] || [], docB.pageLines[pageIdx] || [])
      : [];
  const addedCount = diffLines.filter((d) => d.type === 'added').length;
  const removedCount = diffLines.filter((d) => d.type === 'removed').length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Compare Two PDF Documents
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inspect original vs. revised PDFs side by side with automated line-by-line text difference detection.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            const [s1, s2] = await Promise.all([createSampleFinancialPdf(), createSampleAppendixPdf()]);
            await loadSide('A', s1.bytes, s1.fileName);
            await loadSide('B', s2.bytes, s2.fileName);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <GitCompare className="w-4 h-4 text-red-600" />
          Load Sample Pair to Compare
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
          {error.message}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(
          [
            { side: 'A' as const, label: 'Document A (Original)', doc: docA },
            { side: 'B' as const, label: 'Document B (Revised)', doc: docB },
          ]
        ).map(({ side, label, doc }) => (
          <div
            key={side}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className="text-sm font-semibold truncate text-slate-900 dark:text-slate-100">
                {doc ? `${doc.name} (${doc.proxy.numPages}p)` : 'No PDF selected'}
              </p>
            </div>
            <label className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap">
              {doc ? 'Replace PDF' : 'Upload PDF'}
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const bytes = await validateAndReadPdfFile(f);
                    await loadSide(side, bytes, f.name);
                  } catch (err) {
                    setError(classifyPdfError(err, f.name));
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        ))}
      </div>

      {loading && (
        <div className="p-8 text-center text-sm text-slate-500">Analyzing documents...</div>
      )}

      {docA && docB && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                +{addedCount} added on page {pageIdx + 1}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-red-700 dark:text-red-400 font-semibold">
                -{removedCount} removed on page {pageIdx + 1}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pageIdx <= 0}
                onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums">
                Page {pageIdx + 1} / {maxPages}
              </span>
              <button
                type="button"
                disabled={pageIdx >= maxPages - 1}
                onClick={() => setPageIdx((p) => Math.min(maxPages - 1, p + 1))}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Side-by-side visual render */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col items-center">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
                Original — {docA.name}
              </p>
              {pageIdx < docA.proxy.numPages ? (
                <canvas ref={canvasARef} className="max-w-full h-auto bg-white shadow-sm border border-slate-200" />
              ) : (
                <div className="py-16 text-xs text-slate-400">No page {pageIdx + 1} in Document A</div>
              )}
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col items-center">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
                Revised — {docB.name}
              </p>
              {pageIdx < docB.proxy.numPages ? (
                <canvas ref={canvasBRef} className="max-w-full h-auto bg-white shadow-sm border border-slate-200" />
              ) : (
                <div className="py-16 text-xs text-slate-400">No page {pageIdx + 1} in Document B</div>
              )}
            </div>
          </div>

          {/* Line-by-line text differences */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Page {pageIdx + 1} Text Differences</h2>
            <div className="max-h-72 overflow-auto font-mono text-xs space-y-1">
              {diffLines.length === 0 ? (
                <p className="text-slate-500">No native text extracted on this page.</p>
              ) : (
                diffLines.map((line, i) => (
                  <div
                    key={i}
                    className={`px-3 py-1 rounded ${
                      line.type === 'added'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                        : line.type === 'removed'
                          ? 'bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200 line-through'
                          : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="inline-block w-5 font-bold">
                      {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                    </span>
                    {line.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
