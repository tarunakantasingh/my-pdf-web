import React, { useCallback, useRef, useState } from 'react';
import { PDFDocument, PageSizes, degrees } from 'pdf-lib';
import {
  RotateCw,
  RotateCcw,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Download,
  Undo2,
  Redo2,
  Upload,
  Copy,
  FilePlus2,
  FileInput,
  ArrowUpDown,
  Check,
  GripVertical,
  FileOutput,
} from 'lucide-react';
import {
  disposePdfDocument,
  loadPdfDocument,
  renderPageThumbnailDataUrl,
} from '../../lib/pdfAnalyzer';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  cloneBytes,
  formatBytes,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { ExportResult, PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

interface SourcePdfEntry {
  id: string;
  fileName: string;
  bytes: Uint8Array;
}

interface ManagedPage {
  uid: string;
  kind: 'pdf-page' | 'blank';
  sourceId?: string;
  originalIndex: number; // 0-based page index inside sourceId
  rotation: number;
  thumbnail: string;
  selected: boolean;
  widthPts: number;
  heightPts: number;
  label: string;
}

export const OrganizeRotatePdfTool: React.FC = () => {
  const [sources, setSources] = useState<Record<string, SourcePdfEntry>>({});
  const [primaryFileName, setPrimaryFileName] = useState('');
  const [primarySizeBytes, setPrimarySizeBytes] = useState(0);

  const [history, setHistory] = useState<{
    past: ManagedPage[][];
    present: ManagedPage[];
    future: ManagedPage[][];
  }>({
    past: [],
    present: [],
    future: [],
  });

  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('Rendering page thumbnails...');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const insertPdfInputRef = useRef<HTMLInputElement>(null);

  const pages = history.present;
  const hasDocument = pages.length > 0;
  const selectedPages = pages.filter((p) => p.selected);

  const commitPages = useCallback((updater: (prev: ManagedPage[]) => ManagedPage[]) => {
    setHistory((h) => ({
      past: [...h.past.slice(-29), h.present],
      present: updater(h.present),
      future: [],
    }));
  }, []);

  const handleUndo = () => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future],
      };
    });
  };

  const handleRedo = () => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      return {
        past: [...h.past, h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
  };

  const parseBytesIntoPages = async (
    bytes: Uint8Array,
    name: string,
    sourceId: string
  ): Promise<ManagedPage[]> => {
    const doc = await loadPdfDocument(bytes);
    const list: ManagedPage[] = [];
    const cap = Math.min(doc.numPages, 60);

    for (let i = 0; i < doc.numPages; i++) {
      const page = await doc.getPage(i + 1);
      const vp = page.getViewport({ scale: 1 });
      const thumb = i < cap ? await renderPageThumbnailDataUrl(doc, i, 170) : '';
      list.push({
        uid: `pg-${sourceId}-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'pdf-page',
        sourceId,
        originalIndex: i,
        rotation: 0,
        thumbnail: thumb,
        selected: false,
        widthPts: vp.width,
        heightPts: vp.height,
        label: `Orig P.${i + 1}`,
      });
    }
    disposePdfDocument(doc);
    return list;
  };

  const loadInitialPdf = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setLoadingLabel(`Loading "${name}" for page organization...`);
    setError(null);
    try {
      const sourceId = `src-${Date.now()}`;
      const list = await parseBytesIntoPages(bytes, name, sourceId);
      setSources({ [sourceId]: { id: sourceId, fileName: name, bytes } });
      setPrimaryFileName(name);
      setPrimarySizeBytes(bytes.byteLength);
      setHistory({ past: [], present: list, future: [] });
    } catch (err) {
      setError(classifyPdfError(err, name));
    } finally {
      setLoading(false);
    }
  };

  const handleInsertPdfFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLoading(true);
    setLoadingLabel(`Inserting pages from "${f.name}"...`);
    setError(null);
    try {
      const bytes = await validateAndReadPdfFile(f);
      const sourceId = `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const addedPages = await parseBytesIntoPages(bytes, f.name, sourceId);
      setSources((prev) => ({
        ...prev,
        [sourceId]: { id: sourceId, fileName: f.name, bytes },
      }));
      commitPages((prev) => [...prev, ...addedPages]);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    } finally {
      setLoading(false);
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const bytes = await validateAndReadPdfFile(f);
      await loadInitialPdf(bytes, f.name);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    }
  };

  const handleLoadSample = async () => {
    setLoading(true);
    setLoadingLabel('Generating sample Statement of Accounts PDF...');
    try {
      const sample = await createSampleFinancialPdf();
      await loadInitialPdf(sample.bytes, sample.fileName);
    } catch (err) {
      setError(classifyPdfError(err));
      setLoading(false);
    }
  };

  const movePage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= pages.length || fromIdx === toIdx) return;
    commitPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const rotatePage = (uid: string, delta: number) => {
    commitPages((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p))
    );
  };

  const rotateTargeted = (delta: number) => {
    const applyToSelectedOnly = selectedPages.length > 0;
    commitPages((prev) =>
      prev.map((p) =>
        !applyToSelectedOnly || p.selected
          ? { ...p, rotation: (p.rotation + delta + 360) % 360 }
          : p
      )
    );
  };

  const duplicatePage = (idx: number) => {
    commitPages((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const clone: ManagedPage = {
        ...target,
        uid: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selected: false,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  };

  const insertBlankPage = (afterIdx?: number) => {
    const refPage = pages[afterIdx ?? pages.length - 1];
    const widthPts = refPage?.widthPts || PageSizes.Letter[0];
    const heightPts = refPage?.heightPts || PageSizes.Letter[1];

    const blank: ManagedPage = {
      uid: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'blank',
      originalIndex: -1,
      rotation: 0,
      thumbnail: '',
      selected: false,
      widthPts,
      heightPts,
      label: 'Blank Page',
    };

    commitPages((prev) => {
      const copy = [...prev];
      if (typeof afterIdx === 'number') {
        copy.splice(afterIdx + 1, 0, blank);
      } else {
        copy.push(blank);
      }
      return copy;
    });
  };

  const deletePage = (uid: string) => {
    if (pages.length <= 1) return;
    commitPages((prev) => prev.filter((p) => p.uid !== uid));
  };

  const deleteSelectedPages = () => {
    if (selectedPages.length === 0) return;
    if (selectedPages.length >= pages.length) {
      setError({
        code: 'PROCESSING_ERROR',
        title: 'Cannot delete all pages',
        message: 'A PDF document must contain at least one page.',
        suggestion: 'Leave at least one page unselected before deleting.',
      });
      return;
    }
    setError(null);
    commitPages((prev) => prev.filter((p) => !p.selected));
  };

  const toggleSelect = (uid: string) => {
    setHistory((h) => ({
      ...h,
      present: h.present.map((p) => (p.uid === uid ? { ...p, selected: !p.selected } : p)),
    }));
  };

  const applySelectionPreset = (preset: 'all' | 'none' | 'odd' | 'even') => {
    setHistory((h) => ({
      ...h,
      present: h.present.map((p, idx) => ({
        ...p,
        selected:
          preset === 'all'
            ? true
            : preset === 'none'
              ? false
              : preset === 'odd'
                ? idx % 2 === 0
                : idx % 2 === 1,
      })),
    }));
  };

  const reverseOrder = () => {
    commitPages((prev) => [...prev].reverse());
  };

  const buildPdfFromList = async (list: ManagedPage[], suffix: string) => {
    if (list.length === 0) return;
    setSaving(true);
    setError(null);

    try {
      const out = await PDFDocument.create();
      const loadedCache = new Map<string, PDFDocument>();

      for (const item of list) {
        if (item.kind === 'blank') {
          const blankPage = out.addPage([item.widthPts, item.heightPts]);
          if (item.rotation !== 0) {
            blankPage.setRotation(degrees(item.rotation % 360));
          }
          continue;
        }

        if (!item.sourceId || !sources[item.sourceId]) continue;
        let srcDoc = loadedCache.get(item.sourceId);
        if (!srcDoc) {
          srcDoc = await PDFDocument.load(cloneBytes(sources[item.sourceId].bytes), {
            ignoreEncryption: true,
          });
          loadedCache.set(item.sourceId, srcDoc);
        }

        const [copied] = await out.copyPages(srcDoc, [item.originalIndex]);
        if (item.rotation !== 0) {
          copied.setRotation(degrees((copied.getRotation().angle + item.rotation) % 360));
        }
        out.addPage(copied);
      }

      const outBytes = await out.save({ useObjectStreams: false });
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = primaryFileName.replace(/\.pdf$/i, '') || 'document';

      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_${suffix}.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: primarySizeBytes,
        pageCount: out.getPageCount(),
        warnings: [],
      });
    } catch (err) {
      setError(classifyPdfError(err, primaryFileName));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <input
        ref={insertPdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) handleInsertPdfFiles(files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Organize PDF Pages
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Drag and drop to reorder pages, rotate, duplicate, delete, insert blank sheets or pages from another PDF, and extract selected pages losslessly.
          </p>
        </div>

        {hasDocument && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSources({});
                setPrimaryFileName('');
                setHistory({ past: [], present: [], future: [] });
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              New PDF
            </button>

            {selectedPages.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => buildPdfFromList(selectedPages, 'extracted')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
              >
                <FileOutput className="w-3.5 h-3.5" />
                Extract Selected ({selectedPages.length})
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => buildPdfFromList(pages, 'organized')}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold shadow-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {saving ? 'Building PDF...' : `Save Organized PDF (${pages.length}p)`}
            </button>
          </div>
        )}
      </div>

      {!hasDocument ? (
        <PdfDropzone
          title="Drop a PDF to organize its pages"
          description="Drag to reorder pages, insert blank pages or external PDFs, rotate, duplicate, reverse order, delete, or extract selected pages."
          buttonLabel="Select PDF to Organize"
          error={error}
          loading={loading}
          loadingLabel={loadingLabel}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
          sampleLabel="Try Sample 3-Page Statement"
        />
      ) : (
        <div className="space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200"
            >
              <strong>{error.title}:</strong> {error.message}
            </div>
          )}

          {/* Action Toolbar */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={history.past.length === 0}
                onClick={handleUndo}
                title="Undo"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={history.future.length === 0}
                onClick={handleRedo}
                title="Redo"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

              <button
                type="button"
                onClick={() => insertBlankPage()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-red-600" />
                Add Blank Page
              </button>

              <button
                type="button"
                onClick={() => insertPdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
              >
                <FileInput className="w-3.5 h-3.5 text-red-600" />
                Insert PDF Pages
              </button>

              <button
                type="button"
                onClick={reverseOrder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Reverse Order
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

              <button
                type="button"
                onClick={() => rotateTargeted(-90)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                title={selectedPages.length > 0 ? 'Rotate selected pages left' : 'Rotate all pages left'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {selectedPages.length > 0 ? 'Rotate Selected Left' : 'Rotate All Left'}
              </button>

              <button
                type="button"
                onClick={() => rotateTargeted(90)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                title={selectedPages.length > 0 ? 'Rotate selected pages right' : 'Rotate all pages right'}
              >
                <RotateCw className="w-3.5 h-3.5" />
                {selectedPages.length > 0 ? 'Rotate Selected Right' : 'Rotate All Right'}
              </button>

              {selectedPages.length > 0 && (
                <button
                  type="button"
                  onClick={deleteSelectedPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected ({selectedPages.length})
                </button>
              )}
            </div>

            {/* Selection Presets */}
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums text-slate-500">
                {primaryFileName} · {formatBytes(primarySizeBytes)}
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() => applySelectionPreset('all')}
                className="hover:text-red-600 dark:hover:text-red-400 font-medium"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => applySelectionPreset('odd')}
                className="hover:text-red-600 dark:hover:text-red-400"
              >
                Odd
              </button>
              <button
                type="button"
                onClick={() => applySelectionPreset('even')}
                className="hover:text-red-600 dark:hover:text-red-400"
              >
                Even
              </button>
              <button
                type="button"
                onClick={() => applySelectionPreset('none')}
                className="hover:text-red-600 dark:hover:text-red-400"
              >
                Clear
              </button>
            </div>
          </div>

          {loading && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-3">
              <div className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin" />
              <span>{loadingLabel}</span>
            </div>
          )}

          {/* Drag-and-Drop Page Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {pages.map((p, idx) => (
              <div
                key={p.uid}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIdx !== idx) setDragOverIdx(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIdx === idx) setDragOverIdx(null);
                }}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    movePage(dragIdx, idx);
                  }
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                className={`group rounded-xl border p-3 bg-white dark:bg-slate-900 space-y-2.5 transition-all ${
                  dragOverIdx === idx
                    ? 'border-red-500 ring-2 ring-red-500/40 scale-[1.01]'
                    : p.selected
                      ? 'border-red-500 bg-red-50/30 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Top Card Header: Drag Handle + Select Checkbox */}
                <div className="flex items-center justify-between text-xs">
                  <div className="inline-flex items-center gap-1 cursor-grab text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    <GripVertical className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      Page {idx + 1}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSelect(p.uid)}
                    aria-label={`Select page ${idx + 1}`}
                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                      p.selected
                        ? 'bg-red-600 border-red-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 hover:border-red-400'
                    }`}
                  >
                    {p.selected && <Check className="w-3 h-3" />}
                  </button>
                </div>

                {/* Page Thumbnail */}
                <button
                  type="button"
                  onClick={() => toggleSelect(p.uid)}
                  className="w-full aspect-[3/4] rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center relative"
                >
                  {p.kind === 'blank' ? (
                    <div className="w-full h-full bg-white flex flex-col items-center justify-center text-slate-400 gap-1">
                      <FilePlus2 className="w-5 h-5" />
                      <span className="text-[11px] font-medium">Blank Sheet</span>
                    </div>
                  ) : p.thumbnail ? (
                    <img
                      src={p.thumbnail}
                      alt={`Page ${idx + 1}`}
                      draggable={false}
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                      className="w-full h-full object-contain transition-transform"
                    />
                  ) : (
                    <span className="font-mono text-xs text-slate-400">{p.label}</span>
                  )}
                </button>

                {/* Metadata Line */}
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>{p.label}</span>
                  <span>{p.rotation}°</span>
                </div>

                {/* Per-Page Controls */}
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePage(idx, idx - 1)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      title="Move earlier"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={() => movePage(idx, idx + 1)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      title="Move later"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotatePage(p.uid, 90)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Rotate 90° clockwise"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicatePage(idx)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Duplicate page"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertBlankPage(idx)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Insert blank page after"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pages.length <= 1}
                      onClick={() => deletePage(p.uid)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30"
                      title="Delete page"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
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
