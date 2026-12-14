import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { disposePdfDocument, loadPdfDocument, renderPageToCanvas } from '../../lib/pdfAnalyzer';
import { formatBytes, triggerDownload } from '../../lib/pdfWorker';
import type { ExportResult } from '../../types/pdf';

interface ExportPreviewModalProps {
  result: ExportResult;
  onClose: () => void;
}

export const ExportPreviewModal: React.FC<ExportPreviewModalProps> = ({ result, onClose }) => {
  const [customFileName, setCustomFileName] = useState(result.fileName);
  const [previewDoc, setPreviewDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [rendering, setRendering] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    let loadedDoc: PDFDocumentProxy | null = null;
    loadPdfDocument(result.bytes)
      .then((doc) => {
        if (!active) {
          disposePdfDocument(doc);
          return;
        }
        loadedDoc = doc;
        setPreviewDoc(doc);
      })
      .catch(() => {
        if (active) setRendering(false);
      });

    return () => {
      active = false;
      disposePdfDocument(loadedDoc);
    };
  }, [result.bytes]);

  useEffect(() => {
    if (!previewDoc || !canvasRef.current) return;
    setRendering(true);
    renderPageToCanvas(previewDoc, pageIdx, canvasRef.current, 0.95)
      .then(() => setRendering(false))
      .catch(() => setRendering(false));
  }, [previewDoc, pageIdx]);

  const handleDownload = () => {
    const cleanName = customFileName.trim() || 'edited-document.pdf';
    const finalName = cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`;
    const blob = new Blob([result.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    triggerDownload(blob, finalName);
  };

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = result.blobUrl;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Fallback: trigger download if iframe print is blocked by sandbox
        handleDownload();
      }
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 60000);
    };
    document.body.appendChild(iframe);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Export and preview PDF"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Output PDF Ready for Download
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated as a separate copy · Original file untouched
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close export modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Preview Canvas */}
          <div className="lg:col-span-7 bg-slate-100 dark:bg-slate-950 p-5 flex flex-col items-center overflow-auto border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between w-full max-w-[580px] mb-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Final PDF Preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pageIdx <= 0}
                  onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 text-slate-700 dark:text-slate-300"
                  aria-label="Previous preview page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {pageIdx + 1} / {result.pageCount}
                </span>
                <button
                  type="button"
                  disabled={pageIdx >= result.pageCount - 1}
                  onClick={() => setPageIdx((p) => Math.min(result.pageCount - 1, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 text-slate-700 dark:text-slate-300"
                  aria-label="Next preview page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative bg-white shadow-lg border border-slate-200 dark:border-slate-800">
              {rendering && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
                  <div className="w-7 h-7 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin" />
                </div>
              )}
              <canvas ref={canvasRef} className="block max-w-full h-auto" />
            </div>
          </div>

          {/* Export Details & Actions */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-6 overflow-y-auto">
            <div className="space-y-5">
              <div>
                <label
                  htmlFor="export-filename"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Output File Name
                </label>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    id="export-filename"
                    type="text"
                    value={customFileName}
                    onChange={(e) => setCustomFileName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-200 dark:border-slate-800 text-sm">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Output Size</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatBytes(result.sizeBytes)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Page Count</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {result.pageCount} {result.pageCount === 1 ? 'page' : 'pages'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Original Size</p>
                  <p className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                    {formatBytes(result.originalSizeBytes)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
                  <p className="font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Verified Ready
                  </p>
                </div>
              </div>

              {result.warnings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Export &amp; Font Preservation Notes
                  </div>
                  <ul className="space-y-1.5 text-xs text-amber-900 dark:text-amber-200 list-disc pl-4">
                    {result.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
