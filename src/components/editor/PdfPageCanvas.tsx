import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { renderPageToCanvas, sampleBackgroundColorsFromCanvas } from '../../lib/pdfAnalyzer';
import type {
  AddedTextElement,
  AnnotationElement,
  AnnotationType,
  DetectedImageRegion,
  DetectedTextSpan,
  ImageElement,
  PageNumberConfig,
  WatermarkConfig,
} from '../../types/pdf';
import type { SelectedEditorItem } from './EditorPropertiesPanel';

export type ActiveCanvasTool =
  | 'select'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'freehand';

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageIndex: number;
  pageWidth: number;
  pageHeight: number;
  totalPages: number;
  zoom: number;
  extraRotation: number;
  activeTool: ActiveCanvasTool;
  drawColor: string;
  spans: DetectedTextSpan[];
  detectedImages: DetectedImageRegion[];
  addedTexts: AddedTextElement[];
  images: ImageElement[];
  annotations: AnnotationElement[];
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  selected: SelectedEditorItem;
  searchQuery: string;
  activeSearchSpanId: string | null;
  showTextGuides: boolean;
  onSelect: (item: SelectedEditorItem) => void;
  onSampledSpans: (pageIndex: number, updated: DetectedTextSpan[]) => void;
  onUpdateDetectedSpan: (id: string, patch: Partial<DetectedTextSpan>) => void;
  onUpdateAddedText: (id: string, patch: Partial<AddedTextElement>) => void;
  onUpdateImage: (id: string, patch: Partial<ImageElement>) => void;
  onUpdateAnnotation: (id: string, patch: Partial<AnnotationElement>) => void;
  onAddAnnotation: (annot: AnnotationElement) => void;
}

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageIndex,
  pageWidth,
  pageHeight,
  totalPages,
  zoom,
  extraRotation,
  activeTool,
  drawColor,
  spans,
  detectedImages,
  addedTexts,
  images,
  annotations,
  watermark,
  pageNumbers,
  selected,
  searchQuery,
  activeSearchSpanId,
  showTextGuides,
  onSelect,
  onSampledSpans,
  onUpdateDetectedSpan,
  onUpdateAddedText,
  onUpdateImage,
  onUpdateAnnotation,
  onAddAnnotation,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const sampledPageRef = useRef<Set<number>>(new Set());

  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  // Drag / Resize state
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    kind: 'detected-text' | 'added-text' | 'image' | 'annotation';
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Live drawing state
  const [draftAnnot, setDraftAnnot] = useState<{
    type: AnnotationType;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    points: Array<{ x: number; y: number }>;
  } | null>(null);

  // Render PDF page canvas
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRendering(true);
    renderPageToCanvas(pdfDoc, pageIndex, canvas, zoom, extraRotation)
      .then(() => {
        if (cancelled) return;
        setRendering(false);
        // Sample real background colors once per page when unrotated so text replacements match tinted cells/banners!
        if (extraRotation === 0 && !sampledPageRef.current.has(pageIndex) && spans.length > 0) {
          sampledPageRef.current.add(pageIndex);
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const sampled = sampleBackgroundColorsFromCanvas(canvas, zoom * dpr, spans);
          onSampledSpans(pageIndex, sampled);
        }
      })
      .catch(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageIndex, zoom, extraRotation]);

  // Reset inline editing when page changes
  useEffect(() => {
    setInlineEditingId(null);
  }, [pageIndex]);

  const toPdfCoords = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
  };

  // Global move/resize listeners
  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (ds) {
      const dx = (e.clientX - ds.startClientX) / zoom;
      const dy = (e.clientY - ds.startClientY) / zoom;

      if (ds.mode === 'move') {
        const nx = Math.round((ds.origX + dx) * 10) / 10;
        const ny = Math.round((ds.origY + dy) * 10) / 10;
        if (ds.kind === 'detected-text') {
          onUpdateDetectedSpan(ds.id, { x: nx, y: ny, modified: true });
        } else if (ds.kind === 'added-text') {
          onUpdateAddedText(ds.id, { x: nx, y: ny });
        } else if (ds.kind === 'image') {
          onUpdateImage(ds.id, { x: nx, y: ny });
        } else if (ds.kind === 'annotation') {
          onUpdateAnnotation(ds.id, { x: nx, y: ny });
        }
      } else {
        const nw = Math.max(24, Math.round((ds.origW + dx) * 10) / 10);
        const nh = Math.max(16, Math.round((ds.origH + dy) * 10) / 10);
        if (ds.kind === 'detected-text') {
          onUpdateDetectedSpan(ds.id, { width: nw, height: nh, modified: true });
        } else if (ds.kind === 'added-text') {
          onUpdateAddedText(ds.id, { width: nw, height: nh });
        } else if (ds.kind === 'image') {
          onUpdateImage(ds.id, { width: nw, height: nh });
        } else if (ds.kind === 'annotation') {
          onUpdateAnnotation(ds.id, { width: nw, height: nh });
        }
      }
      return;
    }

    if (draftAnnot) {
      const pt = toPdfCoords(e.clientX, e.clientY);
      setDraftAnnot((prev) =>
        prev
          ? {
              ...prev,
              currX: pt.x,
              currY: pt.y,
              points: prev.type === 'freehand' ? [...prev.points, pt] : prev.points,
            }
          : null
      );
    }
  };

  const handleOverlayPointerUp = () => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      return;
    }

    if (draftAnnot) {
      const id = `annot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const minX = Math.min(draftAnnot.startX, draftAnnot.currX);
      const minY = Math.min(draftAnnot.startY, draftAnnot.currY);
      const w = Math.abs(draftAnnot.currX - draftAnnot.startX);
      const h = Math.abs(draftAnnot.currY - draftAnnot.startY);

      if (draftAnnot.type === 'freehand' && draftAnnot.points.length > 2) {
        const xs = draftAnnot.points.map((p) => p.x);
        const ys = draftAnnot.points.map((p) => p.y);
        const fx = Math.min(...xs);
        const fy = Math.min(...ys);
        onAddAnnotation({
          id,
          pageIndex,
          type: 'freehand',
          x: fx,
          y: fy,
          width: Math.max(10, Math.max(...xs) - fx),
          height: Math.max(10, Math.max(...ys) - fy),
          color: drawColor,
          opacity: 1,
          strokeWidth: 2.2,
          points: draftAnnot.points,
        });
      } else if (draftAnnot.type === 'line' || draftAnnot.type === 'arrow') {
        if (Math.hypot(draftAnnot.currX - draftAnnot.startX, draftAnnot.currY - draftAnnot.startY) > 6) {
          onAddAnnotation({
            id,
            pageIndex,
            type: draftAnnot.type,
            x: draftAnnot.startX,
            y: draftAnnot.startY,
            x2: draftAnnot.currX,
            y2: draftAnnot.currY,
            width: Math.max(4, w),
            height: Math.max(4, h),
            color: drawColor,
            opacity: 1,
            strokeWidth: 2,
          });
        }
      } else if (w > 5 || h > 5) {
        onAddAnnotation({
          id,
          pageIndex,
          type: draftAnnot.type,
          x: minX,
          y: minY,
          width: Math.max(14, w),
          height:
            draftAnnot.type === 'underline' || draftAnnot.type === 'strikethrough'
              ? Math.max(10, h)
              : Math.max(10, h),
          color: draftAnnot.type === 'highlight' ? '#facc15' : drawColor,
          opacity: draftAnnot.type === 'highlight' ? 0.38 : 1,
          strokeWidth: 2,
        });
      }
      setDraftAnnot(null);
    }
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== overlayRef.current) return;
    setInlineEditingId(null);

    if (activeTool === 'select') {
      onSelect(null);
      return;
    }

    const pt = toPdfCoords(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftAnnot({
      type: activeTool,
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
      points: [pt],
    });
  };

  const startDrag = (
    e: React.PointerEvent,
    mode: 'move' | 'resize',
    kind: 'detected-text' | 'added-text' | 'image' | 'annotation',
    id: string,
    origX: number,
    origY: number,
    origW: number,
    origH: number
  ) => {
    if (activeTool !== 'select') return;
    e.stopPropagation();
    overlayRef.current?.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      kind,
      id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
      origW,
      origH,
    };
  };

  const displayWidth = pageWidth * zoom;
  const displayHeight = pageHeight * zoom;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <div
      className="relative mx-auto bg-white shadow-xl border border-slate-300/80 dark:border-slate-700 select-none"
      style={{ width: displayWidth, height: displayHeight }}
    >
      {/* Base PDF Rendered Canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />

      {rendering && (
        <div className="absolute inset-0 bg-white/40 flex items-center justify-center pointer-events-none z-40">
          <div className="w-7 h-7 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin" />
        </div>
      )}

      {/* Interactive Overlay (only aligned cleanly at 0° extra rotation; warns otherwise) */}
      <div
        ref={overlayRef}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handleOverlayPointerMove}
        onPointerUp={handleOverlayPointerUp}
        className={`absolute inset-0 ${
          activeTool === 'select' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      >
        {/* 1. Detected Original PDF Image Regions */}
        {detectedImages.map((imgReg) => {
          const isSelected = selected?.kind === 'detected-image' && selected.id === imgReg.id;
          return (
            <div
              key={imgReg.id}
              onClick={(e) => {
                if (activeTool !== 'select') return;
                e.stopPropagation();
                onSelect({ kind: 'detected-image', id: imgReg.id });
              }}
              style={{
                left: imgReg.x * zoom,
                top: imgReg.y * zoom,
                width: imgReg.width * zoom,
                height: imgReg.height * zoom,
                backgroundColor: imgReg.deleted ? imgReg.coverColor || '#ffffff' : 'transparent',
              }}
              className={`absolute transition-colors ${
                isSelected
                  ? 'ring-2 ring-red-500 bg-red-500/5'
                  : 'hover:ring-1 hover:ring-blue-400/70'
              }`}
              title="Detected PDF image — click to replace or cover"
            />
          );
        })}

        {/* 2. Detected Existing PDF Text Spans */}
        {spans.map((span) => {
          const isSelected = selected?.kind === 'detected-text' && selected.id === span.id;
          const isInlineEditing = inlineEditingId === span.id;
          const matchesSearch =
            normalizedQuery.length > 0 &&
            !span.deleted &&
            span.text.toLowerCase().includes(normalizedQuery);
          const isCurrentMatch = activeSearchSpanId === span.id;

          return (
            <React.Fragment key={span.id}>
              {/* Original-position background cover patch whenever modified or deleted */}
              {(span.modified || span.deleted) && (
                <div
                  style={{
                    left: (span.origX - 1.5) * zoom,
                    top: (span.origY - 1.2) * zoom,
                    width: (span.origWidth + 3) * zoom,
                    height: (span.origHeight + 2.4) * zoom,
                    backgroundColor: span.backgroundColor || '#ffffff',
                  }}
                  className="absolute pointer-events-none"
                />
              )}

              {/* Interactive Text Span Container */}
              <div
                onClick={(e) => {
                  if (activeTool !== 'select') return;
                  e.stopPropagation();
                  onSelect({ kind: 'detected-text', id: span.id });
                }}
                onDoubleClick={(e) => {
                  if (activeTool !== 'select' || span.deleted) return;
                  e.stopPropagation();
                  onSelect({ kind: 'detected-text', id: span.id });
                  setInlineEditingId(span.id);
                }}
                onPointerDown={(e) => {
                  if (isSelected && !isInlineEditing) {
                    startDrag(e, 'move', 'detected-text', span.id, span.x, span.y, span.width, span.height);
                  }
                }}
                style={{
                  left: span.x * zoom,
                  top: span.y * zoom,
                  width: Math.max(16, span.width * zoom),
                  minHeight: Math.max(12, span.height * zoom),
                  transform: span.rotation ? `rotate(${span.rotation}deg)` : undefined,
                  transformOrigin: 'top left',
                  backgroundColor:
                    !span.deleted && span.highlightColor
                      ? `${span.highlightColor}75`
                      : matchesSearch
                        ? isCurrentMatch
                          ? 'rgba(245, 158, 11, 0.45)'
                          : 'rgba(253, 224, 71, 0.35)'
                        : undefined,
                }}
                className={`absolute group ${
                  activeTool === 'select' ? 'cursor-text' : 'pointer-events-none'
                } ${
                  isSelected
                    ? 'ring-2 ring-red-500 z-20'
                    : showTextGuides
                      ? 'ring-1 ring-blue-400/40 hover:ring-blue-500 hover:bg-blue-500/5'
                      : 'hover:ring-1 hover:ring-blue-500/70 hover:bg-blue-500/5'
                }`}
              >
                {isInlineEditing ? (
                  <textarea
                    autoFocus
                    value={span.text}
                    onChange={(e) =>
                      onUpdateDetectedSpan(span.id, { text: e.target.value, modified: true })
                    }
                    onBlur={() => setInlineEditingId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setInlineEditingId(null);
                    }}
                    style={{
                      fontFamily: span.cssFontFamily,
                      fontSize: span.fontSize * zoom,
                      fontWeight: span.fontWeight,
                      fontStyle: span.fontStyle,
                      textDecoration: span.underline ? 'underline' : 'none',
                      color: span.color,
                      textAlign: span.align,
                      letterSpacing: `${span.letterSpacing * zoom}px`,
                      lineHeight: span.lineHeight,
                      backgroundColor: span.backgroundColor || '#ffffff',
                    }}
                    className="w-full h-full min-h-[1.3em] resize-none outline-none p-0 m-0 overflow-hidden"
                  />
                ) : (
                  span.modified &&
                  !span.deleted && (
                    <div
                      style={{
                        fontFamily: span.cssFontFamily,
                        fontSize: span.fontSize * zoom,
                        fontWeight: span.fontWeight,
                        fontStyle: span.fontStyle,
                        textDecoration: span.underline ? 'underline' : 'none',
                        color: span.color,
                        textAlign: span.align,
                        letterSpacing: `${span.letterSpacing * zoom}px`,
                        lineHeight: span.lineHeight,
                        whiteSpace: 'pre-wrap',
                      }}
                      className="w-full leading-tight"
                    >
                      {span.text}
                    </div>
                  )
                )}

                {span.deleted && isSelected && (
                  <div className="text-[10px] font-mono text-red-600 bg-red-50/90 px-1">
                    Deleted
                  </div>
                )}

                {/* Resize Handle */}
                {isSelected && !isInlineEditing && (
                  <div
                    onPointerDown={(e) =>
                      startDrag(e, 'resize', 'detected-text', span.id, span.x, span.y, span.width, span.height)
                    }
                    className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-red-600 border border-white cursor-nwse-resize z-30"
                  />
                )}
              </div>
            </React.Fragment>
          );
        })}

        {/* 3. Added New Text Boxes / Headings / Paragraphs */}
        {addedTexts.map((item) => {
          const isSelected = selected?.kind === 'added-text' && selected.id === item.id;
          const isEditing = inlineEditingId === item.id;
          return (
            <div
              key={item.id}
              onClick={(e) => {
                if (activeTool !== 'select') return;
                e.stopPropagation();
                onSelect({ kind: 'added-text', id: item.id });
              }}
              onDoubleClick={(e) => {
                if (activeTool !== 'select') return;
                e.stopPropagation();
                onSelect({ kind: 'added-text', id: item.id });
                setInlineEditingId(item.id);
              }}
              onPointerDown={(e) => {
                if (!isEditing) {
                  onSelect({ kind: 'added-text', id: item.id });
                  startDrag(e, 'move', 'added-text', item.id, item.x, item.y, item.width, item.height);
                }
              }}
              style={{
                left: item.x * zoom,
                top: item.y * zoom,
                width: item.width * zoom,
                minHeight: item.height * zoom,
                backgroundColor: item.backgroundColor || 'transparent',
                borderColor: item.borderColor || undefined,
                borderWidth: item.borderColor ? 1 : 0,
                borderStyle: item.borderColor ? 'solid' : undefined,
                padding: item.backgroundColor || item.borderColor ? 6 * zoom : 2 * zoom,
              }}
              className={`absolute ${
                activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'
              } ${
                isSelected
                  ? 'ring-2 ring-red-500 z-25'
                  : 'ring-1 ring-dashed ring-slate-400/60 hover:ring-red-400'
              }`}
            >
              {isEditing ? (
                <textarea
                  autoFocus
                  value={item.text}
                  onChange={(e) => onUpdateAddedText(item.id, { text: e.target.value })}
                  onBlur={() => setInlineEditingId(null)}
                  style={{
                    fontFamily: item.cssFontFamily,
                    fontSize: item.fontSize * zoom,
                    fontWeight: item.fontWeight,
                    fontStyle: item.fontStyle,
                    textDecoration: item.underline ? 'underline' : 'none',
                    color: item.color,
                    textAlign: item.align,
                    letterSpacing: `${item.letterSpacing * zoom}px`,
                    lineHeight: item.lineHeight,
                  }}
                  className="w-full h-full min-h-[2em] bg-transparent resize-none outline-none"
                />
              ) : (
                <div
                  style={{
                    fontFamily: item.cssFontFamily,
                    fontSize: item.fontSize * zoom,
                    fontWeight: item.fontWeight,
                    fontStyle: item.fontStyle,
                    textDecoration: item.underline ? 'underline' : 'none',
                    color: item.color,
                    textAlign: item.align,
                    letterSpacing: `${item.letterSpacing * zoom}px`,
                    lineHeight: item.lineHeight,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {item.text}
                </div>
              )}

              {isSelected && !isEditing && (
                <div
                  onPointerDown={(e) =>
                    startDrag(e, 'resize', 'added-text', item.id, item.x, item.y, item.width, item.height)
                  }
                  className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-red-600 border border-white cursor-nwse-resize z-30"
                />
              )}
            </div>
          );
        })}

        {/* 4. Inserted Images */}
        {images.map((imgEl) => {
          const isSelected = selected?.kind === 'image' && selected.id === imgEl.id;
          return (
            <div
              key={imgEl.id}
              onClick={(e) => {
                if (activeTool !== 'select') return;
                e.stopPropagation();
                onSelect({ kind: 'image', id: imgEl.id });
              }}
              onPointerDown={(e) => {
                onSelect({ kind: 'image', id: imgEl.id });
                startDrag(e, 'move', 'image', imgEl.id, imgEl.x, imgEl.y, imgEl.width, imgEl.height);
              }}
              style={{
                left: imgEl.x * zoom,
                top: imgEl.y * zoom,
                width: imgEl.width * zoom,
                height: imgEl.height * zoom,
                transform: imgEl.rotation ? `rotate(${imgEl.rotation}deg)` : undefined,
                opacity: imgEl.opacity,
              }}
              className={`absolute overflow-hidden ${
                activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'
              } ${isSelected ? 'ring-2 ring-red-500 z-25' : 'hover:ring-1 hover:ring-red-400'}`}
            >
              <img
                src={imgEl.dataUrl}
                alt={imgEl.fileName}
                draggable={false}
                style={{
                  width: `${100 / Math.max(0.1, imgEl.crop.w)}%`,
                  height: `${100 / Math.max(0.1, imgEl.crop.h)}%`,
                  transform: `translate(-${imgEl.crop.x * 100}%, -${imgEl.crop.y * 100}%)`,
                  maxWidth: 'none',
                }}
                className="object-cover pointer-events-none"
              />
              {isSelected && (
                <div
                  onPointerDown={(e) =>
                    startDrag(e, 'resize', 'image', imgEl.id, imgEl.x, imgEl.y, imgEl.width, imgEl.height)
                  }
                  className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-xs bg-red-600 border border-white cursor-nwse-resize z-30"
                />
              )}
            </div>
          );
        })}

        {/* 5. Annotations (SVG Layer for Vector Shapes, Freehand, Lines, Arrows) */}
        <svg
          width={displayWidth}
          height={displayHeight}
          className="absolute inset-0 pointer-events-none overflow-visible"
        >
          <defs>
            <marker
              id="pdf-arrowhead"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L7,3 z" fill="currentColor" />
            </marker>
          </defs>

          {annotations.map((a) => {
            if (a.type === 'line' || a.type === 'arrow') {
              const x1 = a.x * zoom;
              const y1 = a.y * zoom;
              const x2 = (a.x2 ?? a.x + a.width) * zoom;
              const y2 = (a.y2 ?? a.y + a.height) * zoom;
              return (
                <g
                  key={a.id}
                  style={{ color: a.color }}
                  className={activeTool === 'select' ? 'pointer-events-auto cursor-pointer' : ''}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'annotation', id: a.id });
                  }}
                >
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={a.color}
                    strokeWidth={a.strokeWidth * zoom}
                    strokeOpacity={a.opacity}
                    markerEnd={a.type === 'arrow' ? 'url(#pdf-arrowhead)' : undefined}
                  />
                </g>
              );
            }
            if (a.type === 'freehand' && a.points && a.points.length > 1) {
              const d = a.points
                .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * zoom} ${p.y * zoom}`)
                .join(' ');
              return (
                <path
                  key={a.id}
                  d={d}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={a.strokeWidth * zoom}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={a.opacity}
                  className={activeTool === 'select' ? 'pointer-events-auto cursor-pointer' : ''}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'annotation', id: a.id });
                  }}
                />
              );
            }
            return null;
          })}

          {/* Live Draft Drawing Preview */}
          {draftAnnot && (draftAnnot.type === 'line' || draftAnnot.type === 'arrow') && (
            <line
              x1={draftAnnot.startX * zoom}
              y1={draftAnnot.startY * zoom}
              x2={draftAnnot.currX * zoom}
              y2={draftAnnot.currY * zoom}
              stroke={drawColor}
              strokeWidth={2 * zoom}
              strokeDasharray="4 3"
            />
          )}
          {draftAnnot && draftAnnot.type === 'freehand' && draftAnnot.points.length > 1 && (
            <path
              d={draftAnnot.points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x * zoom} ${p.y * zoom}`)
                .join(' ')}
              fill="none"
              stroke={drawColor}
              strokeWidth={2.2 * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* Box-based Annotations (Highlight, Underline, Strikethrough, Rect, Ellipse, Sticky Note, Comment, Signature, Hyperlink) */}
        {annotations
          .filter((a) => a.type !== 'line' && a.type !== 'arrow' && a.type !== 'freehand')
          .map((annot) => {
            const isSelected = selected?.kind === 'annotation' && selected.id === annot.id;

            return (
              <div
                key={annot.id}
                onClick={(e) => {
                  if (activeTool !== 'select') return;
                  e.stopPropagation();
                  onSelect({ kind: 'annotation', id: annot.id });
                }}
                onPointerDown={(e) => {
                  onSelect({ kind: 'annotation', id: annot.id });
                  startDrag(e, 'move', 'annotation', annot.id, annot.x, annot.y, annot.width, annot.height);
                }}
                style={{
                  left: annot.x * zoom,
                  top: annot.y * zoom,
                  width: annot.width * zoom,
                  height: annot.height * zoom,
                }}
                className={`absolute ${
                  activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'
                } ${isSelected ? 'ring-2 ring-red-500 z-25' : ''}`}
              >
                {annot.type === 'highlight' && (
                  <div
                    className="w-full h-full"
                    style={{ backgroundColor: annot.color, opacity: annot.opacity }}
                  />
                )}
                {annot.type === 'underline' && (
                  <div
                    className="w-full h-full flex items-end"
                  >
                    <div
                      className="w-full"
                      style={{
                        height: Math.max(1.5, annot.strokeWidth * zoom),
                        backgroundColor: annot.color,
                      }}
                    />
                  </div>
                )}
                {annot.type === 'strikethrough' && (
                  <div className="w-full h-full flex items-center">
                    <div
                      className="w-full"
                      style={{
                        height: Math.max(1.5, annot.strokeWidth * zoom),
                        backgroundColor: annot.color,
                      }}
                    />
                  </div>
                )}
                {annot.type === 'rect' && (
                  <div
                    className="w-full h-full"
                    style={{
                      border: `${annot.strokeWidth * zoom}px solid ${annot.color}`,
                      backgroundColor: annot.fillColor || 'transparent',
                      opacity: annot.opacity,
                    }}
                  />
                )}
                {annot.type === 'ellipse' && (
                  <div
                    className="w-full h-full rounded-full"
                    style={{
                      border: `${annot.strokeWidth * zoom}px solid ${annot.color}`,
                      backgroundColor: annot.fillColor || 'transparent',
                      opacity: annot.opacity,
                    }}
                  />
                )}
                {(annot.type === 'sticky-note' || annot.type === 'comment') && (
                  <div
                    className={`w-full h-full p-1.5 rounded border shadow-xs overflow-hidden ${
                      annot.type === 'sticky-note'
                        ? 'bg-yellow-200/95 border-yellow-500 text-slate-900'
                        : 'bg-sky-100/95 border-sky-500 text-slate-900'
                    }`}
                    style={{ fontSize: Math.max(9, 9.5 * zoom) }}
                  >
                    <div className="font-semibold truncate text-[0.88em]">
                      {annot.type === 'sticky-note'
                        ? 'Sticky Note'
                        : `Comment · ${annot.author || 'Reviewer'}`}
                    </div>
                    <div className="mt-0.5 leading-snug line-clamp-3">
                      {annot.noteText || 'Click right panel to add note...'}
                    </div>
                  </div>
                )}
                {annot.type === 'signature' && annot.signatureDataUrl && (
                  <img
                    src={annot.signatureDataUrl}
                    alt="Visual signature"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                )}
                {annot.type === 'hyperlink' && (
                  <div
                    className="w-full h-full flex items-center px-1 text-blue-700 underline truncate bg-blue-500/5 border border-dashed border-blue-400/60"
                    style={{ fontSize: Math.max(9, 10.5 * zoom) }}
                    title={annot.url}
                  >
                    {annot.linkLabel || annot.url || 'https://example.com'}
                  </div>
                )}

                {isSelected && (
                  <div
                    onPointerDown={(e) =>
                      startDrag(e, 'resize', 'annotation', annot.id, annot.x, annot.y, annot.width, annot.height)
                    }
                    className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-red-600 border border-white cursor-nwse-resize z-30"
                  />
                )}
              </div>
            );
          })}

        {/* Draft Box Preview */}
        {draftAnnot &&
          draftAnnot.type !== 'line' &&
          draftAnnot.type !== 'arrow' &&
          draftAnnot.type !== 'freehand' && (
            <div
              style={{
                left: Math.min(draftAnnot.startX, draftAnnot.currX) * zoom,
                top: Math.min(draftAnnot.startY, draftAnnot.currY) * zoom,
                width: Math.abs(draftAnnot.currX - draftAnnot.startX) * zoom,
                height: Math.abs(draftAnnot.currY - draftAnnot.startY) * zoom,
                backgroundColor:
                  draftAnnot.type === 'highlight' ? 'rgba(250, 204, 21, 0.35)' : 'transparent',
                border: `1.5px dashed ${drawColor}`,
                borderRadius: draftAnnot.type === 'ellipse' ? '9999px' : '0px',
              }}
              className="absolute pointer-events-none"
            />
          )}

        {/* Live Watermark Preview */}
        {watermark.enabled && watermark.text.trim() && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center">
            <span
              style={{
                color: watermark.color,
                opacity: watermark.opacity,
                fontSize: watermark.fontSize * zoom,
                transform: `rotate(${-watermark.rotation}deg)`,
                fontWeight: 700,
              }}
              className="whitespace-nowrap select-none"
            >
              {watermark.text}
            </span>
          </div>
        )}

        {/* Live Page Number Preview */}
        {pageNumbers.enabled && (
          <div
            style={{
              color: pageNumbers.color,
              fontSize: pageNumbers.fontSize * zoom,
              padding: (pageNumbers.margin || 20) * zoom,
            }}
            className={`absolute inset-0 pointer-events-none flex ${
              pageNumbers.position.startsWith('top') ? 'items-start' : 'items-end'
            } ${
              pageNumbers.position.endsWith('left')
                ? 'justify-start'
                : pageNumbers.position.endsWith('right')
                  ? 'justify-end'
                  : 'justify-center'
            }`}
          >
            <span className="font-sans">
              {pageNumbers.format === 'page-of'
                ? `Page ${pageNumbers.startNumber + pageIndex} of ${totalPages + pageNumbers.startNumber - 1}`
                : pageNumbers.format === 'slash'
                  ? `${pageNumbers.startNumber + pageIndex} / ${totalPages + pageNumbers.startNumber - 1}`
                  : `${pageNumbers.startNumber + pageIndex}`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
