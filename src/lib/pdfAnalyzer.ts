import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { pdfjsLib, ensurePdfWorker, cloneBytes } from './pdfWorker';
import { analyzePdfFont } from './fontMatcher';
import type {
  DetectedImageRegion,
  DetectedTextSpan,
  FontDetectionResult,
  PageAnalysis,
  TextAlign,
} from '../types/pdf';

interface RawExtractedItem {
  str: string;
  x: number;
  y: number; // Top-left origin Y (top of glyph box)
  baselineY: number;
  width: number;
  height: number;
  fontSize: number;
  rawFontName: string;
  styleFontFamily: string;
  rotation: number;
  color: string;
  hasEOL: boolean;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function cmykToHex(c: number, m: number, y: number, k: number): string {
  const r = 255 * (1 - c) * (1 - k);
  const g = 255 * (1 - m) * (1 - k);
  const b = 255 * (1 - y) * (1 - k);
  return rgbToHex(r, g, b);
}

function normalizeColorVal(v: number): number {
  return v <= 1 ? v * 255 : v;
}

/**
 * Walks PDF.js operator list to extract text fill colors in sequence and detect embedded image bounding boxes.
 */
async function inspectOperatorList(
  page: PDFPageProxy,
  pageWidth: number,
  pageHeight: number
): Promise<{ textColors: string[]; imageRegions: DetectedImageRegion[]; totalImageArea: number }> {
  const textColors: string[] = [];
  const imageRegions: DetectedImageRegion[] = [];
  let totalImageArea = 0;

  try {
    const opList = await page.getOperatorList();
    const OPS = pdfjsLib.OPS;

    let currentFillColor = '#000000';
    const colorStack: string[] = [];
    // Track simple 2D CTM stack [a, b, c, d, e, f]
    let ctm: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
    const ctmStack: Array<[number, number, number, number, number, number]> = [];

    const multiplyCtm = (
      m1: [number, number, number, number, number, number],
      m2: [number, number, number, number, number, number]
    ): [number, number, number, number, number, number] => [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        colorStack.push(currentFillColor);
        ctmStack.push([...ctm]);
      } else if (fn === OPS.restore) {
        currentFillColor = colorStack.pop() ?? '#000000';
        ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
      } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
        ctm = multiplyCtm(ctm, [
          Number(args[0]),
          Number(args[1]),
          Number(args[2]),
          Number(args[3]),
          Number(args[4]),
          Number(args[5]),
        ]);
      } else if (fn === OPS.setFillRGBColor && args) {
        if (args.length >= 3) {
          currentFillColor = rgbToHex(
            normalizeColorVal(Number(args[0])),
            normalizeColorVal(Number(args[1])),
            normalizeColorVal(Number(args[2]))
          );
        } else if (typeof args[0] === 'string' && args[0].startsWith('#')) {
          currentFillColor = args[0];
        }
      } else if (fn === OPS.setFillGray && args && args.length >= 1) {
        const g = normalizeColorVal(Number(args[0]));
        currentFillColor = rgbToHex(g, g, g);
      } else if (fn === OPS.setFillCMYKColor && args && args.length >= 4) {
        currentFillColor = cmykToHex(
          Number(args[0]),
          Number(args[1]),
          Number(args[2]),
          Number(args[3])
        );
      } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
        textColors.push(currentFillColor);
      } else if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageMaskXObject
      ) {
        // Compute approximate image rectangle in top-left PDF points from CTM
        const imgW = Math.hypot(ctm[0], ctm[1]);
        const imgH = Math.hypot(ctm[2], ctm[3]);
        if (imgW >= 16 && imgH >= 16 && imgW <= pageWidth * 1.2 && imgH <= pageHeight * 1.2) {
          const x = Math.max(0, Math.min(pageWidth - 10, ctm[4]));
          const yBottom = ctm[5];
          const yTop = Math.max(0, pageHeight - (yBottom + imgH));
          const clampedW = Math.min(imgW, pageWidth - x);
          const clampedH = Math.min(imgH, pageHeight - yTop);
          if (clampedW > 12 && clampedH > 12) {
            totalImageArea += clampedW * clampedH;
            imageRegions.push({
              id: `pdf-img-${page.pageNumber - 1}-${imageRegions.length}`,
              pageIndex: page.pageNumber - 1,
              x: Math.round(x * 10) / 10,
              y: Math.round(yTop * 10) / 10,
              width: Math.round(clampedW * 10) / 10,
              height: Math.round(clampedH * 10) / 10,
            });
          }
        }
      }
    }
  } catch {
    // Non-fatal: fallback to default black text color if operator list fails
  }

  return { textColors, imageRegions, totalImageArea };
}

/**
 * Samples the median background pixel color just outside a text bounding box on a rendered canvas
 * so replacing text on tinted cells, shaded headers, or colored banners preserves the original design!
 */
export function sampleBackgroundColorsFromCanvas(
  canvas: HTMLCanvasElement,
  scale: number,
  spans: DetectedTextSpan[]
): DetectedTextSpan[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return spans;

  const cw = canvas.width;
  const ch = canvas.height;

  return spans.map((span) => {
    const px = Math.max(0, Math.floor(span.origX * scale));
    const py = Math.max(0, Math.floor(span.origY * scale));
    const pw = Math.max(2, Math.ceil(span.origWidth * scale));
    const ph = Math.max(2, Math.ceil(span.origHeight * scale));

    // Sample perimeter pixels just outside the text glyph box (2px above, 2px below, 2px left, 2px right)
    const sampleCoords: Array<[number, number]> = [];
    const topY = Math.max(0, py - 2);
    const botY = Math.min(ch - 1, py + ph + 2);
    const leftX = Math.max(0, px - 2);
    const rightX = Math.min(cw - 1, px + pw + 2);

    const stepX = Math.max(1, Math.floor(pw / 6));
    for (let sx = px; sx <= Math.min(cw - 1, px + pw); sx += stepX) {
      sampleCoords.push([sx, topY], [sx, botY]);
    }
    sampleCoords.push([leftX, Math.min(ch - 1, py + Math.floor(ph / 2))]);
    sampleCoords.push([rightX, Math.min(ch - 1, py + Math.floor(ph / 2))]);

    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];

    for (const [sx, sy] of sampleCoords) {
      try {
        const data = ctx.getImageData(sx, sy, 1, 1).data;
        if (data[3] > 200) {
          rs.push(data[0]);
          gs.push(data[1]);
          bs.push(data[2]);
        }
      } catch {
        // Ignore out-of-bounds
      }
    }

    if (rs.length === 0) return span;

    const median = (arr: number[]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };

    const bgHex = rgbToHex(median(rs), median(gs), median(bs));
    return {
      ...span,
      backgroundColor: bgHex,
    };
  });
}

function inferAlignment(x: number, width: number, pageWidth: number): TextAlign {
  const centerX = x + width / 2;
  const pageCenter = pageWidth / 2;
  const distToCenter = Math.abs(centerX - pageCenter);
  const rightMargin = pageWidth - (x + width);
  const leftMargin = x;

  if (distToCenter < 18 && leftMargin > 70 && rightMargin > 70) {
    return 'center';
  }
  if (rightMargin < 80 && leftMargin > pageWidth * 0.52) {
    return 'right';
  }
  return 'left';
}

/**
 * Attempts to resolve the real PostScript font name from PDF.js commonObjs
 * when textContent returns internal IDs like g_d0_f1.
 */
function resolveRealFontName(page: PDFPageProxy, fontId: string): string {
  try {
    const commonObjs = (page as unknown as { commonObjs?: { has: (k: string) => boolean; get: (k: string) => { name?: string; loadedName?: string } } }).commonObjs;
    if (commonObjs && commonObjs.has(fontId)) {
      const fontObj = commonObjs.get(fontId);
      if (fontObj && typeof fontObj.name === 'string' && fontObj.name.length > 0) {
        return fontObj.name;
      }
    }
  } catch {
    // Fallback to fontId
  }
  return fontId;
}

export async function loadPdfDocument(
  bytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({
    data: cloneBytes(bytes),
    password,
    useSystemFonts: true,
  });
  return loadingTask.promise;
}

export function disposePdfDocument(doc: PDFDocumentProxy | null | undefined): void {
  if (!doc) return;
  const maybeDestroyable = doc as unknown as { destroy?: () => Promise<void> };
  if (typeof maybeDestroyable.destroy === 'function') {
    maybeDestroyable.destroy().catch(() => {});
  } else if (typeof doc.cleanup === 'function') {
    doc.cleanup().catch(() => {});
  }
}

export async function analyzePdfPage(
  pdfDoc: PDFDocumentProxy,
  pageIndex: number
): Promise<PageAnalysis> {
  const page = await pdfDoc.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: 1 });
  const pageWidth = viewport.width;
  const pageHeight = viewport.height;

  const [textContent, opInfo] = await Promise.all([
    page.getTextContent({ includeMarkedContent: false }),
    inspectOperatorList(page, pageWidth, pageHeight),
  ]);

  const rawItems: RawExtractedItem[] = [];
  let colorCursor = 0;

  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const str = item.str;
    if (!str || str.trim().length === 0) {
      if (str.length > 0) colorCursor++;
      continue;
    }

    // Apply viewport transform to convert PDF coordinates to top-left screen points
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontScaleX = Math.hypot(tx[0], tx[1]);
    const fontScaleY = Math.hypot(tx[2], tx[3]);
    const fontSize = Math.max(5, Math.round(Math.max(fontScaleX, fontScaleY) * 10) / 10);
    const angleRad = Math.atan2(tx[1], tx[0]);
    let rotationDeg = Math.round((angleRad * 180) / Math.PI);
    if (Math.abs(rotationDeg) <= 2) rotationDeg = 0;

    const baselineY = tx[5];
    const height = Math.max(fontSize * 1.15, item.height || fontSize);
    const x = tx[4];
    const y = baselineY - fontSize * 0.86;
    const width = Math.max(4, item.width || str.length * fontSize * 0.55);

    const style = textContent.styles?.[item.fontName];
    const resolvedFontName = resolveRealFontName(page, item.fontName);
    const color =
      opInfo.textColors[Math.min(colorCursor, Math.max(0, opInfo.textColors.length - 1))] ||
      '#000000';
    colorCursor++;

    rawItems.push({
      str,
      x,
      y,
      baselineY,
      width,
      height,
      fontSize,
      rawFontName: resolvedFontName,
      styleFontFamily: style?.fontFamily || '',
      rotation: rotationDeg,
      color,
      hasEOL: Boolean(item.hasEOL),
    });
  }

  // Sort items top-to-bottom, left-to-right for reliable line grouping
  rawItems.sort((a, b) => {
    if (Math.abs(a.baselineY - b.baselineY) <= Math.max(a.fontSize, b.fontSize) * 0.38) {
      return a.x - b.x;
    }
    return a.baselineY - b.baselineY;
  });

  // Group adjacent horizontal fragments into cohesive editable spans (preserving table columns!)
  const grouped: DetectedTextSpan[] = [];
  const uniqueFontMap = new Map<string, FontDetectionResult>();

  let currentGroup: RawExtractedItem[] = [];

  const flushGroup = () => {
    if (currentGroup.length === 0) return;
    const first = currentGroup[0];
    const fontInfo = analyzePdfFont(first.rawFontName, first.styleFontFamily);
    uniqueFontMap.set(`${fontInfo.rawFontName}|${fontInfo.fontWeight}|${fontInfo.fontStyle}`, fontInfo);

    let combinedText = '';
    for (let i = 0; i < currentGroup.length; i++) {
      const part = currentGroup[i];
      if (i > 0) {
        const prev = currentGroup[i - 1];
        const gap = part.x - (prev.x + prev.width);
        if (gap > first.fontSize * 0.16 && !combinedText.endsWith(' ') && !part.str.startsWith(' ')) {
          combinedText += ' ';
        }
      }
      combinedText += part.str;
    }

    const minX = Math.min(...currentGroup.map((p) => p.x));
    const minY = Math.min(...currentGroup.map((p) => p.y));
    const maxRight = Math.max(...currentGroup.map((p) => p.x + p.width));
    const maxBottom = Math.max(...currentGroup.map((p) => p.y + p.height));

    const spanWidth = Math.max(10, Math.round((maxRight - minX) * 10) / 10);
    const spanHeight = Math.max(first.fontSize * 1.15, Math.round((maxBottom - minY) * 10) / 10);
    const roundedX = Math.round(minX * 10) / 10;
    const roundedY = Math.round(minY * 10) / 10;

    grouped.push({
      id: `span-p${pageIndex}-${grouped.length}`,
      pageIndex,
      originalText: combinedText,
      text: combinedText,
      deleted: false,
      modified: false,
      origX: roundedX,
      origY: roundedY,
      origWidth: spanWidth,
      origHeight: spanHeight,
      x: roundedX,
      y: roundedY,
      width: spanWidth,
      height: spanHeight,
      origFontSize: first.fontSize,
      fontSize: first.fontSize,
      rawFontName: fontInfo.rawFontName,
      fontFamily: fontInfo.cleanFontFamily,
      cssFontFamily: fontInfo.cssFontFamily,
      pdfFontCategory: fontInfo.pdfFontCategory,
      isEmbedded: fontInfo.isEmbedded,
      isSubset: fontInfo.isSubset,
      matchStatus: fontInfo.matchStatus,
      matchWarning: fontInfo.matchWarning,
      fontWeight: fontInfo.fontWeight,
      fontStyle: fontInfo.fontStyle,
      underline: false,
      color: first.color,
      backgroundColor: '#ffffff',
      highlightColor: null,
      align: inferAlignment(roundedX, spanWidth, pageWidth),
      letterSpacing: 0,
      lineHeight: 1.25,
      rotation: first.rotation,
      hasNeighborRight: false,
      availableRightWidth: Math.max(spanWidth, pageWidth - roundedX - 24),
    });

    currentGroup = [];
  };

  for (const item of rawItems) {
    if (currentGroup.length === 0) {
      currentGroup.push(item);
      continue;
    }

    const prev = currentGroup[currentGroup.length - 1];
    const sameBaseline = Math.abs(item.baselineY - prev.baselineY) <= Math.max(item.fontSize, prev.fontSize) * 0.35;
    const sameFontSize = Math.abs(item.fontSize - prev.fontSize) <= 1.2;
    const sameFont = item.rawFontName === prev.rawFontName;
    const sameColor = item.color === prev.color;
    const sameRotation = item.rotation === prev.rotation;
    const horizontalGap = item.x - (prev.x + prev.width);
    // Keep separate table columns apart by splitting whenever gap > 1.35x fontSize
    const isCloseHorizontally = horizontalGap >= -item.fontSize * 0.4 && horizontalGap <= item.fontSize * 1.35;

    if (sameBaseline && sameFontSize && sameFont && sameColor && sameRotation && isCloseHorizontally) {
      currentGroup.push(item);
    } else {
      flushGroup();
      currentGroup.push(item);
    }
  }
  flushGroup();

  // Compute safe availableRightWidth for each span to prevent overlapping table columns or adjacent text
  for (let i = 0; i < grouped.length; i++) {
    const span = grouped[i];
    let nearestRightX = pageWidth - 20;
    let hasNeighbor = false;

    for (let j = 0; j < grouped.length; j++) {
      if (i === j) continue;
      const other = grouped[j];
      const verticalOverlap =
        other.origY < span.origY + span.origHeight * 0.85 &&
        other.origY + other.origHeight > span.origY + span.origHeight * 0.15;
      if (verticalOverlap && other.origX > span.origX + span.origWidth - 2) {
        if (other.origX - 6 < nearestRightX) {
          nearestRightX = other.origX - 6;
          hasNeighbor = true;
        }
      }
    }

    span.hasNeighborRight = hasNeighbor;
    span.availableRightWidth = Math.max(span.origWidth, nearestRightX - span.origX);
  }

  const totalTextChars = grouped.reduce((acc, s) => acc + s.originalText.trim().length, 0);
  const pageArea = pageWidth * pageHeight;
  const imageCoverageRatio = pageArea > 0 ? opInfo.totalImageArea / pageArea : 0;
  const isLikelyScanned = totalTextChars < 20 && (imageCoverageRatio > 0.45 || opInfo.imageRegions.length > 0);
  const hasRotatedText = grouped.some((s) => Math.abs(s.rotation) > 2);
  const hasFallbackFonts = Array.from(uniqueFontMap.values()).some((f) => f.matchStatus !== 'exact');

  return {
    pageIndex,
    width: pageWidth,
    height: pageHeight,
    baseRotation: page.rotate || 0,
    textSpans: grouped,
    detectedImages: opInfo.imageRegions,
    isLikelyScanned,
    uniqueFonts: Array.from(uniqueFontMap.values()),
    hasComplexLayoutWarning: hasRotatedText || hasFallbackFonts || isLikelyScanned,
  };
}

export async function renderPageToCanvas(
  pdfDoc: PDFDocumentProxy,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number,
  extraRotationDeg: number = 0
): Promise<{ width: number; height: number }> {
  const page = await pdfDoc.getPage(pageIndex + 1);
  const totalRotation = ((page.rotate || 0) + extraRotationDeg) % 360;
  const viewport = page.getViewport({ scale, rotation: totalRotation });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: viewport.width, height: viewport.height };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return { width: viewport.width, height: viewport.height };
}

export async function renderPageThumbnailDataUrl(
  pdfDoc: PDFDocumentProxy,
  pageIndex: number,
  maxWidth: number = 180,
  extraRotationDeg: number = 0
): Promise<string> {
  const page = await pdfDoc.getPage(pageIndex + 1);
  const totalRotation = ((page.rotate || 0) + extraRotationDeg) % 360;
  const unscaled = page.getViewport({ scale: 1, rotation: totalRotation });
  const scale = maxWidth / Math.max(1, unscaled.width);
  const viewport = page.getViewport({ scale, rotation: totalRotation });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas.toDataURL('image/jpeg', 0.82);
}
