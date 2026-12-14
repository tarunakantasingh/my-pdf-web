import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Undo2,
  Redo2,
  Save,
  Download,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Search,
  Layers,
  Type,
  Image as ImageIcon,
  Highlighter,
  PenTool,
  Shapes,
  MousePointer2,
  Heading1,
  AlignLeft,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  Pencil,
  MessageSquare,
  StickyNote,
  Link2,
  Underline,
  Strikethrough,
  AlertTriangle,
  ScanText,
  Printer,
  FileUp,
  Trash2,
  Hash,
  Stamp,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import {
  analyzePdfPage,
  disposePdfDocument,
  loadPdfDocument,
  renderPageThumbnailDataUrl,
} from '../../lib/pdfAnalyzer';
import { exportEditedPdf } from '../../lib/pdfExporter';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  formatBytes,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type {
  AddedTextElement,
  AnnotationElement,
  DetectedImageRegion,
  DetectedTextSpan,
  EditorSnapshot,
  ExportResult,
  ImageElement,
  PageAnalysis,
  PdfErrorInfo,
  RouteId,
} from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';
import { SignatureModal } from '../common/SignatureModal';
import {
  EditorPropertiesPanel,
  type SelectedEditorItem,
} from './EditorPropertiesPanel';
import { PdfPageCanvas, type ActiveCanvasTool } from './PdfPageCanvas';

type LeftTab = 'pages' | 'text' | 'images' | 'annotations' | 'signatures' | 'shapes';

interface PdfEditorWorkspaceProps {
  initialFile?: { bytes: Uint8Array; fileName: string } | null;
  onClearInitialFile?: () => void;
  onNavigate?: (route: RouteId) => void;
}

const DEFAULT_SNAPSHOT: EditorSnapshot = {
  textSpansByPage: {},
  detectedImagesByPage: {},
  addedTexts: [],
  images: [],
  annotations: [],
  pageRotations: {},
  watermark: {
    enabled: false,
    text: 'CONFIDENTIAL',
    color: '#94a3b8',
    opacity: 0.25,
    fontSize: 44,
    rotation: 45,
    position: 'center',
  },
  pageNumbers: {
    enabled: false,
    format: 'page-of',
    position: 'bottom-center',
    startNumber: 1,
    fontSize: 10,
    color: '#475569',
    margin: 22,
  },
};

export const PdfEditorWorkspace: React.FC<PdfEditorWorkspaceProps> = ({
  initialFile,
  onClearInitialFile,
  onNavigate,
}) => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagesMeta, setPagesMeta] = useState<PageAnalysis[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1.15);

  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('Analyzing PDF fonts and layout...');
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [pendingProtectedFile, setPendingProtectedFile] = useState<{
    bytes: Uint8Array;
    fileName: string;
    errorText?: string;
  } | null>(null);

  // Undo / Redo History
  const [history, setHistory] = useState<{
    past: EditorSnapshot[];
    present: EditorSnapshot;
    future: EditorSnapshot[];
  }>({
    past: [],
    present: DEFAULT_SNAPSHOT,
    future: [],
  });

  const [leftTab, setLeftTab] = useState<LeftTab>('pages');
  const [activeTool, setActiveTool] = useState<ActiveCanvasTool>('select');
  const [drawColor, setDrawColor] = useState('#dc2626');
  const [selected, setSelected] = useState<SelectedEditorItem>(null);
  const [showTextGuides, setShowTextGuides] = useState(true);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);

  // Modals & export state
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const imageUploadRef = useRef<HTMLInputElement>(null);
  const openNewPdfRef = useRef<HTMLInputElement>(null);

  const snapshot = history.present;

  const commitChange = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    setHistory((h) => {
      const next = updater(h.present);
      return {
        past: [...h.past.slice(-39), h.present],
        present: next,
        future: [],
      };
    });
  }, []);

  const updatePresentSilent = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    setHistory((h) => ({
      ...h,
      present: updater(h.present),
    }));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      return {
        past: [...h.past, h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
  }, []);

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Y / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !isInput) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setActiveTool('select');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Open & analyze PDF document
  const openPdfBytes = useCallback(
    async (bytes: Uint8Array, name: string, password?: string) => {
      setLoading(true);
      setError(null);
      setLoadingLabel('Inspecting PDF structure, fonts, and text layers...');

      try {
        const doc = await loadPdfDocument(bytes, password);
        const total = doc.numPages;
        const analyzedPages: PageAnalysis[] = [];
        const spansByPage: Record<number, DetectedTextSpan[]> = {};
        const imgsByPage: Record<number, DetectedImageRegion[]> = {};

        for (let i = 0; i < total; i++) {
          setLoadingLabel(`Analyzing page ${i + 1} of ${total} (font & color detection)...`);
          const meta = await analyzePdfPage(doc, i);
          analyzedPages.push(meta);
          spansByPage[i] = meta.textSpans;
          imgsByPage[i] = meta.detectedImages;
        }

        disposePdfDocument(pdfDoc);
        setPdfDoc(doc);
        setOriginalBytes(bytes);
        setFileName(name);
        setPagesMeta(analyzedPages);
        setThumbnails({});
        setCurrentPage(0);
        setSelected(null);
        setPendingProtectedFile(null);
        setActiveTool('select');
        setHistory({
          past: [],
          present: {
            ...DEFAULT_SNAPSHOT,
            textSpansByPage: spansByPage,
            detectedImagesByPage: imgsByPage,
          },
          future: [],
        });

        // Generate thumbnails progressively in background so UI opens immediately
        const thumbLimit = Math.min(total, 30);
        for (let i = 0; i < thumbLimit; i++) {
          renderPageThumbnailDataUrl(doc, i, 150)
            .then((url) => {
              setThumbnails((prev) => ({ ...prev, [i]: url }));
            })
            .catch(() => {});
        }
      } catch (err) {
        const classified = classifyPdfError(err, name);
        if (classified.code === 'PASSWORD_REQUIRED' || classified.code === 'INCORRECT_PASSWORD') {
          setPendingProtectedFile({
            bytes,
            fileName: name,
            errorText:
              classified.code === 'INCORRECT_PASSWORD' ? classified.message : undefined,
          });
        } else {
          setError(classified);
        }
      } finally {
        setLoading(false);
      }
    },
    [pdfDoc]
  );

  // Load initial file passed from Homepage Upload button
  useEffect(() => {
    if (initialFile) {
      openPdfBytes(initialFile.bytes, initialFile.fileName);
      onClearInitialFile?.();
    }
  }, [initialFile, openPdfBytes, onClearInitialFile]);

  const handleFilesSelected = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    try {
      const bytes = await validateAndReadPdfFile(file);
      await openPdfBytes(bytes, file.name);
    } catch (err) {
      setError(classifyPdfError(err, file.name));
    }
  };

  const handleLoadSample = async () => {
    setLoading(true);
    setLoadingLabel('Generating sample Statement of Accounts PDF...');
    try {
      const sample = await createSampleFinancialPdf();
      await openPdfBytes(sample.bytes, sample.fileName);
    } catch (err) {
      setError(classifyPdfError(err));
      setLoading(false);
    }
  };

  // Search matches across all pages
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ pageIndex: number; spanId: string }> = [];
    for (let p = 0; p < pagesMeta.length; p++) {
      const spans = snapshot.textSpansByPage[p] || [];
      for (const s of spans) {
        if (!s.deleted && s.text.toLowerCase().includes(q)) {
          results.push({ pageIndex: p, spanId: s.id });
        }
      }
    }
    return results;
  }, [searchQuery, pagesMeta.length, snapshot.textSpansByPage]);

  const jumpToSearchMatch = (nextIdx: number) => {
    if (searchMatches.length === 0) return;
    const wrapped = (nextIdx + searchMatches.length) % searchMatches.length;
    setSearchMatchIdx(wrapped);
    const match = searchMatches[wrapped];
    setCurrentPage(match.pageIndex);
    setSelected({ kind: 'detected-text', id: match.spanId });
  };

  // Element mutation handlers
  const handleSampledSpans = useCallback(
    (pageIndex: number, updated: DetectedTextSpan[]) => {
      updatePresentSilent((prev) => ({
        ...prev,
        textSpansByPage: {
          ...prev.textSpansByPage,
          [pageIndex]: updated,
        },
      }));
    },
    [updatePresentSilent]
  );

  const handleUpdateDetectedSpan = useCallback(
    (id: string, patch: Partial<DetectedTextSpan>) => {
      commitChange((prev) => {
        const list = prev.textSpansByPage[currentPage] || [];
        return {
          ...prev,
          textSpansByPage: {
            ...prev.textSpansByPage,
            [currentPage]: list.map((s) => (s.id === id ? { ...s, ...patch } : s)),
          },
        };
      });
    },
    [commitChange, currentPage]
  );

  const handleResetDetectedSpan = (id: string) => {
    const originalMeta = pagesMeta[currentPage]?.textSpans.find((s) => s.id === id);
    if (!originalMeta) return;
    commitChange((prev) => {
      const list = prev.textSpansByPage[currentPage] || [];
      return {
        ...prev,
        textSpansByPage: {
          ...prev.textSpansByPage,
          [currentPage]: list.map((s) =>
            s.id === id
              ? {
                  ...originalMeta,
                  backgroundColor: s.backgroundColor,
                  modified: false,
                  deleted: false,
                }
              : s
          ),
        },
      };
    });
  };

  const handleDeleteDetectedSpan = (id: string) => {
    handleUpdateDetectedSpan(id, { deleted: true, modified: true });
  };

  const addNewTextElement = (kind: AddedTextElement['kind']) => {
    const id = `added-txt-${Date.now()}`;
    const preset: Record<
      AddedTextElement['kind'],
      { text: string; fontSize: number; weight: 'normal' | 'bold'; w: number; h: number; bg: string | null; border: string | null }
    > = {
      text: { text: 'New text block', fontSize: 12, weight: 'normal', w: 180, h: 28, bg: null, border: null },
      heading: { text: 'Section Heading', fontSize: 18, weight: 'bold', w: 240, h: 34, bg: null, border: null },
      paragraph: {
        text: 'Enter paragraph content here. Drag handles to adjust width and wrap lines automatically.',
        fontSize: 10.5,
        weight: 'normal',
        w: 320,
        h: 72,
        bg: null,
        border: null,
      },
      textbox: {
        text: 'Highlighted callout text box',
        fontSize: 11,
        weight: 'normal',
        w: 220,
        h: 54,
        bg: '#f8fafc',
        border: '#94a3b8',
      },
    };
    const p = preset[kind];
    const newEl: AddedTextElement = {
      id,
      pageIndex: currentPage,
      kind,
      text: p.text,
      x: 72,
      y: 120,
      width: p.w,
      height: p.h,
      fontSize: p.fontSize,
      fontFamily: 'Helvetica',
      cssFontFamily: 'Helvetica, Arial, sans-serif',
      pdfFontCategory: 'helvetica',
      fontWeight: p.weight,
      fontStyle: 'normal',
      underline: false,
      color: '#0f172a',
      backgroundColor: p.bg,
      borderColor: p.border,
      align: 'left',
      letterSpacing: 0,
      lineHeight: 1.35,
      rotation: 0,
    };
    commitChange((prev) => ({ ...prev, addedTexts: [...prev.addedTexts, newEl] }));
    setSelected({ kind: 'added-text', id });
    setActiveTool('select');
  };

  const handleInsertImageFile = (file: File, targetRect?: { x: number; y: number; width: number; height: number }) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const defaultW = targetRect?.width ?? Math.min(220, img.naturalWidth);
        const defaultH = targetRect?.height ?? Math.round(defaultW / aspect);
        const id = `img-${Date.now()}`;
        const newImg: ImageElement = {
          id,
          pageIndex: currentPage,
          dataUrl,
          mimeType: file.type || 'image/png',
          fileName: file.name,
          x: targetRect?.x ?? 90,
          y: targetRect?.y ?? 140,
          width: defaultW,
          height: defaultH,
          rotation: 0,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          crop: { x: 0, y: 0, w: 1, h: 1 },
          opacity: 1,
        };
        commitChange((prev) => ({ ...prev, images: [...prev.images, newImg] }));
        setSelected({ kind: 'image', id });
        setActiveTool('select');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleReplaceImageFile = (id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        commitChange((prev) => ({
          ...prev,
          images: prev.images.map((item) =>
            item.id === id
              ? {
                  ...item,
                  dataUrl,
                  fileName: file.name,
                  mimeType: file.type || 'image/png',
                  naturalWidth: img.naturalWidth,
                  naturalHeight: img.naturalHeight,
                  crop: { x: 0, y: 0, w: 1, h: 1 },
                }
              : item
          ),
        }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleReplaceDetectedImage = (region: DetectedImageRegion, file: File) => {
    // Cover original PDF image and place new image in exact same bounding box!
    commitChange((prev) => ({
      ...prev,
      detectedImagesByPage: {
        ...prev.detectedImagesByPage,
        [currentPage]: (prev.detectedImagesByPage[currentPage] || []).map((r) =>
          r.id === region.id ? { ...r, deleted: true } : r
        ),
      },
    }));
    handleInsertImageFile(file, {
      x: region.x,
      y: region.y,
      width: region.width,
      height: region.height,
    });
  };

  const handleAddPresetAnnotation = (
    type: 'comment' | 'sticky-note' | 'hyperlink'
  ) => {
    const id = `annot-${Date.now()}`;
    const base: AnnotationElement = {
      id,
      pageIndex: currentPage,
      type,
      x: 110,
      y: 160,
      width: type === 'hyperlink' ? 180 : 165,
      height: type === 'hyperlink' ? 22 : 70,
      color: type === 'sticky-note' ? '#eab308' : '#0284c7',
      opacity: 1,
      strokeWidth: 1.5,
      noteText:
        type === 'sticky-note'
          ? 'Review this section before final sign-off.'
          : type === 'comment'
            ? 'Verified figures against ledger.'
            : undefined,
      author: type === 'comment' ? 'Reviewer' : undefined,
      url: type === 'hyperlink' ? 'https://example.com' : undefined,
      linkLabel: type === 'hyperlink' ? 'Reference Link' : undefined,
    };
    commitChange((prev) => ({ ...prev, annotations: [...prev.annotations, base] }));
    setSelected({ kind: 'annotation', id });
    setActiveTool('select');
  };

  const handlePlaceSignature = (
    dataUrl: string,
    kind: 'visual-drawn' | 'visual-typed' | 'visual-uploaded'
  ) => {
    const id = `sig-${Date.now()}`;
    const sigAnnot: AnnotationElement = {
      id,
      pageIndex: currentPage,
      type: 'signature',
      x: 100,
      y: Math.max(100, (pagesMeta[currentPage]?.height || 792) - 240),
      width: 170,
      height: 58,
      color: '#0f172a',
      opacity: 1,
      strokeWidth: 1,
      signatureDataUrl: dataUrl,
      signatureKind: kind,
    };
    commitChange((prev) => ({ ...prev, annotations: [...prev.annotations, sigAnnot] }));
    setSelected({ kind: 'annotation', id });
    setShowSignatureModal(false);
    setActiveTool('select');
  };

  const handleExportPdf = async (mode: 'preview' | 'quick-save' = 'preview') => {
    if (!originalBytes) return;
    setExporting(true);
    setError(null);
    try {
      const baseName = fileName.replace(/\.pdf$/i, '') || 'document';
      const out = await exportEditedPdf({
        originalBytes,
        originalFileName: fileName,
        outputFileName: `${baseName}_edited.pdf`,
        pagesMeta,
        snapshot,
      });
      if (mode === 'quick-save') {
        setSaveNotice(`Saved edited copy (${formatBytes(out.sizeBytes)}) ready for download.`);
        setTimeout(() => setSaveNotice(null), 4000);
      }
      setExportResult(out);
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    } finally {
      setExporting(false);
    }
  };

  const currentMeta = pagesMeta[currentPage];
  const currentSpans = snapshot.textSpansByPage[currentPage] || [];
  const currentDetectedImgs = snapshot.detectedImagesByPage[currentPage] || [];
  const currentAddedTexts = snapshot.addedTexts.filter((t) => t.pageIndex === currentPage);
  const currentImages = snapshot.images.filter((img) => img.pageIndex === currentPage);
  const currentAnnotations = snapshot.annotations.filter((a) => a.pageIndex === currentPage);
  const currentExtraRot = snapshot.pageRotations[currentPage] || 0;

  // Lookup selected objects for Right Properties Sidebar
  const selectedDetectedSpan =
    selected?.kind === 'detected-text'
      ? currentSpans.find((s) => s.id === selected.id)
      : undefined;
  const selectedAddedText =
    selected?.kind === 'added-text'
      ? currentAddedTexts.find((t) => t.id === selected.id)
      : undefined;
  const selectedImage =
    selected?.kind === 'image' ? currentImages.find((i) => i.id === selected.id) : undefined;
  const selectedDetectedImg =
    selected?.kind === 'detected-image'
      ? currentDetectedImgs.find((i) => i.id === selected.id)
      : undefined;
  const selectedAnnotation =
    selected?.kind === 'annotation'
      ? currentAnnotations.find((a) => a.id === selected.id)
      : undefined;

  // Empty / Upload State
  if (!pdfDoc || !originalBytes) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="text-center space-y-2.5 max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Edit PDF With Automatic Font Detection
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Select existing text to inspect its detected font family, weight, size, color, and edit in place while preserving original layout, tables, and shaded backgrounds.
          </p>
        </div>

        <PdfDropzone
          title="Drop a PDF to open the editor"
          description="Edit text, insert or replace images, annotate, add shapes, place visual signatures, watermarks, hyperlinks, and page numbers."
          buttonLabel="Upload PDF to Edit"
          error={error}
          loading={loading}
          loadingLabel={loadingLabel}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
          sampleLabel="Try Sample Statement of Accounts"
          passwordPrompt={
            pendingProtectedFile
              ? {
                  fileName: pendingProtectedFile.fileName,
                  errorText: pendingProtectedFile.errorText,
                  onSubmit: (pw) =>
                    openPdfBytes(pendingProtectedFile.bytes, pendingProtectedFile.fileName, pw),
                  onCancel: () => setPendingProtectedFile(null),
                }
              : null
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 text-sm">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              Font Forensics &amp; Transparency
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Detects embedded, subset, and standard fonts. Whenever exact glyph reproduction requires substitution, you are warned explicitly—never silently replaced.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              Smart Background Sampling
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Samples the exact underlying canvas color behind edited text so replacements on tinted headers or table cells match without breaking borders.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              Non-Destructive Local Export
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Original uploaded documents remain completely untouched in memory and always export as a separate downloadable PDF copy.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Active Commercial PDF Editor Workspace
  return (
    <div className="flex flex-col h-[calc(100vh-64px)] min-h-[640px] bg-slate-100 dark:bg-slate-950 overflow-hidden">
      {/* Hidden inputs for inserting images or opening another PDF */}
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleInsertImageFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={openNewPdfRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFilesSelected([f]);
          e.target.value = '';
        }}
      />

      {/* TOP EDITOR TOOLBAR */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0">
        {/* Left: Document title + Undo/Redo */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openNewPdfRef.current?.click()}
            title="Open another PDF"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span className="max-w-[140px] truncate">{fileName}</span>
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => setActiveTool('select')}
            title="Select & Edit Text (Esc)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              activeTool === 'select'
                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Select
          </button>

          <button
            type="button"
            onClick={() => setShowTextGuides((v) => !v)}
            title="Toggle editable text box outlines"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              showTextGuides
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Guides
          </button>
        </div>

        {/* Center: Page Navigation, Zoom, Rotate, Search */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={currentPage <= 0}
            onClick={() => {
              setCurrentPage((p) => Math.max(0, p - 1));
              setSelected(null);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums px-1.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
            Page {currentPage + 1} / {pagesMeta.length}
          </span>
          <button
            type="button"
            disabled={currentPage >= pagesMeta.length - 1}
            onClick={() => {
              setCurrentPage((p) => Math.min(pagesMeta.length - 1, p + 1));
              setSelected(null);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums w-11 text-center text-slate-700 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() =>
              commitChange((prev) => ({
                ...prev,
                pageRotations: {
                  ...prev.pageRotations,
                  [currentPage]: ((prev.pageRotations[currentPage] || 0) + 90) % 360,
                },
              }))
            }
            title="Rotate current page 90° clockwise"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            title="Search text inside PDF"
            className={`p-1.5 rounded-lg ${
              searchOpen
                ? 'bg-red-50 dark:bg-red-950/50 text-red-600'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Save, Print, Download */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExportPdf('quick-save')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExportPdf('preview')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Building PDF...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Collapsible Full-Text Search Bar */}
      {searchOpen && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 bg-slate-50 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') jumpToSearchMatch(searchMatchIdx + (e.shiftKey ? -1 : 1));
              }}
              placeholder="Search text across all PDF pages..."
              className="w-full px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono tabular-nums text-slate-500">
              {searchMatches.length > 0
                ? `${searchMatchIdx + 1} of ${searchMatches.length} matches`
                : searchQuery
                  ? 'No matches'
                  : 'Type to search'}
            </span>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => jumpToSearchMatch(searchMatchIdx - 1)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => jumpToSearchMatch(searchMatchIdx + 1)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {saveNotice && (
        <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* MAIN 3-PANE WORKSPACE */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT SIDEBAR: Navigation Rail + Contextual Drawer */}
        <aside className="flex shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
          {/* Icon Rail */}
          <div className="w-14 flex flex-col items-center py-3 gap-1.5 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
            {(
              [
                { id: 'pages', label: 'Pages', Icon: Layers },
                { id: 'text', label: 'Text', Icon: Type },
                { id: 'images', label: 'Images', Icon: ImageIcon },
                { id: 'annotations', label: 'Annotate', Icon: Highlighter },
                { id: 'signatures', label: 'Sign', Icon: PenTool },
                { id: 'shapes', label: 'Shapes', Icon: Shapes },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                className={`w-11 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-medium transition-colors ${
                  leftTab === id
                    ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Left Panel Drawer */}
          <div className="w-56 hidden md:flex flex-col overflow-y-auto p-3 space-y-3">
            {leftTab === 'pages' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Page Thumbnails
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {pagesMeta.length}p
                  </span>
                </div>
                <div className="space-y-3">
                  {pagesMeta.map((pm, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentPage(idx);
                        setSelected(null);
                      }}
                      className={`w-full p-2 rounded-xl border text-left transition-colors ${
                        currentPage === idx
                          ? 'border-red-500 bg-red-50/50 dark:bg-red-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="aspect-[3/4] w-full bg-white rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center mb-1.5">
                        {thumbnails[idx] ? (
                          <img
                            src={thumbnails[idx]}
                            alt={`Page ${idx + 1}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-slate-400 font-mono">Page {idx + 1}</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Page {idx + 1}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {Math.round(pm.width)}×{Math.round(pm.height)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {leftTab === 'text' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Insert Text Elements
                  </h3>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => addNewTextElement('text')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-left"
                    >
                      <Type className="w-4 h-4 text-red-600" />
                      Add New Text
                    </button>
                    <button
                      type="button"
                      onClick={() => addNewTextElement('heading')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-left"
                    >
                      <Heading1 className="w-4 h-4 text-red-600" />
                      Add Heading
                    </button>
                    <button
                      type="button"
                      onClick={() => addNewTextElement('paragraph')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-left"
                    >
                      <AlignLeft className="w-4 h-4 text-red-600" />
                      Add Paragraph
                    </button>
                    <button
                      type="button"
                      onClick={() => addNewTextElement('textbox')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-left"
                    >
                      <Square className="w-4 h-4 text-red-600" />
                      Add Styled Text Box
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitChange((prev) => ({
                          ...prev,
                          pageNumbers: { ...prev.pageNumbers, enabled: !prev.pageNumbers.enabled },
                        }))
                      }
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-left ${
                        snapshot.pageNumbers.enabled
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Hash className="w-4 h-4 text-red-600" />
                      {snapshot.pageNumbers.enabled ? 'Page Numbers: On' : 'Insert Page Numbers'}
                    </button>
                  </div>
                </div>

                {/* Detected Fonts Inventory */}
                {currentMeta && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Detected Fonts (Page {currentPage + 1})
                    </h4>
                    {currentMeta.uniqueFonts.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        No native text fonts detected on this page.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {currentMeta.uniqueFonts.map((f, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 text-[11px]"
                          >
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {f.cleanFontFamily}
                            </div>
                            <div className="text-slate-500 flex items-center justify-between mt-0.5">
                              <span>
                                {f.fontWeight === 'bold' ? 'Bold' : 'Regular'}
                                {f.fontStyle === 'italic' ? ' Italic' : ''}
                              </span>
                              <span
                                className={
                                  f.matchStatus === 'exact'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }
                              >
                                {f.matchStatus === 'exact' ? 'Exact' : 'Substituted'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'images' && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Image Tools
                </h3>
                <button
                  type="button"
                  onClick={() => imageUploadRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  <ImageIcon className="w-4 h-4" />
                  Insert Image (JPG/PNG/WebP)
                </button>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Inserted on Page {currentPage + 1} ({currentImages.length})
                  </p>
                  {currentImages.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setSelected({ kind: 'image', id: img.id })}
                      className="w-full flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.fileName}
                        className="w-8 h-8 rounded object-cover shrink-0 bg-slate-100"
                      />
                      <span className="text-xs truncate text-slate-800 dark:text-slate-200">
                        {img.fileName}
                      </span>
                    </button>
                  ))}
                </div>

                {currentDetectedImgs.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Detected PDF Images ({currentDetectedImgs.length})
                    </p>
                    {currentDetectedImgs.map((reg, idx) => (
                      <button
                        key={reg.id}
                        type="button"
                        onClick={() => setSelected({ kind: 'detected-image', id: reg.id })}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between"
                      >
                        <span>Image #{idx + 1}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {Math.round(reg.width)}×{Math.round(reg.height)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'annotations' && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Markup &amp; Annotations
                </h3>
                <div className="space-y-1.5">
                  {(
                    [
                      { tool: 'highlight', label: 'Highlight Area', Icon: Highlighter },
                      { tool: 'underline', label: 'Underline Markup', Icon: Underline },
                      { tool: 'strikethrough', label: 'Strike-through', Icon: Strikethrough },
                    ] as const
                  ).map(({ tool, label, Icon }) => (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => setActiveTool(tool)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${
                        activeTool === tool
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleAddPresetAnnotation('comment')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    <MessageSquare className="w-4 h-4 text-sky-600" />
                    Add Comment Box
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddPresetAnnotation('sticky-note')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    <StickyNote className="w-4 h-4 text-amber-500" />
                    Add Sticky Note
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddPresetAnnotation('hyperlink')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    <Link2 className="w-4 h-4 text-blue-600" />
                    Insert Hyperlink
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitChange((prev) => ({
                        ...prev,
                        watermark: { ...prev.watermark, enabled: !prev.watermark.enabled },
                      }))
                    }
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${
                      snapshot.watermark.enabled
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Stamp className="w-4 h-4 text-red-600" />
                    {snapshot.watermark.enabled ? 'Watermark: Active' : 'Add Watermark'}
                  </button>
                </div>

                {currentAnnotations.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        Page Annotations ({currentAnnotations.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          commitChange((prev) => ({
                            ...prev,
                            annotations: prev.annotations.filter((a) => a.pageIndex !== currentPage),
                          }))
                        }
                        className="text-red-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Clear Page
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {leftTab === 'signatures' && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Signatures
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSignatureModal(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  <PenTool className="w-4 h-4" />
                  Create Visual Signature
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Places a drawn, typed, or uploaded signature graphic on the page. Visual signatures are distinct from PKI/X.509 cryptographic digital certificates.
                </p>
              </div>
            )}

            {leftTab === 'shapes' && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Shapes &amp; Freehand
                </h3>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Stroke Color</span>
                  <input
                    type="color"
                    value={drawColor}
                    onChange={(e) => setDrawColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="space-y-1.5">
                  {(
                    [
                      { tool: 'rect', label: 'Rectangle', Icon: Square },
                      { tool: 'ellipse', label: 'Circle / Ellipse', Icon: Circle },
                      { tool: 'line', label: 'Straight Line', Icon: Minus },
                      { tool: 'arrow', label: 'Arrow Pointer', Icon: ArrowUpRight },
                      { tool: 'freehand', label: 'Freehand Draw', Icon: Pencil },
                    ] as const
                  ).map(({ tool, label, Icon }) => (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => setActiveTool(tool)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${
                        activeTool === tool
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {label}
                    </button>
                  ))}
                </div>
                {activeTool !== 'select' && (
                  <p className="text-[11px] text-slate-500">
                    Click and drag directly on the PDF page to draw. Press Esc to return to Select mode.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* CENTRAL WORKSPACE CANVAS */}
        <main className="flex-1 min-w-0 overflow-auto bg-slate-200/75 dark:bg-slate-950 p-4 sm:p-8 flex flex-col items-center gap-4">
          {/* Scanned PDF Warning Banner */}
          {currentMeta?.isLikelyScanned && (
            <div className="w-full max-w-2xl p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Scanned Image Page Detected</p>
                  <p className="text-[11px] mt-0.5">
                    This page contains little or no native text layer. Run OCR to extract editable text (note: OCR-based editing may not reproduce original typography identically).
                  </p>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('tool-ocr')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium whitespace-nowrap"
                >
                  <ScanText className="w-3.5 h-3.5" />
                  Open OCR Tool
                </button>
              )}
            </div>
          )}

          {/* Active Drawing Mode Banner */}
          {activeTool !== 'select' && (
            <div className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs flex items-center gap-3 shadow-sm">
              <span>
                Drawing mode: <strong className="capitalize">{activeTool}</strong> — drag on page
              </span>
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className="underline text-red-300 hover:text-red-200"
              >
                Done (Esc)
              </button>
            </div>
          )}

          {currentMeta && (
            <PdfPageCanvas
              pdfDoc={pdfDoc}
              pageIndex={currentPage}
              pageWidth={currentMeta.width}
              pageHeight={currentMeta.height}
              totalPages={pagesMeta.length}
              zoom={zoom}
              extraRotation={currentExtraRot}
              activeTool={activeTool}
              drawColor={drawColor}
              spans={currentSpans}
              detectedImages={currentDetectedImgs}
              addedTexts={currentAddedTexts}
              images={currentImages}
              annotations={currentAnnotations}
              watermark={snapshot.watermark}
              pageNumbers={snapshot.pageNumbers}
              selected={selected}
              searchQuery={searchQuery}
              activeSearchSpanId={searchMatches[searchMatchIdx]?.spanId || null}
              showTextGuides={showTextGuides}
              onSelect={setSelected}
              onSampledSpans={handleSampledSpans}
              onUpdateDetectedSpan={handleUpdateDetectedSpan}
              onUpdateAddedText={(id, patch) =>
                commitChange((prev) => ({
                  ...prev,
                  addedTexts: prev.addedTexts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                }))
              }
              onUpdateImage={(id, patch) =>
                commitChange((prev) => ({
                  ...prev,
                  images: prev.images.map((i) => (i.id === id ? { ...i, ...patch } : i)),
                }))
              }
              onUpdateAnnotation={(id, patch) =>
                commitChange((prev) => ({
                  ...prev,
                  annotations: prev.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
                }))
              }
              onAddAnnotation={(annot) => {
                commitChange((prev) => ({
                  ...prev,
                  annotations: [...prev.annotations, annot],
                }));
                setSelected({ kind: 'annotation', id: annot.id });
              }}
            />
          )}

          {/* Compact Bottom Quick Controls for Mobile / Quick Print */}
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-2">
            <span className="font-mono tabular-nums">
              {currentMeta ? `${Math.round(currentMeta.width)} × ${Math.round(currentMeta.height)} pt` : ''}
            </span>
            <span>·</span>
            <span>Click any text to inspect detected font; double-click to edit inline</span>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleExportPdf('preview')}
              className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Preview
            </button>
          </div>
        </main>

        {/* RIGHT SIDEBAR: Properties Inspector */}
        <aside className="w-72 hidden lg:block shrink-0 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto">
          <EditorPropertiesPanel
            selected={selected}
            pageMeta={currentMeta}
            detectedSpan={selectedDetectedSpan}
            addedText={selectedAddedText}
            imageEl={selectedImage}
            detectedImg={selectedDetectedImg}
            annotation={selectedAnnotation}
            watermark={snapshot.watermark}
            pageNumbers={snapshot.pageNumbers}
            onUpdateDetectedSpan={handleUpdateDetectedSpan}
            onResetDetectedSpan={handleResetDetectedSpan}
            onDeleteDetectedSpan={handleDeleteDetectedSpan}
            onUpdateAddedText={(id, patch) =>
              commitChange((prev) => ({
                ...prev,
                addedTexts: prev.addedTexts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
              }))
            }
            onDeleteAddedText={(id) => {
              commitChange((prev) => ({
                ...prev,
                addedTexts: prev.addedTexts.filter((t) => t.id !== id),
              }));
              setSelected(null);
            }}
            onUpdateImage={(id, patch) =>
              commitChange((prev) => ({
                ...prev,
                images: prev.images.map((i) => (i.id === id ? { ...i, ...patch } : i)),
              }))
            }
            onReplaceImageFile={handleReplaceImageFile}
            onDeleteImage={(id) => {
              commitChange((prev) => ({
                ...prev,
                images: prev.images.filter((i) => i.id !== id),
              }));
              setSelected(null);
            }}
            onUpdateDetectedImage={(id, patch) =>
              commitChange((prev) => ({
                ...prev,
                detectedImagesByPage: {
                  ...prev.detectedImagesByPage,
                  [currentPage]: (prev.detectedImagesByPage[currentPage] || []).map((r) =>
                    r.id === id ? { ...r, ...patch } : r
                  ),
                },
              }))
            }
            onReplaceDetectedImage={handleReplaceDetectedImage}
            onUpdateAnnotation={(id, patch) =>
              commitChange((prev) => ({
                ...prev,
                annotations: prev.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
              }))
            }
            onDeleteAnnotation={(id) => {
              commitChange((prev) => ({
                ...prev,
                annotations: prev.annotations.filter((a) => a.id !== id),
              }));
              setSelected(null);
            }}
            onUpdateWatermark={(patch) =>
              commitChange((prev) => ({
                ...prev,
                watermark: { ...prev.watermark, ...patch },
              }))
            }
            onUpdatePageNumbers={(patch) =>
              commitChange((prev) => ({
                ...prev,
                pageNumbers: { ...prev.pageNumbers, ...patch },
              }))
            }
          />
        </aside>
      </div>

      {/* Modals */}
      {showSignatureModal && (
        <SignatureModal
          onConfirm={handlePlaceSignature}
          onClose={() => setShowSignatureModal(false)}
        />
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
