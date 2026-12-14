import React, { useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Scissors,
  Download,
  Archive,
  RotateCw,
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  Check,
  FileText,
  Upload,
} from 'lucide-react';
import { disposePdfDocument, loadPdfDocument, renderPageThumbnailDataUrl } from '../../lib/pdfAnalyzer';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  cloneBytes,
  formatBytes,
  triggerDownload,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';

type SplitMode =
  | 'every-page'
  | 'custom-ranges'
  | 'extract-selected'
  | 'equal-groups'
  | 'fixed-count'
  | 'remove-selected';

interface SplitPageItem {
  originalIndex: number; // 0-based index in original PDF
  thumbnail: string;
  rotation: number;
  selected: boolean;
}

interface CustomRange {
  id: string;
  label: string;
  from: number;
  to: number;
}

interface SplitOutputFile {
  id: string;
  fileName: string;
  pageSummary: string;
  pageCount: number;
  bytes: Uint8Array;
}

export const SplitPdfTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [pages, setPages] = useState<SplitPageItem[]>([]);
  const [mode, setMode] = useState<SplitMode>('custom-ranges');
  const [customRanges, setCustomRanges] = useState<CustomRange[]>([
    { id: 'r1', label: 'Part 1', from: 1, to: 1 },
  ]);
  const [groupCount, setGroupCount] = useState(2);
  const [pagesPerFile, setPagesPerFile] = useState(2);

  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [outputs, setOutputs] = useState<SplitOutputFile[]>([]);

  const loadPdfForSplit = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError(null);
    setOutputs([]);
    try {
      setLoadingLabel(`Rendering previews for "${name}"...`);
      const doc = await loadPdfDocument(bytes);
      const count = doc.numPages;
      const items: SplitPageItem[] = [];
      const thumbCap = Math.min(count, 40);

      for (let i = 0; i < count; i++) {
        const thumb = i < thumbCap ? await renderPageThumbnailDataUrl(doc, i, 160) : '';
        items.push({
          originalIndex: i,
          thumbnail: thumb,
          rotation: 0,
          selected: i === 0,
        });
      }
      disposePdfDocument(doc);

      setOriginalBytes(bytes);
      setFileName(name);
      setPages(items);

      // Sensible initial custom ranges
      const mid = Math.max(1, Math.ceil(count / 2));
      if (count > 1) {
        setCustomRanges([
          { id: 'r1', label: 'Part 1', from: 1, to: mid },
          { id: 'r2', label: 'Part 2', from: Math.min(count, mid + 1), to: count },
        ]);
      } else {
        setCustomRanges([{ id: 'r1', label: 'Part 1', from: 1, to: 1 }]);
      }
    } catch (err) {
      setError(classifyPdfError(err, name));
    } finally {
      setLoading(false);
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      const bytes = await validateAndReadPdfFile(file);
      await loadPdfForSplit(bytes, file.name);
    } catch (err) {
      setError(classifyPdfError(err, file.name));
    }
  };

  const handleLoadSample = async () => {
    setLoading(true);
    setLoadingLabel('Generating sample 3-page PDF...');
    try {
      const sample = await createSampleFinancialPdf();
      await loadPdfForSplit(sample.bytes, sample.fileName);
    } catch (err) {
      setError(classifyPdfError(err));
      setLoading(false);
    }
  };

  const movePage = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const toggleSelectPage = (idx: number) => {
    setPages((prev) => prev.map((p, i) => (i === idx ? { ...p, selected: !p.selected } : p)));
  };

  const buildPdfFromSlice = async (
    srcDoc: PDFDocument,
    slice: SplitPageItem[]
  ): Promise<Uint8Array> => {
    const out = await PDFDocument.create();
    const indices = slice.map((p) => p.originalIndex);
    const copied = await out.copyPages(srcDoc, indices);
    copied.forEach((page, i) => {
      if (slice[i].rotation !== 0) {
        const cur = page.getRotation().angle;
        page.setRotation(degrees((cur + slice[i].rotation) % 360));
      }
      out.addPage(page);
    });
    return out.save({ useObjectStreams: false });
  };

  const handleExecuteSplit = async () => {
    if (!originalBytes || pages.length === 0) return;
    setProcessing(true);
    setProgress(5);
    setError(null);
    setOutputs([]);

    try {
      const srcDoc = await PDFDocument.load(cloneBytes(originalBytes), { ignoreEncryption: true });
      const base = fileName.replace(/\.pdf$/i, '') || 'document';

      const jobs: Array<{ name: string; summary: string; slice: SplitPageItem[] }> = [];

      if (mode === 'every-page') {
        pages.forEach((p, idx) => {
          jobs.push({
            name: `${base}_page_${idx + 1}.pdf`,
            summary: `Page ${idx + 1}`,
            slice: [p],
          });
        });
      } else if (mode === 'custom-ranges') {
        customRanges.forEach((r, idx) => {
          const start = Math.max(1, Math.min(pages.length, r.from));
          const end = Math.max(start, Math.min(pages.length, r.to));
          const slice = pages.slice(start - 1, end);
          if (slice.length > 0) {
            jobs.push({
              name: `${base}_${r.label.replace(/\s+/g, '_') || `part_${idx + 1}`}_p${start}-${end}.pdf`,
              summary: start === end ? `Page ${start}` : `Pages ${start}–${end}`,
              slice,
            });
          }
        });
      } else if (mode === 'extract-selected') {
        const picked = pages.filter((p) => p.selected);
        if (picked.length === 0) {
          throw new Error('Select at least one page from the preview grid to extract.');
        }
        jobs.push({
          name: `${base}_extracted_${picked.length}p.pdf`,
          summary: `${picked.length} extracted page${picked.length > 1 ? 's' : ''}`,
          slice: picked,
        });
      } else if (mode === 'equal-groups') {
        const groups = Math.max(2, Math.min(pages.length, groupCount));
        const baseSize = Math.floor(pages.length / groups);
        const remainder = pages.length % groups;
        let cursor = 0;
        for (let g = 0; g < groups; g++) {
          const size = baseSize + (g < remainder ? 1 : 0);
          const slice = pages.slice(cursor, cursor + size);
          if (slice.length > 0) {
            jobs.push({
              name: `${base}_group_${g + 1}_of_${groups}.pdf`,
              summary: `Pages ${cursor + 1}–${cursor + slice.length}`,
              slice,
            });
          }
          cursor += size;
        }
      } else if (mode === 'fixed-count') {
        const step = Math.max(1, pagesPerFile);
        for (let start = 0; start < pages.length; start += step) {
          const slice = pages.slice(start, start + step);
          jobs.push({
            name: `${base}_pages_${start + 1}-${start + slice.length}.pdf`,
            summary: `Pages ${start + 1}–${start + slice.length}`,
            slice,
          });
        }
      } else if (mode === 'remove-selected') {
        const remaining = pages.filter((p) => !p.selected);
        if (remaining.length === 0) {
          throw new Error('Cannot remove every page. Leave at least one page unselected.');
        }
        jobs.push({
          name: `${base}_pages_removed.pdf`,
          summary: `${remaining.length} remaining pages`,
          slice: remaining,
        });
      }

      const generated: SplitOutputFile[] = [];
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i];
        const outBytes = await buildPdfFromSlice(srcDoc, job.slice);
        generated.push({
          id: `out-${i}-${Date.now()}`,
          fileName: job.name,
          pageSummary: job.summary,
          pageCount: job.slice.length,
          bytes: outBytes,
        });
        setProgress(Math.round(((i + 1) / jobs.length) * 100));
      }

      setOutputs(generated);
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadAllZip = async () => {
    if (outputs.length === 0) return;
    const zip = new JSZip();
    outputs.forEach((o) => {
      zip.file(o.fileName, o.bytes);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const base = fileName.replace(/\.pdf$/i, '') || 'split_pdfs';
    triggerDownload(zipBlob, `${base}_split_documents.zip`);
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Split PDF Document
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Divide any PDF by custom page ranges, equal groups, fixed intervals, or extract and remove individual pages—then download individually or as a ZIP archive.
          </p>
        </div>

        {originalBytes && (
          <button
            type="button"
            onClick={() => {
              setOriginalBytes(null);
              setPages([]);
              setOutputs([]);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Upload className="w-4 h-4" />
            Choose Another PDF
          </button>
        )}
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a PDF to split or extract pages"
          description="Preview, rearrange, and rotate pages before splitting into multiple PDFs or a single ZIP archive."
          buttonLabel="Select PDF to Split"
          error={error}
          loading={loading}
          loadingLabel={loadingLabel}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
          sampleLabel="Try Sample 3-Page Statement"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Visual Page Grid (Preview, Rearrange, Rotate, Select) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-red-600" />
                <span className="font-semibold text-slate-900 dark:text-slate-100">{fileName}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {pages.length} pages · {formatBytes(originalBytes.byteLength)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: true })))}
                  className="text-red-600 dark:text-red-400 hover:underline font-medium"
                >
                  Select All
                </button>
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: false })))}
                  className="text-slate-600 dark:text-slate-400 hover:underline"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {pages.map((page, idx) => (
                <div
                  key={`${page.originalIndex}-${idx}`}
                  className={`rounded-xl border p-2.5 bg-white dark:bg-slate-900 transition-colors ${
                    page.selected && (mode === 'extract-selected' || mode === 'remove-selected')
                      ? mode === 'remove-selected'
                        ? 'border-red-500 bg-red-50/40 dark:bg-red-950/25'
                        : 'border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSelectPage(idx)}
                    className="w-full aspect-[3/4] rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center relative"
                  >
                    {page.thumbnail ? (
                      <img
                        src={page.thumbnail}
                        alt={`Page ${idx + 1}`}
                        style={{ transform: `rotate(${page.rotation}deg)` }}
                        className="w-full h-full object-contain transition-transform"
                      />
                    ) : (
                      <span className="font-mono text-xs text-slate-400">Page {idx + 1}</span>
                    )}
                    {page.selected && (
                      <span
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full text-white flex items-center justify-center ${
                          mode === 'remove-selected' ? 'bg-red-600' : 'bg-emerald-600'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>

                  <div className="flex items-center justify-between mt-2 text-xs">
                    <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      Page {idx + 1}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePage(idx, -1)}
                        title="Move earlier"
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => movePage(idx, 1)}
                        title="Move later"
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(idx)}
                        title="Rotate 90° clockwise"
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Generated Split Outputs */}
            {outputs.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Generated Documents ({outputs.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Download any PDF individually or download all together as a ZIP archive.
                    </p>
                  </div>
                  {outputs.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDownloadAllZip}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                    >
                      <Archive className="w-4 h-4" />
                      Download All as ZIP
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {outputs.map((out) => (
                    <div key={out.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {out.fileName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {out.pageSummary} · {formatBytes(out.bytes.byteLength)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            new Blob([out.bytes.buffer as ArrayBuffer], {
                              type: 'application/pdf',
                            }),
                            out.fileName
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Split Configuration Panel */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 sticky top-20">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Split Mode
            </h2>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
                {error.message}
              </div>
            )}

            <div className="space-y-1.5">
              {(
                [
                  { id: 'custom-ranges', label: 'Split by Custom Page Ranges' },
                  { id: 'every-page', label: 'Split Every Page into Separate PDF' },
                  { id: 'extract-selected', label: 'Extract Selected Pages' },
                  { id: 'equal-groups', label: 'Split into Equal Page Groups' },
                  { id: 'fixed-count', label: 'Split Every N Pages' },
                  { id: 'remove-selected', label: 'Remove Selected Pages' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                    mode === opt.id
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Mode-Specific Controls */}
            {mode === 'custom-ranges' && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Output Ranges
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomRanges((prev) => [
                        ...prev,
                        {
                          id: `r-${Date.now()}`,
                          label: `Part ${prev.length + 1}`,
                          from: 1,
                          to: pages.length,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Range
                  </button>
                </div>

                <div className="space-y-2.5">
                  {customRanges.map((r, idx) => (
                    <div
                      key={r.id}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50 dark:bg-slate-950/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={r.label}
                          onChange={(e) =>
                            setCustomRanges((prev) =>
                              prev.map((item) =>
                                item.id === r.id ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          className="text-xs font-medium bg-transparent border-b border-transparent focus:border-red-500 outline-none w-32"
                        />
                        {customRanges.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomRanges((prev) => prev.filter((item) => item.id !== r.id))
                            }
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Remove range ${idx + 1}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <label className="flex items-center gap-1.5">
                          <span className="text-slate-500">From</span>
                          <input
                            type="number"
                            min={1}
                            max={pages.length}
                            value={r.from}
                            onChange={(e) =>
                              setCustomRanges((prev) =>
                                prev.map((item) =>
                                  item.id === r.id
                                    ? { ...item, from: Math.max(1, Number(e.target.value) || 1) }
                                    : item
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-1.5">
                          <span className="text-slate-500">To</span>
                          <input
                            type="number"
                            min={1}
                            max={pages.length}
                            value={r.to}
                            onChange={(e) =>
                              setCustomRanges((prev) =>
                                prev.map((item) =>
                                  item.id === r.id
                                    ? {
                                        ...item,
                                        to: Math.min(
                                          pages.length,
                                          Math.max(1, Number(e.target.value) || 1)
                                        ),
                                      }
                                    : item
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {mode === 'equal-groups' && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  Number of Equal PDF Groups
                </label>
                <input
                  type="number"
                  min={2}
                  max={Math.max(2, pages.length)}
                  value={groupCount}
                  onChange={(e) => setGroupCount(Math.max(2, Number(e.target.value) || 2))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
            )}

            {mode === 'fixed-count' && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  Pages per Output PDF
                </label>
                <input
                  type="number"
                  min={1}
                  max={pages.length}
                  value={pagesPerFile}
                  onChange={(e) => setPagesPerFile(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
            )}

            {(mode === 'extract-selected' || mode === 'remove-selected') && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                Click page thumbnails on the left to toggle selection. Currently selected:{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedCount} / {pages.length}
                </strong>
                .
              </div>
            )}

            {processing && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Splitting PDF...</span>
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
              disabled={processing}
              onClick={handleExecuteSplit}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Scissors className="w-4 h-4" />
              {processing ? 'Processing Split...' : 'Split PDF Now'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
