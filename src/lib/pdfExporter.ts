import {
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { cloneBytes } from './pdfWorker';
import type {
  AddedTextElement,
  AnnotationElement,
  DetectedImageRegion,
  DetectedTextSpan,
  EditorSnapshot,
  ExportResult,
  ImageElement,
  PageAnalysis,
  PdfFontCategory,
} from '../types/pdf';

function hexToPdfRgb(hex: string) {
  const clean = (hex || '#000000').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Strips characters outside WinAnsi encoding safely so pdf-lib StandardFonts never throws
 * an encoding error on special Unicode punctuation (smart quotes, em-dashes, bullets, etc.).
 */
function sanitizeWinAnsiText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
}

interface FontRegistry {
  getFont(category: PdfFontCategory, weight: 'normal' | 'bold', style: 'normal' | 'italic'): Promise<PDFFont>;
}

function createFontRegistry(pdfDoc: PDFDocument): FontRegistry {
  const cache = new Map<string, PDFFont>();

  return {
    async getFont(category, weight, style) {
      const key = `${category}-${weight}-${style}`;
      const existing = cache.get(key);
      if (existing) return existing;

      let stdFont: StandardFonts;
      if (category === 'times') {
        if (weight === 'bold' && style === 'italic') stdFont = StandardFonts.TimesRomanBoldItalic;
        else if (weight === 'bold') stdFont = StandardFonts.TimesRomanBold;
        else if (style === 'italic') stdFont = StandardFonts.TimesRomanItalic;
        else stdFont = StandardFonts.TimesRoman;
      } else if (category === 'courier') {
        if (weight === 'bold' && style === 'italic') stdFont = StandardFonts.CourierBoldOblique;
        else if (weight === 'bold') stdFont = StandardFonts.CourierBold;
        else if (style === 'italic') stdFont = StandardFonts.CourierOblique;
        else stdFont = StandardFonts.Courier;
      } else {
        if (weight === 'bold' && style === 'italic') stdFont = StandardFonts.HelveticaBoldOblique;
        else if (weight === 'bold') stdFont = StandardFonts.HelveticaBold;
        else if (style === 'italic') stdFont = StandardFonts.HelveticaOblique;
        else stdFont = StandardFonts.Helvetica;
      }

      const embedded = await pdfDoc.embedFont(stdFont);
      cache.set(key, embedded);
      return embedded;
    },
  };
}

function drawTextWithLetterSpacing(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  fontSize: number,
  color: ReturnType<typeof rgb>,
  letterSpacing: number,
  rotationDeg: number
) {
  const safeText = sanitizeWinAnsiText(text);
  if (!safeText) return;

  if (!letterSpacing || Math.abs(letterSpacing) < 0.05 || Math.abs(rotationDeg) > 0.5) {
    page.drawText(safeText, {
      x,
      y,
      size: fontSize,
      font,
      color,
      rotate: rotationDeg ? degrees(-rotationDeg) : undefined,
    });
    return;
  }

  let cursorX = x;
  for (let i = 0; i < safeText.length; i++) {
    const ch = safeText[i];
    page.drawText(ch, {
      x: cursorX,
      y,
      size: fontSize,
      font,
      color,
    });
    cursorX += font.widthOfTextAtSize(ch, fontSize) + letterSpacing;
  }
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = sanitizeWinAnsiText(text).split('\n');
  const out: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      out.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth || !current) {
        current = candidate;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }

  return out;
}

/**
 * Converts any dataUrl (JPG, PNG, WebP) and applies optional crop into PNG bytes ready for pdf-lib.
 */
async function prepareImagePngBytes(imgEl: ImageElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const sx = Math.round(img.naturalWidth * imgEl.crop.x);
      const sy = Math.round(img.naturalHeight * imgEl.crop.y);
      const sw = Math.max(1, Math.round(img.naturalWidth * imgEl.crop.w));
      const sh = Math.max(1, Math.round(img.naturalHeight * imgEl.crop.h));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not create image processing canvas.'));
        return;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      canvas.toBlob(async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode image for PDF embedding.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error(`Failed to decode image "${imgEl.fileName}".`));
    img.src = imgEl.dataUrl;
  });
}

async function dataUrlToBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

function addHyperlinkAnnotation(
  pdfDoc: PDFDocument,
  page: PDFPage,
  rect: [number, number, number, number],
  url: string
) {
  const safeUrl = url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:')
    ? url
    : `https://${url}`;

  const linkAnnot = pdfDoc.context.register(
    pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: rect,
      Border: [0, 0, 0],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(safeUrl),
      },
    })
  );

  const existingAnnots = page.node.lookup(PDFName.of('Annots'));
  if (existingAnnots && 'push' in existingAnnots && typeof existingAnnots.push === 'function') {
    (existingAnnots as unknown as { push: (v: unknown) => void }).push(linkAnnot);
  } else {
    page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkAnnot]));
  }
}

export async function exportEditedPdf(params: {
  originalBytes: Uint8Array;
  originalFileName: string;
  outputFileName: string;
  pagesMeta: PageAnalysis[];
  snapshot: EditorSnapshot;
}): Promise<ExportResult> {
  const { originalBytes, outputFileName, pagesMeta, snapshot } = params;
  const warnings: string[] = [];

  // Clone original bytes so the uploaded original file is NEVER modified
  const pdfDoc = await PDFDocument.load(cloneBytes(originalBytes), {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const fonts = createFontRegistry(pdfDoc);
  const pdfPages = pdfDoc.getPages();

  // Check if any modified text span used font substitution so we report transparently
  let substitutedFontCount = 0;

  for (let pIdx = 0; pIdx < pdfPages.length; pIdx++) {
    const page = pdfPages[pIdx];
    const meta = pagesMeta[pIdx];
    const pageSize = page.getSize();
    const pageW = meta?.width || pageSize.width;
    const pageH = meta?.height || pageSize.height;

    // Helper: screen top-left (x, y) to PDF bottom-left coordinates
    const toPdfY = (topY: number, height: number = 0) => pageH - topY - height;

    // 1. Cover deleted original PDF images
    const detectedImages: DetectedImageRegion[] = snapshot.detectedImagesByPage[pIdx] || [];
    for (const imgReg of detectedImages) {
      if (imgReg.deleted) {
        page.drawRectangle({
          x: imgReg.x,
          y: toPdfY(imgReg.y, imgReg.height),
          width: imgReg.width,
          height: imgReg.height,
          color: hexToPdfRgb(imgReg.coverColor || '#ffffff'),
        });
      }
    }

    // 2. Modified or deleted original text spans (with background-matched cover patch)
    const spans: DetectedTextSpan[] = snapshot.textSpansByPage[pIdx] || [];
    for (const span of spans) {
      if (!span.modified && !span.deleted) continue;

      if (span.modified && !span.deleted && span.matchStatus !== 'exact') {
        substitutedFontCount++;
      }

      // Cover original text tightly using the sampled underlying canvas background color
      const padX = 1.5;
      const padY = 1.2;
      page.drawRectangle({
        x: Math.max(0, span.origX - padX),
        y: Math.max(0, toPdfY(span.origY - padY, span.origHeight + padY * 2)),
        width: span.origWidth + padX * 2,
        height: span.origHeight + padY * 2,
        color: hexToPdfRgb(span.backgroundColor || '#ffffff'),
      });

      if (span.deleted || !span.text.trim()) continue;

      // Optional user highlight behind edited text
      if (span.highlightColor) {
        page.drawRectangle({
          x: span.x - 1,
          y: toPdfY(span.y, span.height),
          width: span.width + 2,
          height: span.height,
          color: hexToPdfRgb(span.highlightColor),
          opacity: 0.45,
        });
      }

      const font = await fonts.getFont(span.pdfFontCategory, span.fontWeight, span.fontStyle);
      const lines = sanitizeWinAnsiText(span.text).split('\n');
      const lineStep = span.fontSize * (span.lineHeight || 1.25);

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineWidth =
          font.widthOfTextAtSize(line, span.fontSize) +
          Math.max(0, line.length - 1) * (span.letterSpacing || 0);

        let drawX = span.x;
        if (span.align === 'center') {
          drawX = span.x + (span.width - lineWidth) / 2;
        } else if (span.align === 'right') {
          drawX = span.x + (span.width - lineWidth);
        }

        const baselineTopY = span.y + span.fontSize * 0.88 + li * lineStep;
        const pdfBaselineY = pageH - baselineTopY;

        drawTextWithLetterSpacing(
          page,
          line,
          drawX,
          pdfBaselineY,
          font,
          span.fontSize,
          hexToPdfRgb(span.color),
          span.letterSpacing || 0,
          span.rotation || 0
        );

        if (span.underline && line.trim().length > 0) {
          page.drawLine({
            start: { x: drawX, y: pdfBaselineY - Math.max(1.2, span.fontSize * 0.12) },
            end: { x: drawX + lineWidth, y: pdfBaselineY - Math.max(1.2, span.fontSize * 0.12) },
            thickness: Math.max(0.75, span.fontSize * 0.06),
            color: hexToPdfRgb(span.color),
          });
        }
      }
    }

    // 3. Added new text boxes / headings / paragraphs
    const pageAddedTexts: AddedTextElement[] = snapshot.addedTexts.filter((t) => t.pageIndex === pIdx);
    for (const item of pageAddedTexts) {
      if (item.backgroundColor) {
        page.drawRectangle({
          x: item.x,
          y: toPdfY(item.y, item.height),
          width: item.width,
          height: item.height,
          color: hexToPdfRgb(item.backgroundColor),
          borderColor: item.borderColor ? hexToPdfRgb(item.borderColor) : undefined,
          borderWidth: item.borderColor ? 1 : 0,
        });
      } else if (item.borderColor) {
        page.drawRectangle({
          x: item.x,
          y: toPdfY(item.y, item.height),
          width: item.width,
          height: item.height,
          borderColor: hexToPdfRgb(item.borderColor),
          borderWidth: 1,
        });
      }

      const font = await fonts.getFont(item.pdfFontCategory, item.fontWeight, item.fontStyle);
      const pad = item.backgroundColor || item.borderColor ? 6 : 2;
      const lines = wrapTextLines(item.text, font, item.fontSize, Math.max(20, item.width - pad * 2));
      const lineStep = item.fontSize * (item.lineHeight || 1.3);

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineWidth =
          font.widthOfTextAtSize(line, item.fontSize) +
          Math.max(0, line.length - 1) * (item.letterSpacing || 0);

        let drawX = item.x + pad;
        if (item.align === 'center') {
          drawX = item.x + (item.width - lineWidth) / 2;
        } else if (item.align === 'right') {
          drawX = item.x + item.width - pad - lineWidth;
        }

        const baselineTopY = item.y + pad + item.fontSize * 0.88 + li * lineStep;
        const pdfBaselineY = pageH - baselineTopY;

        drawTextWithLetterSpacing(
          page,
          line,
          drawX,
          pdfBaselineY,
          font,
          item.fontSize,
          hexToPdfRgb(item.color),
          item.letterSpacing || 0,
          item.rotation || 0
        );

        if (item.underline && line.trim().length > 0) {
          page.drawLine({
            start: { x: drawX, y: pdfBaselineY - Math.max(1.2, item.fontSize * 0.12) },
            end: { x: drawX + lineWidth, y: pdfBaselineY - Math.max(1.2, item.fontSize * 0.12) },
            thickness: Math.max(0.75, item.fontSize * 0.06),
            color: hexToPdfRgb(item.color),
          });
        }
      }
    }

    // 4. Inserted / Replaced Images
    const pageImages: ImageElement[] = snapshot.images.filter((img) => img.pageIndex === pIdx);
    for (const imgEl of pageImages) {
      try {
        const pngBytes = await prepareImagePngBytes(imgEl);
        const embeddedImg = await pdfDoc.embedPng(pngBytes);
        page.drawImage(embeddedImg, {
          x: imgEl.x,
          y: toPdfY(imgEl.y, imgEl.height),
          width: imgEl.width,
          height: imgEl.height,
          opacity: imgEl.opacity ?? 1,
          rotate: imgEl.rotation ? degrees(-imgEl.rotation) : undefined,
        });
      } catch {
        warnings.push(`Could not embed image "${imgEl.fileName}" on page ${pIdx + 1}.`);
      }
    }

    // 5. Annotations (Highlights, Shapes, Freehand, Comments, Sticky Notes, Visual Signatures, Hyperlinks)
    const pageAnnots: AnnotationElement[] = snapshot.annotations.filter((a) => a.pageIndex === pIdx);
    for (const annot of pageAnnots) {
      const pdfColor = hexToPdfRgb(annot.color);

      if (annot.type === 'highlight') {
        page.drawRectangle({
          x: annot.x,
          y: toPdfY(annot.y, annot.height),
          width: annot.width,
          height: annot.height,
          color: pdfColor,
          opacity: annot.opacity ?? 0.35,
        });
      } else if (annot.type === 'underline') {
        const lineY = toPdfY(annot.y + annot.height, 0);
        page.drawLine({
          start: { x: annot.x, y: lineY },
          end: { x: annot.x + annot.width, y: lineY },
          thickness: annot.strokeWidth || 1.8,
          color: pdfColor,
          opacity: annot.opacity ?? 1,
        });
      } else if (annot.type === 'strikethrough') {
        const midY = toPdfY(annot.y + annot.height / 2, 0);
        page.drawLine({
          start: { x: annot.x, y: midY },
          end: { x: annot.x + annot.width, y: midY },
          thickness: annot.strokeWidth || 1.8,
          color: pdfColor,
          opacity: annot.opacity ?? 1,
        });
      } else if (annot.type === 'rect') {
        page.drawRectangle({
          x: annot.x,
          y: toPdfY(annot.y, annot.height),
          width: annot.width,
          height: annot.height,
          borderColor: pdfColor,
          borderWidth: annot.strokeWidth || 2,
          color: annot.fillColor ? hexToPdfRgb(annot.fillColor) : undefined,
          opacity: annot.fillColor ? annot.opacity ?? 0.25 : undefined,
          borderOpacity: 1,
        });
      } else if (annot.type === 'ellipse') {
        page.drawEllipse({
          x: annot.x + annot.width / 2,
          y: toPdfY(annot.y + annot.height / 2, 0),
          xScale: Math.max(1, annot.width / 2),
          yScale: Math.max(1, annot.height / 2),
          borderColor: pdfColor,
          borderWidth: annot.strokeWidth || 2,
          color: annot.fillColor ? hexToPdfRgb(annot.fillColor) : undefined,
          opacity: annot.fillColor ? annot.opacity ?? 0.25 : undefined,
          borderOpacity: 1,
        });
      } else if (annot.type === 'line' || annot.type === 'arrow') {
        const x1 = annot.x;
        const y1 = toPdfY(annot.y, 0);
        const x2 = annot.x2 ?? annot.x + annot.width;
        const y2 = toPdfY(annot.y2 ?? annot.y + annot.height, 0);
        page.drawLine({
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 },
          thickness: annot.strokeWidth || 2,
          color: pdfColor,
        });
        if (annot.type === 'arrow') {
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const headLen = Math.max(8, (annot.strokeWidth || 2) * 4.5);
          const a1 = angle - Math.PI / 6;
          const a2 = angle + Math.PI / 6;
          page.drawLine({
            start: { x: x2, y: y2 },
            end: { x: x2 - headLen * Math.cos(a1), y: y2 - headLen * Math.sin(a1) },
            thickness: annot.strokeWidth || 2,
            color: pdfColor,
          });
          page.drawLine({
            start: { x: x2, y: y2 },
            end: { x: x2 - headLen * Math.cos(a2), y: y2 - headLen * Math.sin(a2) },
            thickness: annot.strokeWidth || 2,
            color: pdfColor,
          });
        }
      } else if (annot.type === 'freehand' && annot.points && annot.points.length > 1) {
        for (let pi = 1; pi < annot.points.length; pi++) {
          const prev = annot.points[pi - 1];
          const curr = annot.points[pi];
          page.drawLine({
            start: { x: prev.x, y: toPdfY(prev.y, 0) },
            end: { x: curr.x, y: toPdfY(curr.y, 0) },
            thickness: annot.strokeWidth || 2,
            color: pdfColor,
            opacity: annot.opacity ?? 1,
          });
        }
      } else if (annot.type === 'sticky-note' || annot.type === 'comment') {
        const noteW = Math.max(120, annot.width || 150);
        const noteH = Math.max(54, annot.height || 64);
        const noteY = toPdfY(annot.y, noteH);
        page.drawRectangle({
          x: annot.x,
          y: noteY,
          width: noteW,
          height: noteH,
          color: hexToPdfRgb(annot.type === 'sticky-note' ? '#fef08a' : '#e0f2fe'),
          borderColor: hexToPdfRgb(annot.type === 'sticky-note' ? '#ca8a04' : '#0284c7'),
          borderWidth: 1,
          opacity: 0.94,
        });
        const font = await fonts.getFont('helvetica', 'normal', 'normal');
        const boldFont = await fonts.getFont('helvetica', 'bold', 'normal');
        const headerLabel = annot.type === 'sticky-note' ? 'Sticky Note' : `Comment (${annot.author || 'Reviewer'})`;
        page.drawText(sanitizeWinAnsiText(headerLabel), {
          x: annot.x + 6,
          y: noteY + noteH - 13,
          size: 8,
          font: boldFont,
          color: rgb(0.15, 0.15, 0.15),
        });
        const lines = wrapTextLines(annot.noteText || '', font, 8.5, noteW - 12).slice(0, 4);
        lines.forEach((ln, idx) => {
          page.drawText(ln, {
            x: annot.x + 6,
            y: noteY + noteH - 25 - idx * 10.5,
            size: 8.5,
            font,
            color: rgb(0.1, 0.1, 0.1),
          });
        });
      } else if (annot.type === 'signature' && annot.signatureDataUrl) {
        try {
          const sigBytes = await dataUrlToBytes(annot.signatureDataUrl);
          const embeddedSig = await pdfDoc.embedPng(sigBytes);
          page.drawImage(embeddedSig, {
            x: annot.x,
            y: toPdfY(annot.y, annot.height),
            width: annot.width,
            height: annot.height,
          });
        } catch {
          warnings.push(`Could not embed visual signature on page ${pIdx + 1}.`);
        }
      } else if (annot.type === 'hyperlink' && annot.url) {
        const font = await fonts.getFont('helvetica', 'normal', 'normal');
        const label = sanitizeWinAnsiText(annot.linkLabel || annot.url);
        const yBottom = toPdfY(annot.y, annot.height);
        page.drawText(label, {
          x: annot.x + 2,
          y: yBottom + 4,
          size: 10.5,
          font,
          color: rgb(0.08, 0.35, 0.8),
        });
        const w = Math.max(annot.width, font.widthOfTextAtSize(label, 10.5) + 4);
        page.drawLine({
          start: { x: annot.x + 2, y: yBottom + 2.5 },
          end: { x: annot.x + w - 2, y: yBottom + 2.5 },
          thickness: 0.75,
          color: rgb(0.08, 0.35, 0.8),
        });
        addHyperlinkAnnotation(
          pdfDoc,
          page,
          [annot.x, yBottom, annot.x + w, yBottom + Math.max(16, annot.height)],
          annot.url
        );
      }
    }

    // 6. Watermark
    if (snapshot.watermark.enabled && snapshot.watermark.text.trim()) {
      const wm = snapshot.watermark;
      const wmFont = await fonts.getFont('helvetica', 'bold', 'normal');
      const safeWm = sanitizeWinAnsiText(wm.text);
      const wmColor = hexToPdfRgb(wm.color);
      const textW = wmFont.widthOfTextAtSize(safeWm, wm.fontSize);

      if (wm.position === 'tiled') {
        for (let tx = 40; tx < pageW; tx += Math.max(180, textW + 60)) {
          for (let ty = 60; ty < pageH; ty += 160) {
            page.drawText(safeWm, {
              x: tx,
              y: ty,
              size: wm.fontSize * 0.7,
              font: wmFont,
              color: wmColor,
              opacity: wm.opacity,
              rotate: degrees(wm.rotation),
            });
          }
        }
      } else {
        let wx = (pageW - textW) / 2;
        let wy = pageH / 2;
        if (wm.position === 'top-right') {
          wx = pageW - textW - 36;
          wy = pageH - 48;
        } else if (wm.position === 'bottom-right') {
          wx = pageW - textW - 36;
          wy = 36;
        }
        page.drawText(safeWm, {
          x: wx,
          y: wy,
          size: wm.fontSize,
          font: wmFont,
          color: wmColor,
          opacity: wm.opacity,
          rotate: degrees(wm.rotation),
        });
      }
    }

    // 7. Page Numbers
    if (snapshot.pageNumbers.enabled) {
      const pn = snapshot.pageNumbers;
      const pnFont = await fonts.getFont('helvetica', 'normal', 'normal');
      const num = pn.startNumber + pIdx;
      const total = pdfPages.length + pn.startNumber - 1;
      const label =
        pn.format === 'page-of'
          ? `Page ${num} of ${total}`
          : pn.format === 'slash'
            ? `${num} / ${total}`
            : `${num}`;
      const labelW = pnFont.widthOfTextAtSize(label, pn.fontSize);
      const margin = pn.margin || 24;

      let px = (pageW - labelW) / 2;
      let py = margin;
      if (pn.position === 'bottom-left') px = margin;
      if (pn.position === 'bottom-right') px = pageW - labelW - margin;
      if (pn.position === 'top-center') py = pageH - margin - pn.fontSize;
      if (pn.position === 'top-right') {
        px = pageW - labelW - margin;
        py = pageH - margin - pn.fontSize;
      }

      page.drawText(label, {
        x: px,
        y: py,
        size: pn.fontSize,
        font: pnFont,
        color: hexToPdfRgb(pn.color),
      });
    }

    // 8. Additional page rotation
    const extraRot = snapshot.pageRotations[pIdx] || 0;
    if (extraRot !== 0) {
      const currentRot = page.getRotation().angle;
      page.setRotation(degrees((currentRot + extraRot) % 360));
    }
  }

  if (substitutedFontCount > 0) {
    warnings.push(
      `${substitutedFontCount} edited text span${substitutedFontCount > 1 ? 's' : ''} used metric-matched font substitution because the original PDF subset font could not be directly re-embedded. Unedited text remains untouched.`
    );
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: false });
  const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  return {
    bytes: outBytes,
    blobUrl,
    fileName: outputFileName.endsWith('.pdf') ? outputFileName : `${outputFileName}.pdf`,
    sizeBytes: outBytes.byteLength,
    originalSizeBytes: originalBytes.byteLength,
    pageCount: pdfPages.length,
    warnings,
  };
}
