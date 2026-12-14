import React, { useState } from 'react';
import {
  FileEdit,
  Merge,
  Scissors,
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
  Lock,
  Eraser,
  ArrowRight,
} from 'lucide-react';
import type { RouteId } from '../../types/pdf';

type ToolCategory = 'all' | 'edit-organize' | 'convert' | 'review-security';

interface ToolDirectoryItem {
  id: RouteId | 'coming-protect' | 'coming-remove-watermark';
  title: string;
  description: string;
  category: Exclude<ToolCategory, 'all'>;
  status: 'operational' | 'coming_soon';
  statusNote?: string;
  Icon: React.FC<{ className?: string }>;
}

const ALL_TOOLS: ToolDirectoryItem[] = [
  {
    id: 'edit',
    title: 'Edit PDF',
    description: 'Edit existing text with automatic font detection, add images, annotations, shapes, hyperlinks, and visual signatures.',
    category: 'edit-organize',
    status: 'operational',
    Icon: FileEdit,
  },
  {
    id: 'merge',
    title: 'Merge PDF',
    description: 'Combine multiple PDFs in custom order, pick specific page ranges, and rotate individual pages losslessly.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Merge,
  },
  {
    id: 'split',
    title: 'Split PDF',
    description: 'Split every page, by custom ranges, equal groups, fixed intervals, or extract/remove pages with ZIP export.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Scissors,
  },
  {
    id: 'tool-organize',
    title: 'Organize, Rotate & Delete Pages',
    description: 'Visual page grid to rearrange, rotate 90° CW/CCW, and delete unwanted pages from any PDF.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Layers,
  },
  {
    id: 'tool-compress',
    title: 'Compress PDF',
    description: 'Shrink PDF file sizes using lossless object-stream optimization or controlled image resolution downsampling.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Minimize2,
  },
  {
    id: 'tool-watermark',
    title: 'Add Watermark',
    description: 'Apply centered, corner, or tiled diagonal text watermarks with exact opacity and angle controls.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Stamp,
  },
  {
    id: 'tool-page-numbers',
    title: 'Add Page Numbers',
    description: 'Insert formatted page counters (Page 1 of N, 1 / N, or numeric) in headers or footers.',
    category: 'edit-organize',
    status: 'operational',
    Icon: Hash,
  },
  {
    id: 'tool-pdf-to-word',
    title: 'Convert PDF to Word (.docx)',
    description: 'Extract native PDF headings and paragraphs into a standards-compliant OpenXML .docx file.',
    category: 'convert',
    status: 'operational',
    Icon: FileText,
  },
  {
    id: 'tool-word-to-pdf',
    title: 'Convert Word (.docx) to PDF',
    description: 'Parse Microsoft Word .docx documents locally and export cleanly paginated A4 PDFs.',
    category: 'convert',
    status: 'operational',
    Icon: FileText,
  },
  {
    id: 'tool-pdf-to-excel',
    title: 'Convert PDF to Excel / CSV',
    description: 'Cluster PDF text coordinates into structured rows and columns and export an Excel-ready CSV file.',
    category: 'convert',
    status: 'operational',
    Icon: Table,
  },
  {
    id: 'tool-pdf-to-img',
    title: 'Convert PDF to JPG / PNG',
    description: 'Render PDF pages at 1x, 2x, or 3x resolution into crisp PNG or JPG images with bulk ZIP download.',
    category: 'convert',
    status: 'operational',
    Icon: FileImage,
  },
  {
    id: 'tool-img-to-pdf',
    title: 'Convert JPG / PNG / WebP to PDF',
    description: 'Upload multiple images, order them, choose A4, Letter, or Fit-to-Image sizing, and build a PDF.',
    category: 'convert',
    status: 'operational',
    Icon: ImagePlus,
  },
  {
    id: 'tool-ocr',
    title: 'OCR Scanned PDFs',
    description: 'Run local browser Tesseract OCR to extract text from scanned documents and generate searchable PDFs.',
    category: 'review-security',
    status: 'operational',
    Icon: ScanText,
  },
  {
    id: 'tool-compare',
    title: 'Compare Two PDFs',
    description: 'Side-by-side page preview and automated line-by-line text difference highlighting between revisions.',
    category: 'review-security',
    status: 'operational',
    Icon: GitCompare,
  },
  {
    id: 'tool-unlock',
    title: 'Unlock PDF (Authorized)',
    description: 'Decrypt a password-protected PDF locally using your authorized document password and export an unlocked copy.',
    category: 'review-security',
    status: 'operational',
    Icon: LockOpen,
  },
  {
    id: 'coming-protect',
    title: 'Protect PDF (AES-256 Encryption)',
    description: 'Encrypt PDFs with user/owner passwords and granular print/copy permissions using ISO 32000 AES-256.',
    category: 'review-security',
    status: 'coming_soon',
    statusNote: 'Coming Soon — requires native AES-256 PDF stream encryption module.',
    Icon: Lock,
  },
  {
    id: 'coming-remove-watermark',
    title: 'Remove Watermark (Authorized)',
    description: 'Automatically detect and strip repeating XObject watermark layers from authorized source PDFs.',
    category: 'review-security',
    status: 'coming_soon',
    statusNote: 'Coming Soon — use Edit PDF to cover or replace specific watermark regions manually today.',
    Icon: Eraser,
  },
];

interface AllToolsPageProps {
  onNavigate: (route: RouteId) => void;
}

export const AllToolsPage: React.FC<AllToolsPageProps> = ({ onNavigate }) => {
  const [filter, setFilter] = useState<ToolCategory>('all');

  const visibleTools =
    filter === 'all' ? ALL_TOOLS : ALL_TOOLS.filter((t) => t.category === filter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            All PDF Tools
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select any operational tool below to process PDF documents privately in your browser. Features still in development are clearly labeled.
          </p>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'All Tools' },
              { id: 'edit-organize', label: 'Edit & Organize' },
              { id: 'convert', label: 'Convert' },
              { id: 'review-security', label: 'OCR, Compare & Security' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleTools.map((tool) => {
          const Icon = tool.Icon;
          const isOperational = tool.status === 'operational';

          return (
            <div
              key={tool.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-colors ${
                isOperational
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-red-300 dark:hover:border-red-800'
                  : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800/70 opacity-85'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      isOperational
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                        : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isOperational
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {isOperational ? 'Ready' : 'Coming Soon'}
                  </span>
                </div>

                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tool.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {tool.description}
                  </p>
                  {tool.statusNote && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-2">
                      {tool.statusNote}
                    </p>
                  )}
                </div>
              </div>

              {isOperational ? (
                <button
                  type="button"
                  onClick={() => onNavigate(tool.id as RouteId)}
                  className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-red-600 dark:hover:bg-red-600 dark:hover:text-white text-xs font-semibold transition-colors"
                >
                  Open Tool
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-500 text-xs font-medium cursor-not-allowed"
                >
                  Coming Soon
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
