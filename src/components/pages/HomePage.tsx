import React, { useRef } from 'react';
import {
  FileEdit,
  Merge,
  Scissors,
  ArrowRight,
  Upload,
  Sparkles,
  Layers,
  Minimize2,
  FileImage,
  ImagePlus,
  Stamp,
  Hash,
  ScanText,
  GitCompare,
  FileText,
  Table,
  LockOpen,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import type { RouteId } from '../../types/pdf';

interface HomePageProps {
  onNavigate: (route: RouteId) => void;
  onQuickUploadPdf: (file: File) => void;
  onTrySampleInEditor: () => void;
}

const PRIMARY_TOOLS: Array<{
  id: RouteId;
  title: string;
  description: string;
  highlights: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'edit',
    title: 'Edit PDF',
    description:
      'Edit existing PDF text in place with automatic font, size, color, and background detection. Insert images, shapes, annotations, hyperlinks, and visual signatures.',
    highlights: 'Automatic font detection · Layout overflow guard · Non-destructive export',
    Icon: FileEdit,
  },
  {
    id: 'merge',
    title: 'Merge PDF',
    description:
      'Combine multiple PDF documents in exact order. Rearrange via drag and drop, select specific page ranges per document, and rotate sheets before merging.',
    highlights: 'Lossless page copy · Dimension preservation · Metadata retention',
    Icon: Merge,
  },
  {
    id: 'split',
    title: 'Split PDF',
    description:
      'Divide a PDF into separate files by custom page ranges, equal groups, or fixed page counts. Extract or remove pages and download individually or as a ZIP.',
    highlights: '6 split modes · Page preview & rotation · Bulk ZIP download',
    Icon: Scissors,
  },
  {
    id: 'tool-organize',
    title: 'Organize PDF',
    description:
      'Drag and drop to rearrange pages, rotate, duplicate, reverse order, delete unwanted sheets, insert blank pages or external PDFs, and extract selected pages.',
    highlights: 'Drag-and-drop grid · Blank & PDF insert · Bulk select & extract',
    Icon: Layers,
  },
];

const SECONDARY_TOOLS: Array<{
  id: RouteId;
  title: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'tool-compress', title: 'Compress PDF', subtitle: 'Lossless or web-ready reduction', Icon: Minimize2 },
  { id: 'tool-pdf-to-img', title: 'PDF to JPG / PNG', subtitle: 'High-DPI raster export + ZIP', Icon: FileImage },
  { id: 'tool-img-to-pdf', title: 'JPG / PNG to PDF', subtitle: 'Compile images onto A4/Letter', Icon: ImagePlus },
  { id: 'tool-pdf-to-word', title: 'PDF to Word', subtitle: 'Export editable .docx document', Icon: FileText },
  { id: 'tool-word-to-pdf', title: 'Word to PDF', subtitle: 'Convert .docx files to clean PDF', Icon: FileText },
  { id: 'tool-pdf-to-excel', title: 'PDF to Excel / CSV', subtitle: 'Extract table rows & columns', Icon: Table },
  { id: 'tool-ocr', title: 'OCR Scanned PDF', subtitle: 'Local Tesseract text recognition', Icon: ScanText },
  { id: 'tool-compare', title: 'Compare PDFs', subtitle: 'Side-by-side visual & text diff', Icon: GitCompare },
  { id: 'tool-watermark', title: 'Add Watermark', subtitle: 'Centered or tiled text stamps', Icon: Stamp },
  { id: 'tool-page-numbers', title: 'Add Page Numbers', subtitle: 'Header/footer pagination', Icon: Hash },
  { id: 'tool-unlock', title: 'Unlock PDF', subtitle: 'Remove password with authorization', Icon: LockOpen },
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onQuickUploadPdf,
  onTrySampleInEditor,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="bg-slate-50 dark:bg-slate-950">
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onQuickUploadPdf(f);
          e.target.value = '';
        }}
      />

      {/* HERO SECTION */}
      <section className="border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-18 lg:pt-22 lg:pb-22">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tracking-wide">
              Local browser processing · Automatic font preservation · Zero server uploads
            </p>

            <h1
              className="text-4xl sm:text-5xl lg:text-[3.4rem] font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
              style={{ textWrap: 'balance' }}
            >
              Everything You Need to Work With PDF Documents
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
              Edit, merge, split, organize, and manage your PDF documents with professional precision.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Upload PDF to Edit
              </button>

              <button
                type="button"
                onClick={onTrySampleInEditor}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-red-600 dark:text-red-400" />
                Try Sample Statement in Editor
              </button>
            </div>
          </div>

          {/* FOUR PROMINENT PRIMARY FEATURE CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-14">
            {PRIMARY_TOOLS.map(({ id, title, description, highlights, Icon }) => (
              <div
                key={id}
                className="group rounded-2xl bg-slate-50/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 flex flex-col justify-between gap-6 hover:border-red-300 dark:hover:border-red-800 transition-colors"
              >
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-100 dark:border-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                      {title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{highlights}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate(id)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-red-600 dark:hover:bg-red-600 dark:hover:text-white text-sm font-semibold transition-colors"
                  >
                    Open Tool
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AUTOMATIC FONT DETECTION & FORMAT PRESERVATION SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-18">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              Built for True PDF Typography &amp; Layout Preservation
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              PDF documents are precision-positioned page descriptions—not simple word processors. FolioCraft inspects raw PDF font descriptors, fill colors, and surrounding canvas backgrounds before writing a single character.
            </p>
            <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Detects embedded, subset, and standard fonts—and explicitly alerts you whenever metric substitution is required.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Automatically samples underlying cell or banner background colors so edited text blends seamlessly over tinted tables.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Calculates available horizontal space before adjacent columns and offers one-click width expansion or controlled auto-fit sizing.
                </span>
              </li>
            </ul>
            <button
              type="button"
              onClick={onTrySampleInEditor}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
            >
              Test Automatic Font Detection Live
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Concrete Visual Mechanism Diagram */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Font Preservation Engine Inspection
              </span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                Exact Metric Match · Helvetica-Bold
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-medium text-slate-500">Original PDF Span</p>
                <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="font-bold text-slate-900 dark:text-slate-100 text-sm tracking-tight">
                    STATEMENT OF ACCOUNTS
                  </p>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  Arial/Helvetica · 12 pt · Bold · #0F172A · Bg #F1F5F9
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-red-200 dark:border-red-900/60 space-y-2">
                <p className="text-xs font-medium text-red-700 dark:text-red-400">
                  Edited In-Place Output
                </p>
                <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-red-300 dark:border-red-800">
                  <p className="font-bold text-slate-900 dark:text-slate-100 text-sm tracking-tight">
                    STATEMENT OF FINANCIAL ACCOUNTS
                  </p>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  Same Font · 12 pt · Bold · Box Auto-Expanded (+68 pt)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-center">
              <div>
                <p className="text-lg font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  100%
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Browser-local processing</p>
              </div>
              <div>
                <p className="text-lg font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  15+
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Operational PDF tools</p>
              </div>
              <div>
                <p className="text-lg font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  0 KB
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Uploaded to external servers</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ADDITIONAL WORKING PDF TOOLS GRID */}
      <section className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Complete Document Management Toolkit
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Every listed tool runs real client-side PDF processing—no dead buttons or fake demos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tools')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
            >
              Browse All Tools
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SECONDARY_TOOLS.map(({ id, title, subtitle, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className="group p-5 rounded-xl bg-slate-50/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-300 dark:hover:border-red-800 text-left transition-colors flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 group-hover:text-red-600 dark:group-hover:text-red-400 flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* PRIVACY & SECURITY STRIP */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-2xl bg-slate-900 dark:bg-slate-900 border border-slate-800 text-slate-100 p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Privacy-First Local Architecture</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white">
              Confidential Financial &amp; Legal Documents Stay on Your Device
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              FolioCraft executes PDF rendering, editing, merging, splitting, conversion, and Tesseract OCR directly inside your browser&apos;s memory. No files are stored on remote servers, and your original file is never overwritten.
            </p>
          </div>
          <div className="lg:col-span-4 flex lg:justify-end">
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="px-5 py-3 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Read Security Architecture
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
