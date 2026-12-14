import React, { useRef } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Underline,
  Trash2,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Info,
  Maximize2,
  Minimize2,
  Image as ImageIcon,
  Crop,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { EDITOR_FONT_OPTIONS, analyzeTextOverflow } from '../../lib/fontMatcher';
import type {
  AddedTextElement,
  AnnotationElement,
  DetectedImageRegion,
  DetectedTextSpan,
  ImageElement,
  PageAnalysis,
  PageNumberConfig,
  WatermarkConfig,
} from '../../types/pdf';

export type SelectedEditorItem =
  | { kind: 'detected-text'; id: string }
  | { kind: 'added-text'; id: string }
  | { kind: 'image'; id: string }
  | { kind: 'detected-image'; id: string }
  | { kind: 'annotation'; id: string }
  | null;

interface EditorPropertiesPanelProps {
  selected: SelectedEditorItem;
  pageMeta?: PageAnalysis;
  detectedSpan?: DetectedTextSpan;
  addedText?: AddedTextElement;
  imageEl?: ImageElement;
  detectedImg?: DetectedImageRegion;
  annotation?: AnnotationElement;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  onUpdateDetectedSpan: (id: string, patch: Partial<DetectedTextSpan>) => void;
  onResetDetectedSpan: (id: string) => void;
  onDeleteDetectedSpan: (id: string) => void;
  onUpdateAddedText: (id: string, patch: Partial<AddedTextElement>) => void;
  onDeleteAddedText: (id: string) => void;
  onUpdateImage: (id: string, patch: Partial<ImageElement>) => void;
  onReplaceImageFile: (id: string, file: File) => void;
  onDeleteImage: (id: string) => void;
  onUpdateDetectedImage: (id: string, patch: Partial<DetectedImageRegion>) => void;
  onReplaceDetectedImage: (region: DetectedImageRegion, file: File) => void;
  onUpdateAnnotation: (id: string, patch: Partial<AnnotationElement>) => void;
  onDeleteAnnotation: (id: string) => void;
  onUpdateWatermark: (patch: Partial<WatermarkConfig>) => void;
  onUpdatePageNumbers: (patch: Partial<PageNumberConfig>) => void;
}

export const EditorPropertiesPanel: React.FC<EditorPropertiesPanelProps> = ({
  selected,
  pageMeta,
  detectedSpan,
  addedText,
  imageEl,
  detectedImg,
  annotation,
  watermark,
  pageNumbers,
  onUpdateDetectedSpan,
  onResetDetectedSpan,
  onDeleteDetectedSpan,
  onUpdateAddedText,
  onDeleteAddedText,
  onUpdateImage,
  onReplaceImageFile,
  onDeleteImage,
  onUpdateDetectedImage,
  onReplaceDetectedImage,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onUpdateWatermark,
  onUpdatePageNumbers,
}) => {
  const replaceImgRef = useRef<HTMLInputElement>(null);
  const replaceDetectedImgRef = useRef<HTMLInputElement>(null);

  // 1. Existing PDF Text Span Properties (with Automatic Font Forensics & Overflow Protection!)
  if (selected?.kind === 'detected-text' && detectedSpan) {
    const overflow = analyzeTextOverflow({
      text: detectedSpan.text,
      fontSize: detectedSpan.fontSize,
      cssFontFamily: detectedSpan.cssFontFamily,
      fontWeight: detectedSpan.fontWeight,
      fontStyle: detectedSpan.fontStyle,
      letterSpacing: detectedSpan.letterSpacing,
      currentWidth: detectedSpan.width,
      availableRightWidth: detectedSpan.availableRightWidth,
      hasNeighborRight: detectedSpan.hasNeighborRight,
    });

    const handleFontSelect = (family: string) => {
      const opt = EDITOR_FONT_OPTIONS.find((f) => f.family === family);
      if (!opt) return;
      onUpdateDetectedSpan(detectedSpan.id, {
        fontFamily: opt.family,
        cssFontFamily: opt.cssFontFamily,
        pdfFontCategory: opt.pdfFontCategory,
        modified: true,
      });
    };

    return (
      <div className="p-4 space-y-5 text-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Existing PDF Text
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {detectedSpan.deleted
                ? 'Marked for deletion'
                : detectedSpan.modified
                  ? 'Modified from original'
                  : 'Original PDF content'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {(detectedSpan.modified || detectedSpan.deleted) && (
              <button
                type="button"
                onClick={() => onResetDetectedSpan(detectedSpan.id)}
                title="Restore original PDF text and formatting"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onDeleteDetectedSpan(detectedSpan.id)}
              title="Delete existing text"
              className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Automatic Font Detection Forensics */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Detected Font Profile
            </span>
            {detectedSpan.matchStatus === 'exact' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Exact Match
              </span>
            ) : detectedSpan.matchStatus === 'close_match' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                Metric Match
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                Fallback Font
              </span>
            )}
          </div>

          <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 font-mono tabular-nums">
            <div className="flex justify-between gap-2">
              <span>PDF Name:</span>
              <span className="truncate text-slate-900 dark:text-slate-200" title={detectedSpan.rawFontName}>
                {detectedSpan.rawFontName}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Status:</span>
              <span className="text-slate-900 dark:text-slate-200">
                {detectedSpan.isSubset
                  ? 'Embedded Subset'
                  : detectedSpan.isEmbedded
                    ? 'Embedded'
                    : 'Standard PDF Font'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Original:</span>
              <span className="text-slate-900 dark:text-slate-200">
                {detectedSpan.origFontSize}pt · {detectedSpan.fontWeight === 'bold' ? 'Bold' : 'Regular'}
                {detectedSpan.fontStyle === 'italic' ? ' Italic' : ''}
              </span>
            </div>
          </div>

          {detectedSpan.matchWarning && (
            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700/70 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
              {detectedSpan.matchWarning}
            </div>
          )}
        </div>

        {/* Text Content Editor */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Text Content
          </label>
          <textarea
            rows={3}
            value={detectedSpan.deleted ? '' : detectedSpan.text}
            disabled={detectedSpan.deleted}
            onChange={(e) =>
              onUpdateDetectedSpan(detectedSpan.id, {
                text: e.target.value,
                modified: true,
              })
            }
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
          />
        </div>

        {/* Overflow & Layout Preservation Alert */}
        {!detectedSpan.deleted && overflow.isOverflowing && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Layout Overflow Detected</p>
                <p className="text-[11px] mt-0.5 leading-relaxed">{overflow.warningMessage}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {overflow.canExpandSafely && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDetectedSpan(detectedSpan.id, {
                      width: overflow.recommendedWidth,
                      modified: true,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium"
                >
                  <Maximize2 className="w-3 h-3" />
                  Expand Width ({overflow.recommendedWidth}pt)
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    fontSize: overflow.recommendedFontSize,
                    modified: true,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 text-[11px] font-medium hover:bg-amber-100 dark:hover:bg-amber-950"
              >
                <Minimize2 className="w-3 h-3" />
                Auto-Fit ({overflow.recommendedFontSize}pt)
              </button>
            </div>
          </div>
        )}

        {/* Typography Controls */}
        <div className="space-y-3 pt-1 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Font Family
            </label>
            <select
              value={
                EDITOR_FONT_OPTIONS.some((o) => o.family === detectedSpan.fontFamily)
                  ? detectedSpan.fontFamily
                  : detectedSpan.pdfFontCategory === 'times'
                    ? 'Times New Roman'
                    : detectedSpan.pdfFontCategory === 'courier'
                      ? 'Courier New'
                      : 'Helvetica'
              }
              onChange={(e) => handleFontSelect(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {EDITOR_FONT_OPTIONS.map((opt) => (
                <option key={opt.family} value={opt.family}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Size (pt)
              </label>
              <input
                type="number"
                min={5}
                max={96}
                step={0.5}
                value={detectedSpan.fontSize}
                onChange={(e) =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    fontSize: Math.max(5, Number(e.target.value) || 10),
                    modified: true,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Text Color
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={detectedSpan.color}
                  onChange={(e) =>
                    onUpdateDetectedSpan(detectedSpan.id, { color: e.target.value, modified: true })
                  }
                  className="w-8 h-8 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
                />
                <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-400">
                  {detectedSpan.color}
                </span>
              </div>
            </div>
          </div>

          {/* Style & Alignment Toggles */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    fontWeight: detectedSpan.fontWeight === 'bold' ? 'normal' : 'bold',
                    modified: true,
                  })
                }
                className={`p-2 rounded-lg border text-xs ${
                  detectedSpan.fontWeight === 'bold'
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    fontStyle: detectedSpan.fontStyle === 'italic' ? 'normal' : 'italic',
                    modified: true,
                  })
                }
                className={`p-2 rounded-lg border text-xs ${
                  detectedSpan.fontStyle === 'italic'
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    underline: !detectedSpan.underline,
                    modified: true,
                  })
                }
                className={`p-2 rounded-lg border text-xs ${
                  detectedSpan.underline
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
                title="Underline"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { v: 'left', Icon: AlignLeft },
                  { v: 'center', Icon: AlignCenter },
                  { v: 'right', Icon: AlignRight },
                ] as const
              ).map(({ v, Icon }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onUpdateDetectedSpan(detectedSpan.id, { align: v, modified: true })}
                  className={`p-2 rounded-lg border text-xs ${
                    detectedSpan.align === v
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                  title={`Align ${v}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          {/* Spacing & Background / Highlight */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Char Spacing
              </label>
              <input
                type="number"
                min={-2}
                max={12}
                step={0.2}
                value={detectedSpan.letterSpacing}
                onChange={(e) =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    letterSpacing: Number(e.target.value) || 0,
                    modified: true,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Line Height
              </label>
              <input
                type="number"
                min={0.9}
                max={3}
                step={0.05}
                value={detectedSpan.lineHeight}
                onChange={(e) =>
                  onUpdateDetectedSpan(detectedSpan.id, {
                    lineHeight: Math.max(0.9, Number(e.target.value) || 1.25),
                    modified: true,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Cover Fill (Auto)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={detectedSpan.backgroundColor}
                  onChange={(e) =>
                    onUpdateDetectedSpan(detectedSpan.id, { backgroundColor: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
                />
                <span className="text-[11px] font-mono text-slate-500">{detectedSpan.backgroundColor}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Highlight
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={detectedSpan.highlightColor || '#fef08a'}
                  onChange={(e) =>
                    onUpdateDetectedSpan(detectedSpan.id, {
                      highlightColor: e.target.value,
                      modified: true,
                    })
                  }
                  className="w-7 h-7 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
                />
                {detectedSpan.highlightColor ? (
                  <button
                    type="button"
                    onClick={() => onUpdateDetectedSpan(detectedSpan.id, { highlightColor: null })}
                    className="text-[11px] text-red-600 hover:underline"
                  >
                    Clear
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDetectedSpan(detectedSpan.id, {
                        highlightColor: '#fef08a',
                        modified: true,
                      })
                    }
                    className="text-[11px] text-slate-600 dark:text-slate-400 hover:underline"
                  >
                    Add
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Geometry */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Position &amp; Box Size (pt)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { k: 'x', label: 'X' },
                  { k: 'y', label: 'Y' },
                  { k: 'width', label: 'W' },
                  { k: 'height', label: 'H' },
                ] as const
              ).map(({ k, label }) => (
                <label key={k} className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="w-4">{label}</span>
                  <input
                    type="number"
                    value={Math.round(detectedSpan[k])}
                    onChange={(e) =>
                      onUpdateDetectedSpan(detectedSpan.id, {
                        [k]: Number(e.target.value) || 0,
                        modified: true,
                      })
                    }
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Added New Text / Heading / Paragraph Properties
  if (selected?.kind === 'added-text' && addedText) {
    const handleFontSelect = (family: string) => {
      const opt = EDITOR_FONT_OPTIONS.find((f) => f.family === family);
      if (!opt) return;
      onUpdateAddedText(addedText.id, {
        fontFamily: opt.family,
        cssFontFamily: opt.cssFontFamily,
        pdfFontCategory: opt.pdfFontCategory,
      });
    };

    return (
      <div className="p-4 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 capitalize">
              Added {addedText.kind}
            </h3>
            <p className="text-[11px] text-slate-500">Drag on page to reposition</p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteAddedText(addedText.id)}
            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            title="Delete text box"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Content
          </label>
          <textarea
            rows={4}
            value={addedText.text}
            onChange={(e) => onUpdateAddedText(addedText.id, { text: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Font Family
          </label>
          <select
            value={addedText.fontFamily}
            onChange={(e) => handleFontSelect(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {EDITOR_FONT_OPTIONS.map((opt) => (
              <option key={opt.family} value={opt.family}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Size (pt)
            </label>
            <input
              type="number"
              min={6}
              max={96}
              value={addedText.fontSize}
              onChange={(e) =>
                onUpdateAddedText(addedText.id, { fontSize: Math.max(6, Number(e.target.value) || 12) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Text Color
            </label>
            <input
              type="color"
              value={addedText.color}
              onChange={(e) => onUpdateAddedText(addedText.id, { color: e.target.value })}
              className="w-full h-8 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateAddedText(addedText.id, {
                  fontWeight: addedText.fontWeight === 'bold' ? 'normal' : 'bold',
                })
              }
              className={`p-2 rounded-lg border ${
                addedText.fontWeight === 'bold'
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateAddedText(addedText.id, {
                  fontStyle: addedText.fontStyle === 'italic' ? 'normal' : 'italic',
                })
              }
              className={`p-2 rounded-lg border ${
                addedText.fontStyle === 'italic'
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateAddedText(addedText.id, { underline: !addedText.underline })}
              className={`p-2 rounded-lg border ${
                addedText.underline
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            {(
              [
                { v: 'left', Icon: AlignLeft },
                { v: 'center', Icon: AlignCenter },
                { v: 'right', Icon: AlignRight },
              ] as const
            ).map(({ v, Icon }) => (
              <button
                key={v}
                type="button"
                onClick={() => onUpdateAddedText(addedText.id, { align: v })}
                className={`p-2 rounded-lg border ${
                  addedText.align === v
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Box Fill
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={addedText.backgroundColor || '#ffffff'}
                onChange={(e) => onUpdateAddedText(addedText.id, { backgroundColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
              />
              {addedText.backgroundColor ? (
                <button
                  type="button"
                  onClick={() => onUpdateAddedText(addedText.id, { backgroundColor: null })}
                  className="text-[11px] text-red-600 hover:underline"
                >
                  Transparent
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdateAddedText(addedText.id, { backgroundColor: '#fef9c3' })}
                  className="text-[11px] text-slate-600 dark:text-slate-400 hover:underline"
                >
                  Fill
                </button>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Char / Line
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                step={0.5}
                value={addedText.letterSpacing}
                onChange={(e) =>
                  onUpdateAddedText(addedText.id, { letterSpacing: Number(e.target.value) || 0 })
                }
                title="Character spacing"
                className="w-1/2 px-1.5 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step={0.1}
                min={0.9}
                max={3}
                value={addedText.lineHeight}
                onChange={(e) =>
                  onUpdateAddedText(addedText.id, { lineHeight: Number(e.target.value) || 1.3 })
                }
                title="Line height"
                className="w-1/2 px-1.5 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          {(
            [
              { k: 'x', label: 'X' },
              { k: 'y', label: 'Y' },
              { k: 'width', label: 'W' },
              { k: 'height', label: 'H' },
            ] as const
          ).map(({ k, label }) => (
            <label key={k} className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="w-4">{label}</span>
              <input
                type="number"
                value={Math.round(addedText[k])}
                onChange={(e) => onUpdateAddedText(addedText.id, { [k]: Number(e.target.value) || 0 })}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </label>
          ))}
        </div>
      </div>
    );
  }

  // 3. Inserted Image Properties (Width, Height, Rotation, Position, Crop, Replace)
  if (selected?.kind === 'image' && imageEl) {
    return (
      <div className="p-4 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Image Properties</h3>
            <p className="text-[11px] text-slate-500 truncate max-w-[165px]" title={imageEl.fileName}>
              {imageEl.fileName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteImage(imageEl.id)}
            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            title="Delete image"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={replaceImgRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onReplaceImageFile(imageEl.id, f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => replaceImgRef.current?.click()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          Replace Image File
        </button>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { k: 'width', label: 'W' },
              { k: 'height', label: 'H' },
              { k: 'x', label: 'X' },
              { k: 'y', label: 'Y' },
            ] as const
          ).map(({ k, label }) => (
            <label key={k} className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="w-4">{label}</span>
              <input
                type="number"
                value={Math.round(imageEl[k])}
                onChange={(e) =>
                  onUpdateImage(imageEl.id, {
                    [k]: Math.max(k === 'width' || k === 'height' ? 16 : -100, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </label>
          ))}
        </div>

        <div>
          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
            <span>Rotation</span>
            <span className="font-mono tabular-nums">{imageEl.rotation}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={5}
            value={imageEl.rotation}
            onChange={(e) => onUpdateImage(imageEl.id, { rotation: Number(e.target.value) })}
            className="w-full accent-red-600"
          />
          <div className="flex gap-1.5 mt-1.5">
            {[0, 90, 180, 270].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => onUpdateImage(imageEl.id, { rotation: deg })}
                className="flex-1 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {deg}°
              </button>
            ))}
          </div>
        </div>

        {/* Crop Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Crop className="w-3.5 h-3.5" />
              Crop Image
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateImage(imageEl.id, { crop: { x: 0, y: 0, w: 1, h: 1 } })
              }
              className="text-[11px] text-red-600 hover:underline"
            >
              Reset Crop
            </button>
          </div>
          <div className="space-y-2 text-[11px]">
            <label className="block">
              <div className="flex justify-between text-slate-500">
                <span>Left Inset</span>
                <span className="font-mono">{Math.round(imageEl.crop.x * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.45}
                step={0.02}
                value={imageEl.crop.x}
                onChange={(e) => {
                  const nx = Number(e.target.value);
                  onUpdateImage(imageEl.id, {
                    crop: {
                      ...imageEl.crop,
                      x: nx,
                      w: Math.max(0.1, Math.min(imageEl.crop.w, 1 - nx)),
                    },
                  });
                }}
                className="w-full accent-red-600"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-500">
                <span>Crop Width</span>
                <span className="font-mono">{Math.round(imageEl.crop.w * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1 - imageEl.crop.x}
                step={0.02}
                value={imageEl.crop.w}
                onChange={(e) =>
                  onUpdateImage(imageEl.id, {
                    crop: { ...imageEl.crop, w: Number(e.target.value) },
                  })
                }
                className="w-full accent-red-600"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-500">
                <span>Top Inset</span>
                <span className="font-mono">{Math.round(imageEl.crop.y * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.45}
                step={0.02}
                value={imageEl.crop.y}
                onChange={(e) => {
                  const ny = Number(e.target.value);
                  onUpdateImage(imageEl.id, {
                    crop: {
                      ...imageEl.crop,
                      y: ny,
                      h: Math.max(0.1, Math.min(imageEl.crop.h, 1 - ny)),
                    },
                  });
                }}
                className="w-full accent-red-600"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-500">
                <span>Crop Height</span>
                <span className="font-mono">{Math.round(imageEl.crop.h * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1 - imageEl.crop.y}
                step={0.02}
                value={imageEl.crop.h}
                onChange={(e) =>
                  onUpdateImage(imageEl.id, {
                    crop: { ...imageEl.crop, h: Number(e.target.value) },
                  })
                }
                className="w-full accent-red-600"
              />
            </label>
          </div>
        </div>
      </div>
    );
  }

  // 4. Detected Existing PDF Image Region
  if (selected?.kind === 'detected-image' && detectedImg) {
    return (
      <div className="p-4 space-y-4 text-sm">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Embedded PDF Image
          </h3>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {Math.round(detectedImg.width)} × {Math.round(detectedImg.height)} pt
          </p>
        </div>

        <input
          ref={replaceDetectedImgRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onReplaceDetectedImage(detectedImg, f);
            e.target.value = '';
          }}
        />

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => replaceDetectedImgRef.current?.click()}
            className="w-full px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
          >
            Replace with New Image
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateDetectedImage(detectedImg.id, { deleted: !detectedImg.deleted })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {detectedImg.deleted ? 'Restore Original Image' : 'Remove / Cover Image'}
          </button>
        </div>
      </div>
    );
  }

  // 5. Annotation Properties
  if (selected?.kind === 'annotation' && annotation) {
    return (
      <div className="p-4 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 capitalize">
              {annotation.type.replace('-', ' ')}
            </h3>
            <p className="text-[11px] text-slate-500">Annotation layer</p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteAnnotation(annotation.id)}
            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            title="Remove annotation"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {annotation.type === 'signature' && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Visual signature graphic ({annotation.signatureKind?.replace('visual-', '')}). Not a cryptographic X.509 digital certificate.
            </span>
          </div>
        )}

        {(annotation.type === 'comment' || annotation.type === 'sticky-note') && (
          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Note Text
              </label>
              <textarea
                rows={4}
                value={annotation.noteText || ''}
                onChange={(e) => onUpdateAnnotation(annotation.id, { noteText: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            {annotation.type === 'comment' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Author
                </label>
                <input
                  type="text"
                  value={annotation.author || ''}
                  onChange={(e) => onUpdateAnnotation(annotation.id, { author: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            )}
          </div>
        )}

        {annotation.type === 'hyperlink' && (
          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Link Display Text
              </label>
              <input
                type="text"
                value={annotation.linkLabel || ''}
                onChange={(e) => onUpdateAnnotation(annotation.id, { linkLabel: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Destination URL
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={annotation.url || ''}
                  onChange={(e) => onUpdateAnnotation(annotation.id, { url: e.target.value })}
                  placeholder="https://example.com"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
            </div>
          </div>
        )}

        {annotation.type !== 'signature' && annotation.type !== 'hyperlink' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Color
                </label>
                <input
                  type="color"
                  value={annotation.color}
                  onChange={(e) => onUpdateAnnotation(annotation.id, { color: e.target.value })}
                  className="w-full h-8 rounded cursor-pointer border border-slate-300 dark:border-slate-700 p-0.5 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Stroke (pt)
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={annotation.strokeWidth}
                  onChange={(e) =>
                    onUpdateAnnotation(annotation.id, { strokeWidth: Number(e.target.value) || 2 })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                <span>Opacity</span>
                <span className="font-mono tabular-nums">{Math.round(annotation.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={annotation.opacity}
                onChange={(e) =>
                  onUpdateAnnotation(annotation.id, { opacity: Number(e.target.value) })
                }
                className="w-full accent-red-600"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // 6. Default Inspector (Page Forensics + Watermark + Page Numbers)
  return (
    <div className="p-4 space-y-5 text-sm">
      <div>
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Page Inspector
        </h3>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Click any text, image, or annotation on the page to edit its properties.
        </p>
      </div>

      {pageMeta && (
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Dimensions</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {Math.round(pageMeta.width)} × {Math.round(pageMeta.height)} pt
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Editable Text Spans</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {pageMeta.textSpans.length}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Detected Fonts</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {pageMeta.uniqueFonts.length}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Page Type</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {pageMeta.isLikelyScanned ? 'Scanned Image' : 'Native Digital PDF'}
            </span>
          </div>
        </div>
      )}

      {/* Document Watermark Quick Controls */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Watermark</span>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={watermark.enabled}
              onChange={(e) => onUpdateWatermark({ enabled: e.target.checked })}
              className="accent-red-600 rounded"
            />
            <span>Enable</span>
          </label>
        </div>

        {watermark.enabled && (
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={watermark.text}
              onChange={(e) => onUpdateWatermark({ text: e.target.value })}
              placeholder="CONFIDENTIAL"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={watermark.position}
                onChange={(e) =>
                  onUpdateWatermark({
                    position: e.target.value as WatermarkConfig['position'],
                  })
                }
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="center">Center</option>
                <option value="tiled">Tiled</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
              <input
                type="color"
                value={watermark.color}
                onChange={(e) => onUpdateWatermark({ color: e.target.value })}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Opacity</span>
                <span className="font-mono">{Math.round(watermark.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.8}
                step={0.04}
                value={watermark.opacity}
                onChange={(e) => onUpdateWatermark({ opacity: Number(e.target.value) })}
                className="w-full accent-red-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* Document Page Numbers Quick Controls */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Page Numbers
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={pageNumbers.enabled}
              onChange={(e) => onUpdatePageNumbers({ enabled: e.target.checked })}
              className="accent-red-600 rounded"
            />
            <span>Enable</span>
          </label>
        </div>

        {pageNumbers.enabled && (
          <div className="space-y-2.5 text-xs">
            <select
              value={pageNumbers.format}
              onChange={(e) =>
                onUpdatePageNumbers({ format: e.target.value as PageNumberConfig['format'] })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="page-of">Page 1 of N</option>
              <option value="number">1, 2, 3...</option>
              <option value="slash">1 / N</option>
            </select>
            <select
              value={pageNumbers.position}
              onChange={(e) =>
                onUpdatePageNumbers({ position: e.target.value as PageNumberConfig['position'] })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="bottom-center">Bottom Center</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-right">Top Right</option>
              <option value="top-center">Top Center</option>
            </select>
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <Info className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" />
        <span>
          Double-click any existing text directly on the page to edit in place while preserving original font size, weight, color, and background fill.
        </span>
      </div>
    </div>
  );
};
