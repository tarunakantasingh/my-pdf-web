import React, { useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { Stamp, Hash, Upload } from 'lucide-react';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import { classifyPdfError, cloneBytes, validateAndReadPdfFile } from '../../lib/pdfWorker';
import type { ExportResult, PageNumberConfig, PdfErrorInfo, WatermarkConfig } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

function hexToRgb(hex: string) {
  const c = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const n = parseInt(c, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export const WatermarkPdfTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [config, setConfig] = useState<WatermarkConfig>({
    enabled: true,
    text: 'CONFIDENTIAL',
    color: '#dc2626',
    opacity: 0.24,
    fontSize: 46,
    rotation: 45,
    position: 'center',
  });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = await validateAndReadPdfFile(f);
      setOriginalBytes(bytes);
      setFileName(f.name);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    }
  };

  const handleLoadSample = async () => {
    const s = await createSampleFinancialPdf();
    setOriginalBytes(s.bytes);
    setFileName(s.fileName);
  };

  const handleApply = async () => {
    if (!originalBytes || !config.text.trim()) return;
    setProcessing(true);
    setError(null);
    try {
      const pdfDoc = await PDFDocument.load(cloneBytes(originalBytes), { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const color = hexToRgb(config.color);
      const pages = pdfDoc.getPages();
      const safeText = config.text.replace(/[^\x20-\x7E]/g, '?');
      const textW = font.widthOfTextAtSize(safeText, config.fontSize);

      for (const page of pages) {
        const { width, height } = page.getSize();
        if (config.position === 'tiled') {
          for (let x = 40; x < width; x += Math.max(180, textW + 50)) {
            for (let y = 70; y < height; y += 160) {
              page.drawText(safeText, {
                x,
                y,
                size: config.fontSize * 0.72,
                font,
                color,
                opacity: config.opacity,
                rotate: degrees(config.rotation),
              });
            }
          }
        } else {
          let x = (width - textW) / 2;
          let y = height / 2;
          if (config.position === 'top-right') {
            x = width - textW - 36;
            y = height - 48;
          } else if (config.position === 'bottom-right') {
            x = width - textW - 36;
            y = 36;
          }
          page.drawText(safeText, {
            x,
            y,
            size: config.fontSize,
            font,
            color,
            opacity: config.opacity,
            rotate: degrees(config.rotation),
          });
        }
      }

      const outBytes = await pdfDoc.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = fileName.replace(/\.pdf$/i, '') || 'document';
      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_watermarked.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: originalBytes.byteLength,
        pageCount: pages.length,
        warnings: [],
      });
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Add Watermark to PDF
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Stamp centered, corner, or tiled diagonal watermarks across all pages with precise opacity and color controls.
        </p>
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a PDF to add a watermark"
          description="Apply custom text watermarks across every page without altering underlying document text."
          buttonLabel="Select PDF File"
          error={error}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center justify-center">
            <p className="text-xs font-medium text-slate-500 mb-3">Live Watermark Preview</p>
            <div className="relative w-52 aspect-[3/4] rounded-lg bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center p-4">
              <div className="space-y-2 w-full opacity-25">
                <div className="h-3 bg-slate-400 rounded w-3/4" />
                <div className="h-2 bg-slate-300 rounded w-full" />
                <div className="h-2 bg-slate-300 rounded w-5/6" />
                <div className="h-2 bg-slate-300 rounded w-full" />
                <div className="h-2 bg-slate-300 rounded w-2/3" />
              </div>
              <span
                style={{
                  color: config.color,
                  opacity: config.opacity,
                  transform: `rotate(${-config.rotation}deg)`,
                  fontSize: Math.max(12, config.fontSize * 0.45),
                }}
                className="absolute font-bold whitespace-nowrap pointer-events-none"
              >
                {config.text || 'WATERMARK'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOriginalBytes(null)}
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-600"
            >
              <Upload className="w-3.5 h-3.5" />
              Change File ({fileName})
            </button>
          </div>

          <div className="md:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Watermark Text
              </label>
              <input
                type="text"
                value={config.text}
                onChange={(e) => setConfig({ ...config, text: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Placement
                </label>
                <select
                  value={config.position}
                  onChange={(e) =>
                    setConfig({ ...config, position: e.target.value as WatermarkConfig['position'] })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="center">Center</option>
                  <option value="tiled">Tiled Pattern</option>
                  <option value="top-right">Top Right</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Color
                </label>
                <input
                  type="color"
                  value={config.color}
                  onChange={(e) => setConfig({ ...config, color: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Font Size</span>
                  <span className="font-mono">{config.fontSize}pt</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={84}
                  value={config.fontSize}
                  onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Opacity</span>
                  <span className="font-mono">{Math.round(config.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.85}
                  step={0.02}
                  value={config.opacity}
                  onChange={(e) => setConfig({ ...config, opacity: Number(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Rotation</span>
                  <span className="font-mono">{config.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-90}
                  max={90}
                  step={5}
                  value={config.rotation}
                  onChange={(e) => setConfig({ ...config, rotation: Number(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={processing || !config.text.trim()}
              onClick={handleApply}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Stamp className="w-4 h-4" />
              {processing ? 'Applying Watermark...' : 'Apply Watermark & Export'}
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

export const PageNumbersPdfTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [config, setConfig] = useState<PageNumberConfig>({
    enabled: true,
    format: 'page-of',
    position: 'bottom-center',
    startNumber: 1,
    fontSize: 10.5,
    color: '#334155',
    margin: 24,
  });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = await validateAndReadPdfFile(f);
      setOriginalBytes(bytes);
      setFileName(f.name);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    }
  };

  const handleLoadSample = async () => {
    const s = await createSampleFinancialPdf();
    setOriginalBytes(s.bytes);
    setFileName(s.fileName);
  };

  const handleApply = async () => {
    if (!originalBytes) return;
    setProcessing(true);
    setError(null);
    try {
      const pdfDoc = await PDFDocument.load(cloneBytes(originalBytes), { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const color = hexToRgb(config.color);
      const pages = pdfDoc.getPages();

      pages.forEach((page, idx) => {
        const { width, height } = page.getSize();
        const num = config.startNumber + idx;
        const total = pages.length + config.startNumber - 1;
        const label =
          config.format === 'page-of'
            ? `Page ${num} of ${total}`
            : config.format === 'slash'
              ? `${num} / ${total}`
              : `${num}`;
        const labelW = font.widthOfTextAtSize(label, config.fontSize);

        let x = (width - labelW) / 2;
        let y = config.margin;
        if (config.position === 'bottom-left') x = config.margin;
        if (config.position === 'bottom-right') x = width - labelW - config.margin;
        if (config.position === 'top-center') y = height - config.margin - config.fontSize;
        if (config.position === 'top-right') {
          x = width - labelW - config.margin;
          y = height - config.margin - config.fontSize;
        }

        page.drawText(label, { x, y, size: config.fontSize, font, color });
      });

      const outBytes = await pdfDoc.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );
      const base = fileName.replace(/\.pdf$/i, '') || 'document';
      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_numbered.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: originalBytes.byteLength,
        pageCount: pages.length,
        warnings: [],
      });
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Add Page Numbers to PDF
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Insert clean, aligned page numbering across every page with customizable format, starting index, and margin.
        </p>
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a PDF to add page numbers"
          description="Add crisp header or footer numbering in seconds."
          buttonLabel="Select PDF File"
          error={error}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <span className="text-sm font-semibold">{fileName}</span>
            <button
              type="button"
              onClick={() => setOriginalBytes(null)}
              className="text-xs text-slate-500 hover:text-red-600"
            >
              Change File
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Number Format
              </label>
              <select
                value={config.format}
                onChange={(e) =>
                  setConfig({ ...config, format: e.target.value as PageNumberConfig['format'] })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="page-of">Page 1 of N</option>
                <option value="number">1, 2, 3...</option>
                <option value="slash">1 / N</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Position
              </label>
              <select
                value={config.position}
                onChange={(e) =>
                  setConfig({ ...config, position: e.target.value as PageNumberConfig['position'] })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Start Number
              </label>
              <input
                type="number"
                min={1}
                value={config.startNumber}
                onChange={(e) =>
                  setConfig({ ...config, startNumber: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Font Size (pt)
              </label>
              <input
                type="number"
                min={7}
                max={24}
                step={0.5}
                value={config.fontSize}
                onChange={(e) =>
                  setConfig({ ...config, fontSize: Math.max(7, Number(e.target.value) || 10) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={processing}
            onClick={handleApply}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
          >
            <Hash className="w-4 h-4" />
            {processing ? 'Numbering Pages...' : 'Add Page Numbers & Export'}
          </button>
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
