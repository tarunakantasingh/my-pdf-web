import React, { useState } from 'react';
import { PDFDocument, PageSizes } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Download,
  Archive,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileImage,
  Upload,
} from 'lucide-react';
import { disposePdfDocument, loadPdfDocument } from '../../lib/pdfAnalyzer';
import { createSampleFinancialPdf } from '../../lib/samplePdf';
import {
  classifyPdfError,
  formatBytes,
  triggerDownload,
  validateAndReadPdfFile,
} from '../../lib/pdfWorker';
import type { ExportResult, PdfErrorInfo } from '../../types/pdf';
import { PdfDropzone } from '../common/PdfDropzone';
import { ExportPreviewModal } from '../common/ExportPreviewModal';

interface RenderedPageImage {
  pageNumber: number;
  fileName: string;
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export const PdfToImagesTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [scale, setScale] = useState<number>(2);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [images, setImages] = useState<RenderedPageImage[]>([]);
  const [error, setError] = useState<PdfErrorInfo | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = await validateAndReadPdfFile(f);
      setOriginalBytes(bytes);
      setFileName(f.name);
      setImages([]);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    }
  };

  const handleLoadSample = async () => {
    const sample = await createSampleFinancialPdf();
    setOriginalBytes(sample.bytes);
    setFileName(sample.fileName);
    setImages([]);
  };

  const handleConvert = async () => {
    if (!originalBytes) return;
    setProcessing(true);
    setProgress(5);
    setImages([]);
    setError(null);

    try {
      const doc = await loadPdfDocument(originalBytes);
      const total = doc.numPages;
      const base = fileName.replace(/\.pdf$/i, '') || 'page';
      const ext = format === 'image/png' ? 'png' : 'jpg';
      const results: RenderedPageImage[] = [];

      for (let i = 0; i < total; i++) {
        const page = await doc.getPage(i + 1);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;

        const dataUrl = canvas.toDataURL(format, 0.92);
        const blob = await (await fetch(dataUrl)).blob();

        results.push({
          pageNumber: i + 1,
          fileName: `${base}_page_${i + 1}.${ext}`,
          dataUrl,
          blob,
          width: canvas.width,
          height: canvas.height,
        });
        setProgress(Math.round(((i + 1) / total) * 100));
      }

      disposePdfDocument(doc);
      setImages(results);
    } catch (err) {
      setError(classifyPdfError(err, fileName));
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    images.forEach((img) => zip.file(img.fileName, img.blob));
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const base = fileName.replace(/\.pdf$/i, '') || 'pdf_images';
    triggerDownload(zipBlob, `${base}_images.zip`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Convert PDF to JPG / PNG
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Render every PDF page into high-resolution PNG or JPG images and download individually or as a ZIP archive.
        </p>
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a PDF to export as images"
          description="Supports crisp 1x, 2x (Retina), and 3x (Print) resolution rendering in PNG or JPG format."
          buttonLabel="Select PDF File"
          error={error}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Image Format
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as 'image/png' | 'image/jpeg')}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="image/png">PNG (Lossless)</option>
                  <option value="image/jpeg">JPG (Compact)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Resolution Scale
                </label>
                <select
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value={1}>Standard (72 DPI)</option>
                  <option value={2}>High Quality (144 DPI)</option>
                  <option value={3}>Print Quality (216 DPI)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOriginalBytes(null);
                  setImages([]);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Change PDF
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleConvert}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                <FileImage className="w-4 h-4" />
                {processing ? `Rendering ${progress}%...` : 'Convert Pages to Images'}
              </button>
            </div>
          </div>

          {images.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Rendered {images.length} Image{images.length > 1 ? 's' : ''}
                </p>
                {images.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                  >
                    <Archive className="w-4 h-4" />
                    Download All as ZIP
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {images.map((img) => (
                  <div
                    key={img.pageNumber}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-3"
                  >
                    <div className="aspect-[3/4] rounded-lg bg-slate-50 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700">
                      <img
                        src={img.dataUrl}
                        alt={img.fileName}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{img.fileName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {img.width}×{img.height}px · {formatBytes(img.blob.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerDownload(img.blob, img.fileName)}
                        className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Download image"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface UploadedImageItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  dataUrl: string;
  width: number;
  height: number;
}

export const ImagesToPdfTool: React.FC = () => {
  const [items, setItems] = useState<UploadedImageItem[]>([]);
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [margin, setMargin] = useState<number>(24);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    setError(null);
    const added: UploadedImageItem[] = [];

    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 600, h: 800 });
        img.src = dataUrl;
      });
      added.push({
        id: `img2pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        sizeBytes: file.size,
        dataUrl,
        width: dims.w,
        height: dims.h,
      });
    }

    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
    }
  };

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleBuildPdf = async () => {
    if (items.length === 0) return;
    setBuilding(true);
    setError(null);

    try {
      const pdfDoc = await PDFDocument.create();
      let totalInput = 0;

      for (const item of items) {
        totalInput += item.sizeBytes;
        // Convert image through canvas to PNG bytes so WebP/JPG/PNG all embed reliably
        const pngBytes = await new Promise<Uint8Array>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            if (!ctx) return reject(new Error('Canvas error'));
            ctx.drawImage(img, 0, 0);
            c.toBlob(async (b) => {
              if (!b) return reject(new Error('Encoding error'));
              resolve(new Uint8Array(await b.arrayBuffer()));
            }, 'image/png');
          };
          img.onerror = () => reject(new Error(`Failed to decode ${item.fileName}`));
          img.src = item.dataUrl;
        });

        const embedded = await pdfDoc.embedPng(pngBytes);
        const dims = embedded.scale(1);

        if (pageSize === 'fit') {
          const page = pdfDoc.addPage([dims.width + margin * 2, dims.height + margin * 2]);
          page.drawImage(embedded, { x: margin, y: margin, width: dims.width, height: dims.height });
        } else {
          const [pw, ph] = pageSize === 'a4' ? PageSizes.A4 : PageSizes.Letter;
          const page = pdfDoc.addPage([pw, ph]);
          const availW = pw - margin * 2;
          const availH = ph - margin * 2;
          const ratio = Math.min(availW / dims.width, availH / dims.height);
          const drawW = dims.width * ratio;
          const drawH = dims.height * ratio;
          page.drawImage(embedded, {
            x: (pw - drawW) / 2,
            y: (ph - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }
      }

      const outBytes = await pdfDoc.save();
      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );

      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: 'Images_Combined.pdf',
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: totalInput,
        pageCount: pdfDoc.getPageCount(),
        warnings: [],
      });
    } catch (err) {
      setError(classifyPdfError(err));
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Convert JPG / PNG / WebP to PDF
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Upload one or more images, arrange their sequence, pick page sizing and margins, and compile into a clean PDF.
        </p>
      </div>

      {items.length === 0 ? (
        <PdfDropzone
          title="Drop JPG, PNG, or WebP images"
          description="Combine multiple photos, receipts, or scans into a single properly sized PDF document."
          accept="image/jpeg,image/png,image/webp"
          multiple
          buttonLabel="Select Image Files"
          error={error}
          onFilesSelected={handleFilesSelected}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center gap-4 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <img
                  src={item.dataUrl}
                  alt={item.fileName}
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{item.fileName}</p>
                  <p className="text-xs font-mono text-slate-500">
                    {item.width}×{item.height}px · {formatBytes(item.sizeBytes)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              Add More Images
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length) handleFilesSelected(files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold">PDF Page Settings</h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Page Size
              </label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'fit' | 'a4' | 'letter')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter (8.5 × 11 in)</option>
                <option value="fit">Fit Page to Image Size</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Page Margin ({margin} pt)
              </label>
              <input
                type="range"
                min={0}
                max={64}
                step={4}
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>

            <button
              type="button"
              disabled={building}
              onClick={handleBuildPdf}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              {building ? 'Generating PDF...' : `Create ${items.length}-Page PDF`}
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
