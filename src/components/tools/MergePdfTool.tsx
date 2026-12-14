import React, { useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  GripVertical,
  Trash2,
  RotateCw,
  Plus,
  Merge,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Check,
  FileText,
  Sparkles,
} from 'lucide-react';
import { disposePdfDocument, loadPdfDocument, renderPageThumbnailDataUrl } from '../../lib/pdfAnalyzer';
import { createSampleAppendixPdf, createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  cloneBytes,
  formatBytes,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { ExportResult, PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

interface MergeDocPage {
  pageIndex: number;
  selected: boolean;
  rotation: number;
  thumbnail: string;
}

interface MergeDocItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  bytes: Uint8Array;
  pageCount: number;
  coverThumb: string;
  expanded: boolean;
  pages: MergeDocPage[];
  rangeInput: string;
}

function parsePageRange(input: string, maxPages: number): Set<number> {
  const result = new Set<number>();
  const parts = input.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-');
      const a = Math.max(1, parseInt(aStr, 10) || 1);
      const b = Math.min(maxPages, parseInt(bStr, 10) || maxPages);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
        result.add(i - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= maxPages) result.add(n - 1);
    }
  }
  return result;
}

export const MergePdfTool: React.FC = () => {
  const [docs, setDocs] = useState<MergeDocItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [merging, setMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [outputName, setOutputName] = useState('Merged_Document.pdf');
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const addMoreRef = useRef<HTMLInputElement>(null);

  const ingestPdfBytes = async (entries: Array<{ bytes: Uint8Array; fileName: string }>) => {
    setLoading(true);
    setError(null);
    const added: MergeDocItem[] = [];

    try {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        setLoadingLabel(`Reading "${entry.fileName}" (${i + 1}/${entries.length})...`);
        const pdfDoc = await loadPdfDocument(entry.bytes);
        const pageCount = pdfDoc.numPages;
        const pages: MergeDocPage[] = [];

        const previewCount = Math.min(pageCount, 24);
        for (let p = 0; p < pageCount; p++) {
          const thumb = p < previewCount ? await renderPageThumbnailDataUrl(pdfDoc, p, 140) : '';
          pages.push({
            pageIndex: p,
            selected: true,
            rotation: 0,
            thumbnail: thumb,
          });
        }
        const coverThumb = pages[0]?.thumbnail || '';
        disposePdfDocument(pdfDoc);

        added.push({
          id: `mdoc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: entry.fileName,
          sizeBytes: entry.bytes.byteLength,
          bytes: entry.bytes,
          pageCount,
          coverThumb,
          expanded: false,
          pages,
          rangeInput: pageCount === 1 ? '1' : `1-${pageCount}`,
        });
      }

      setDocs((prev) => [...prev, ...added]);
    } catch (err) {
      setError(classifyPdfError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    setError(null);
    const entries: Array<{ bytes: Uint8Array; fileName: string }> = [];
    try {
      for (const file of files) {
        const bytes = await validateAndReadPdfFile(file);
        entries.push({ bytes, fileName: file.name });
      }
      await ingestPdfBytes(entries);
    } catch (err) {
      setError(classifyPdfError(err));
    }
  };

  const handleLoadSamples = async () => {
    setLoading(true);
    setLoadingLabel('Generating two sample PDF documents...');
    try {
      const [s1, s2] = await Promise.all([createSampleFinancialPdf(), createSampleAppendixPdf()]);
      await ingestPdfBytes([s1, s2]);
    } catch (err) {
      setError(classifyPdfError(err));
      setLoading(false);
    }
  };

  const moveDoc = (from: number, to: number) => {
    if (to < 0 || to >= docs.length || from === to) return;
    setDocs((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  };

  const removeDoc = (id: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const toggleExpand = (id: string) => {
    setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, expanded: !d.expanded } : d)));
  };

  const applyRangeToDoc = (id: string, rangeStr: string) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const allowed = rangeStr.trim() ? parsePageRange(rangeStr, d.pageCount) : new Set<number>();
        return {
          ...d,
          rangeInput: rangeStr,
          pages: d.pages.map((p) => ({
            ...p,
            selected: rangeStr.trim() ? allowed.has(p.pageIndex) : false,
          })),
        };
      })
    );
  };

  const toggleDocPage = (docId: string, pageIndex: number) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.id !== docId) return d;
        const nextPages = d.pages.map((p) =>
          p.pageIndex === pageIndex ? { ...p, selected: !p.selected } : p
        );
        const selectedNums = nextPages.filter((p) => p.selected).map((p) => p.pageIndex + 1);
        return {
          ...d,
          pages: nextPages,
          rangeInput: selectedNums.join(', '),
        };
      })
    );
  };

  const rotateDocPage = (docId: string, pageIndex: number) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.id !== docId) return d;
        return {
          ...d,
          pages: d.pages.map((p) =>
            p.pageIndex === pageIndex ? { ...p, rotation: (p.rotation + 90) % 360 } : p
          ),
        };
      })
    );
  };

  const rotateWholeDoc = (docId: string) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.id !== docId) return d;
        return {
          ...d,
          pages: d.pages.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })),
        };
      })
    );
  };

  const totalSelectedPages = docs.reduce(
    (sum, d) => sum + d.pages.filter((p) => p.selected).length,
    0
  );
  const totalInputBytes = docs.reduce((sum, d) => sum + d.sizeBytes, 0);

  const handleMerge = async () => {
    if (docs.length === 0 || totalSelectedPages === 0) return;
    setMerging(true);
    setProgress(5);
    setError(null);

    try {
      const mergedPdf = await PDFDocument.create();
      let processedPages = 0;

      for (let dIdx = 0; dIdx < docs.length; dIdx++) {
        const docItem = docs[dIdx];
        const selectedPages = docItem.pages.filter((p) => p.selected);
        if (selectedPages.length === 0) continue;

        const srcPdf = await PDFDocument.load(cloneBytes(docItem.bytes), {
          ignoreEncryption: true,
        });

        // Preserve metadata from the first merged PDF
        if (dIdx === 0) {
          const title = srcPdf.getTitle();
          const author = srcPdf.getAuthor();
          if (title) mergedPdf.setTitle(title);
          if (author) mergedPdf.setAuthor(author);
        }

        const indices = selectedPages.map((p) => p.pageIndex);
        const copiedPages = await mergedPdf.copyPages(srcPdf, indices);

        copiedPages.forEach((copiedPage, idx) => {
          const extraRot = selectedPages[idx].rotation;
          if (extraRot !== 0) {
            const origRot = copiedPage.getRotation().angle;
            copiedPage.setRotation(degrees((origRot + extraRot) % 360));
          }
          mergedPdf.addPage(copiedPage);
          processedPages++;
          setProgress(Math.min(92, Math.round((processedPages / totalSelectedPages) * 90)));
        });
      }

      setProgress(96);
      const outBytes = await mergedPdf.save({ useObjectStreams: false });
      const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      setProgress(100);

      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: outputName.toLowerCase().endsWith('.pdf') ? outputName : `${outputName}.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: totalInputBytes,
        pageCount: mergedPdf.getPageCount(),
        warnings: [],
      });
    } catch (err) {
      setError(classifyPdfError(err));
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Merge PDF Documents
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Combine multiple PDFs in exact order, pick specific pages, rotate before merging, and preserve original page dimensions and quality.
          </p>
        </div>

        {docs.length > 0 && (
          <div className="flex items-center gap-2">
            <input
              ref={addMoreRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length) handleFilesSelected(files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => addMoreRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Add More PDFs
            </button>
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <PdfDropzone
          title="Drop multiple PDF files to combine"
          description="Upload two or more PDFs, reorder them via drag-and-drop, select specific page ranges, and merge losslessly in your browser."
          multiple
          buttonLabel="Select PDF Files"
          error={error}
          loading={loading}
          loadingLabel={loadingLabel}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSamples}
          sampleLabel="Load 2 Sample PDFs to Test Merge"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Document Stack */}
          <div className="lg:col-span-8 space-y-3">
            {docs.map((doc, idx) => {
              const selectedCount = doc.pages.filter((p) => p.selected).length;
              return (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      moveDoc(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden transition-shadow hover:shadow-sm"
                >
                  <div className="p-4 flex items-center gap-4">
                    <div
                      className="cursor-grab text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      title="Drag to reorder"
                    >
                      <GripVertical className="w-5 h-5" />
                    </div>

                    <div className="w-12 h-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {doc.coverThumb ? (
                        <img
                          src={doc.coverThumb}
                          alt={doc.fileName}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-slate-400" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400">#{idx + 1}</span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {doc.fileName}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                        <span>{formatBytes(doc.sizeBytes)}</span>
                        <span>·</span>
                        <span>
                          {selectedCount} / {doc.pageCount} pages selected
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveDoc(idx, idx - 1)}
                        title="Move up"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === docs.length - 1}
                        onClick={() => moveDoc(idx, idx + 1)}
                        title="Move down"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateWholeDoc(doc.id)}
                        title="Rotate all pages 90° clockwise"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExpand(doc.id)}
                        title="Preview and select individual pages"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Pages
                        {doc.expanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDoc(doc.id)}
                        title="Remove document"
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Page Selection & Rotation Drawer */}
                  {doc.expanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            Page range:
                          </span>
                          <input
                            type="text"
                            value={doc.rangeInput}
                            onChange={(e) => applyRangeToDoc(doc.id, e.target.value)}
                            placeholder="e.g. 1-3, 5"
                            className="w-36 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                          />
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => applyRangeToDoc(doc.id, `1-${doc.pageCount}`)}
                            className="text-red-600 dark:text-red-400 hover:underline font-medium"
                          >
                            Select All
                          </button>
                          <span className="text-slate-400">·</span>
                          <button
                            type="button"
                            onClick={() => applyRangeToDoc(doc.id, '')}
                            className="text-slate-600 dark:text-slate-400 hover:underline"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                        {doc.pages.map((p) => (
                          <div
                            key={p.pageIndex}
                            className={`rounded-lg border p-1.5 bg-white dark:bg-slate-900 transition-colors ${
                              p.selected
                                ? 'border-red-500 ring-1 ring-red-500/40'
                                : 'border-slate-200 dark:border-slate-800 opacity-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleDocPage(doc.id, p.pageIndex)}
                              className="w-full aspect-[3/4] bg-slate-50 dark:bg-slate-800 rounded overflow-hidden flex items-center justify-center relative"
                            >
                              {p.thumbnail ? (
                                <img
                                  src={p.thumbnail}
                                  alt={`Page ${p.pageIndex + 1}`}
                                  style={{ transform: `rotate(${p.rotation}deg)` }}
                                  className="w-full h-full object-contain transition-transform"
                                />
                              ) : (
                                <span className="text-xs font-mono text-slate-400">
                                  P{p.pageIndex + 1}
                                </span>
                              )}
                              {p.selected && (
                                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </button>
                            <div className="flex items-center justify-between mt-1.5 px-0.5 text-[11px]">
                              <span className="font-mono text-slate-600 dark:text-slate-400">
                                P.{p.pageIndex + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => rotateDocPage(doc.id, p.pageIndex)}
                                title="Rotate page 90°"
                                className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                              >
                                <RotateCw className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-3">
                <div className="w-5 h-5 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin" />
                <span>{loadingLabel}</span>
              </div>
            )}
          </div>

          {/* Right Action Summary Panel */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 sticky top-20">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Merge Summary
            </h2>

            <div className="space-y-2.5 text-sm border-y border-slate-200 dark:border-slate-800 py-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Documents</span>
                <span className="font-mono tabular-nums font-semibold">{docs.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Output Pages</span>
                <span className="font-mono tabular-nums font-semibold">{totalSelectedPages}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Combined Input Size</span>
                <span className="font-mono tabular-nums">{formatBytes(totalInputBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Compression</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  Lossless Copy
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Output Filename
              </label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {merging && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Merging pages...</span>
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

            <button
              type="button"
              disabled={merging || totalSelectedPages === 0}
              onClick={handleMerge}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Merge className="w-4 h-4" />
              {merging ? 'Merging PDFs...' : `Merge ${totalSelectedPages} Pages`}
            </button>

            <button
              type="button"
              onClick={() => setDocs([])}
              className="w-full text-xs text-slate-500 hover:text-red-600 transition-colors"
            >
              Clear All Documents
            </button>
          </div>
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
