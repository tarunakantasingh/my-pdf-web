import React, { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Minimize2, FileText, Upload } from 'lucide-react';
import { disposePdfDocument, loadPdfDocument } from '../../lib/pdfAnalyzer';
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

type CompressionPreset = 'lossless' | 'balanced' | 'maximum';

export const CompressPdfTool: React.FC = () => {
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [preset, setPreset] = useState<CompressionPreset>('balanced');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<PdfErrorInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  const loadFile = async (bytes: Uint8Array, name: string) => {
    setError(null);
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

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const bytes = await validateAndReadPdfFile(f);
      await loadFile(bytes, f.name);
    } catch (err) {
      setError(classifyPdfError(err, f.name));
    }
  };

  const handleLoadSample = async () => {
    const sample = await createSampleFinancialPdf();
    await loadFile(sample.bytes, sample.fileName);
  };

  const handleCompress = async () => {
    if (!originalBytes) return;
    setProcessing(true);
    setProgress(8);
    setError(null);

    try {
      const base = fileName.replace(/\.pdf$/i, '') || 'document';
      let outBytes: Uint8Array;
      const warnings: string[] = [];

      if (preset === 'lossless') {
        const doc = await PDFDocument.load(cloneBytes(originalBytes), { ignoreEncryption: true });
        doc.setProducer('');
        doc.setCreator('');
        setProgress(65);
        outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
        setProgress(100);
        if (outBytes.byteLength >= originalBytes.byteLength) {
          warnings.push(
            'This PDF is already tightly compressed structurally. Choose Balanced or Maximum Reduction to downsample embedded imagery.'
          );
        }
      } else {
        const scale = preset === 'balanced' ? 1.4 : 1.0;
        const jpegQuality = preset === 'balanced' ? 0.72 : 0.52;

        const pdfjsDoc = await loadPdfDocument(originalBytes);
        const outPdf = await PDFDocument.create();
        const total = pdfjsDoc.numPages;

        for (let i = 0; i < total; i++) {
          const page = await pdfjsDoc.getPage(i + 1);
          const unscaled = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;

          const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
          const jpgBytes = await (await fetch(dataUrl)).arrayBuffer();
          const embeddedJpg = await outPdf.embedJpg(jpgBytes);

          const outPage = outPdf.addPage([unscaled.width, unscaled.height]);
          outPage.drawImage(embeddedJpg, {
            x: 0,
            y: 0,
            width: unscaled.width,
            height: unscaled.height,
          });
          setProgress(Math.round(((i + 1) / total) * 92));
        }

        disposePdfDocument(pdfjsDoc);
        outBytes = await outPdf.save({ useObjectStreams: true });
        setProgress(100);

        warnings.push(
          'Image-based compression rasterizes pages to optimized JPEG streams; selectable text layers are flattened in Balanced/Maximum mode.'
        );
      }

      const blobUrl = URL.createObjectURL(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
      );

      setExportResult({
        bytes: outBytes,
        blobUrl,
        fileName: `${base}_compressed.pdf`,
        sizeBytes: outBytes.byteLength,
        originalSizeBytes: originalBytes.byteLength,
        pageCount,
        warnings,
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
          Compress PDF
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Reduce PDF file size locally with lossless object-stream optimization or controlled image downsampling.
        </p>
      </div>

      {!originalBytes ? (
        <PdfDropzone
          title="Drop a PDF to optimize file size"
          description="Choose between lossless structure cleanup (keeps selectable text) or aggressive image compression."
          buttonLabel="Select PDF to Compress"
          error={error}
          onFilesSelected={handleFilesSelected}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <FileText className="w-6 h-6 text-red-600" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{fileName}</p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {pageCount} pages · Original size: {formatBytes(originalBytes.byteLength)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOriginalBytes(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              <Upload className="w-3.5 h-3.5" />
              Change File
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  id: 'lossless',
                  title: 'Lossless Structure',
                  desc: 'Compresses PDF object streams and strips redundant metadata. Preserves 100% vector text and image clarity.',
                },
                {
                  id: 'balanced',
                  title: 'Balanced (Recommended)',
                  desc: 'Re-encodes heavy image pages at 140% screen resolution & 72% JPEG quality for crisp readability.',
                },
                {
                  id: 'maximum',
                  title: 'Maximum Reduction',
                  desc: 'Smallest email-ready output (100% scale, 52% JPEG quality). Best for large scanned documents.',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`p-4 rounded-xl border text-left space-y-1.5 transition-colors ${
                  preset === opt.id
                    ? 'border-red-500 bg-red-50/50 dark:bg-red-950/35'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {opt.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {opt.desc}
                </p>
              </button>
            ))}
          </div>

          {processing && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Compressing document...</span>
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
            onClick={handleCompress}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold"
          >
            <Minimize2 className="w-4 h-4" />
            {processing ? 'Compressing...' : 'Compress PDF Now'}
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
