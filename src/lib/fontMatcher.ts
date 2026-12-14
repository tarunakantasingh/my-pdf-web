import type { FontDetectionResult, PdfFontCategory } from '../types/pdf';

export interface EditorFontOption {
  label: string;
  family: string;
  cssFontFamily: string;
  pdfFontCategory: PdfFontCategory;
  note?: string;
}

export const EDITOR_FONT_OPTIONS: EditorFontOption[] = [
  {
    label: 'Helvetica / Arial',
    family: 'Helvetica',
    cssFontFamily: 'Helvetica, Arial, "Liberation Sans", sans-serif',
    pdfFontCategory: 'helvetica',
  },
  {
    label: 'Arial (Helvetica Metrics)',
    family: 'Arial',
    cssFontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif',
    pdfFontCategory: 'helvetica',
  },
  {
    label: 'Times New Roman',
    family: 'Times New Roman',
    cssFontFamily: '"Times New Roman", Times, Georgia, serif',
    pdfFontCategory: 'times',
  },
  {
    label: 'Courier New (Monospace)',
    family: 'Courier New',
    cssFontFamily: '"Courier New", Courier, monospace',
    pdfFontCategory: 'courier',
  },
  {
    label: 'Calibri (Sans Fallback)',
    family: 'Calibri',
    cssFontFamily: 'Calibri, "DM Sans", Helvetica, Arial, sans-serif',
    pdfFontCategory: 'helvetica',
    note: 'Mapped to metric-aligned Helvetica in exported PDF',
  },
  {
    label: 'Georgia (Serif Fallback)',
    family: 'Georgia',
    cssFontFamily: 'Georgia, "Times New Roman", serif',
    pdfFontCategory: 'times',
    note: 'Mapped to Times Roman in exported PDF',
  },
  {
    label: 'Verdana (Sans Fallback)',
    family: 'Verdana',
    cssFontFamily: 'Verdana, Helvetica, Arial, sans-serif',
    pdfFontCategory: 'helvetica',
    note: 'Mapped to Helvetica in exported PDF',
  },
];

/**
 * Inspects a raw PDF font name (e.g. "BCDEEE+Arial-BoldMT", "TimesNewRomanPS-ItalicMT", "g_d0_f1")
 * alongside PDF.js text style metadata to detect font family, weight, italic style, embedded/subset status,
 * and determine whether exact reproduction or metric substitution is required.
 */
export function analyzePdfFont(
  rawFontName: string,
  styleFontFamily?: string
): FontDetectionResult {
  const safeRaw = rawFontName || 'UnknownFont';

  // PDF subset fonts follow the ISO 32000 convention: 6 uppercase letters + '+' + PostScript name
  const subsetMatch = /^([A-Z]{6})\+(.+)$/.exec(safeRaw);
  const isSubset = Boolean(subsetMatch);
  const strippedName = subsetMatch ? subsetMatch[2] : safeRaw;
  const lower = strippedName.toLowerCase();
  const styleLower = (styleFontFamily || '').toLowerCase();

  // Detect weight
  const isBold =
    /bold|black|heavy|semibold|demibold|demi|extrabold|medi|700|800|900|\bbd\b|[-_]b$/i.test(
      strippedName
    );

  // Detect italic/oblique
  const isItalic =
    /italic|oblique|slanted|\bit\b|[-_]i$|[-_]o$|boldit/i.test(strippedName);

  // Check if this is an internal PDF.js synthetic name like g_d0_f1 when raw font descriptor wasn't exposed
  const isSyntheticInternal = /^g_d\d+_f\d+$/.test(safeRaw) || /^f\d+$/i.test(safeRaw);

  // Determine whether embedded: subset fonts are always embedded; non-standard non-Base14 fonts are typically embedded
  const isBase14 =
    /^(helvetica|times|courier|symbol|zapfdingbats)/i.test(strippedName);
  const isEmbedded = isSubset || (!isBase14 && !isSyntheticInternal);

  // 1. Exact Standard / Metric-Identical Matches
  if (/helvetica|arial|nimbus\s?sans|liberation\s?sans/i.test(lower)) {
    const clean = /arial/i.test(lower) ? 'Arial' : 'Helvetica';
    return {
      rawFontName: safeRaw,
      cleanFontFamily: clean,
      cssFontFamily:
        clean === 'Arial'
          ? 'Arial, Helvetica, sans-serif'
          : 'Helvetica, Arial, sans-serif',
      pdfFontCategory: 'helvetica',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: 'exact',
      matchWarning: isSubset
        ? `Subset font "${safeRaw}" detected. Matched to metric-compatible ${clean} for new characters.`
        : null,
    };
  }

  if (/times|nimbus\s?roman|liberation\s?serif/i.test(lower)) {
    const clean = /newroman|new\s?roman/i.test(lower) ? 'Times New Roman' : 'Times Roman';
    return {
      rawFontName: safeRaw,
      cleanFontFamily: clean,
      cssFontFamily: '"Times New Roman", Times, Georgia, serif',
      pdfFontCategory: 'times',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: 'exact',
      matchWarning: isSubset
        ? `Subset font "${safeRaw}" detected. Matched to metric-compatible ${clean} for edited text.`
        : null,
    };
  }

  if (/courier|nimbus\s?mono|liberation\s?mono|consolas|monaco|menlo|jetbrains|fira\s?code/i.test(lower)) {
    const isExactCourier = /courier/i.test(lower);
    return {
      rawFontName: safeRaw,
      cleanFontFamily: isExactCourier ? 'Courier New' : formatCleanFontName(strippedName),
      cssFontFamily: '"Courier New", Courier, monospace',
      pdfFontCategory: 'courier',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: isExactCourier ? 'exact' : 'close_match',
      matchWarning: isExactCourier
        ? null
        : `Original monospace font "${strippedName}" is not directly re-embeddable; matched closely to Courier while preserving size and style.`,
    };
  }

  // 2. Close Matches (Common Office & Web Fonts)
  if (/calibri|carlito|segoe|roboto|inter|open\s?sans|lato|montserrat|dm\s?sans|jakarta|verdana|tahoma|trebuchet|aptos|sfpro|avenir|futura|proxima|gotham|gill/i.test(lower)) {
    const clean = formatCleanFontName(strippedName);
    return {
      rawFontName: safeRaw,
      cleanFontFamily: clean,
      cssFontFamily: `"${clean}", Helvetica, Arial, sans-serif`,
      pdfFontCategory: 'helvetica',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: 'close_match',
      matchWarning: `Original font "${clean}" (${isSubset ? 'subset embedded' : 'external'}) cannot be re-subsetted directly in browser; closest sans-serif match (Helvetica) will be used on export while preserving size, weight, color, and position.`,
    };
  }

  if (/georgia|cambria|garamond|palatino|baskerville|book\s?antiqua|merriweather|playfair|lora|charter|minion|caslon|didot|serif/i.test(lower) || styleLower.includes('serif') && !styleLower.includes('sans')) {
    const clean = isSyntheticInternal ? 'Serif (Detected)' : formatCleanFontName(strippedName);
    return {
      rawFontName: safeRaw,
      cleanFontFamily: clean,
      cssFontFamily: `"${clean}", "Times New Roman", Times, serif`,
      pdfFontCategory: 'times',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: 'close_match',
      matchWarning: `Original serif font "${isSyntheticInternal ? 'Embedded PDF Font' : clean}" is substituted with closest PDF serif match (Times Roman) on edited spans. Unmodified text stays completely untouched.`,
    };
  }

  if (styleLower.includes('monospace')) {
    const clean = isSyntheticInternal ? 'Monospace (Detected)' : formatCleanFontName(strippedName);
    return {
      rawFontName: safeRaw,
      cleanFontFamily: clean,
      cssFontFamily: '"Courier New", Courier, monospace',
      pdfFontCategory: 'courier',
      isEmbedded,
      isSubset,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      matchStatus: 'close_match',
      matchWarning: `Original monospace font "${clean}" will export using Courier while preserving exact positioning and size.`,
    };
  }

  // 3. Fallback for custom/unknown/synthetic font names
  const clean = isSyntheticInternal ? 'Embedded Sans' : formatCleanFontName(strippedName);
  return {
    rawFontName: safeRaw,
    cleanFontFamily: clean,
    cssFontFamily: 'Helvetica, Arial, sans-serif',
    pdfFontCategory: 'helvetica',
    isEmbedded,
    isSubset,
    fontWeight: isBold ? 'bold' : 'normal',
    fontStyle: isItalic ? 'italic' : 'normal',
    matchStatus: 'fallback',
    matchWarning: `Exact glyph table for "${isSyntheticInternal ? safeRaw : clean}" is unavailable for newly typed text. Falling back to Helvetica with identical size, weight, color, and coordinates. Original unedited text remains untouched.`,
  };
}

function formatCleanFontName(raw: string): string {
  return raw
    .replace(/[-_](Bold|Italic|Oblique|Regular|Medium|Light|SemiBold|BoldMT|ItalicMT|MT|PSMT|PS)$/gi, '')
    .replace(/(BoldMT|ItalicMT|PSMT|MT)$/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim() || 'Helvetica';
}

export function getCssFontForCategory(category: PdfFontCategory, customFamily?: string): string {
  if (category === 'times') {
    return customFamily
      ? `"${customFamily}", "Times New Roman", Times, serif`
      : '"Times New Roman", Times, Georgia, serif';
  }
  if (category === 'courier') {
    return '"Courier New", Courier, monospace';
  }
  return customFamily
    ? `"${customFamily}", Helvetica, Arial, sans-serif`
    : 'Helvetica, Arial, sans-serif';
}

let measureCanvas: HTMLCanvasElement | null = null;

/**
 * Measures rendered width of a single line of text in PDF points (1pt = 1px at scale 1).
 */
export function measureTextWidthPts(
  text: string,
  fontSize: number,
  cssFontFamily: string,
  fontWeight: 'normal' | 'bold',
  fontStyle: 'normal' | 'italic',
  letterSpacing: number = 0
): number {
  if (!text) return 0;
  if (typeof document === 'undefined') {
    return text.length * fontSize * 0.55;
  }
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return text.length * fontSize * 0.55;

  ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${cssFontFamily}`;
  const baseWidth = ctx.measureText(text).width;
  const extraSpacing = Math.max(0, text.length - 1) * letterSpacing;
  return baseWidth + extraSpacing;
}

export interface OverflowAnalysis {
  isOverflowing: boolean;
  measuredWidth: number;
  boxWidth: number;
  canExpandSafely: boolean;
  recommendedWidth: number;
  recommendedFontSize: number;
  warningMessage: string | null;
}

/**
 * Analyzes whether edited replacement text overflows the original text box or risks
 * overlapping adjacent text/margins, and computes exact safe remedies.
 */
export function analyzeTextOverflow(params: {
  text: string;
  fontSize: number;
  cssFontFamily: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  letterSpacing: number;
  currentWidth: number;
  availableRightWidth: number;
  hasNeighborRight: boolean;
}): OverflowAnalysis {
  const lines = params.text.split('\n');
  let maxLineWidth = 0;
  for (const line of lines) {
    const w = measureTextWidthPts(
      line,
      params.fontSize,
      params.cssFontFamily,
      params.fontWeight,
      params.fontStyle,
      params.letterSpacing
    );
    if (w > maxLineWidth) maxLineWidth = w;
  }

  const paddedNeeded = maxLineWidth + 4;
  const isOverflowing = paddedNeeded > params.currentWidth + 2;

  if (!isOverflowing) {
    return {
      isOverflowing: false,
      measuredWidth: maxLineWidth,
      boxWidth: params.currentWidth,
      canExpandSafely: true,
      recommendedWidth: params.currentWidth,
      recommendedFontSize: params.fontSize,
      warningMessage: null,
    };
  }

  const canExpandSafely = paddedNeeded <= params.availableRightWidth;
  const recommendedWidth = Math.min(Math.ceil(paddedNeeded + 6), Math.floor(params.availableRightWidth));
  const targetFitWidth = Math.max(24, Math.min(params.currentWidth, params.availableRightWidth));
  const ratio = targetFitWidth / Math.max(1, paddedNeeded);
  const recommendedFontSize = Math.max(6, Math.round(params.fontSize * ratio * 2) / 2);

  let warningMessage: string;
  if (canExpandSafely) {
    warningMessage = `Replacement text (${Math.round(maxLineWidth)}pt) is wider than the original span (${Math.round(params.currentWidth)}pt). Expand the text box width to ${recommendedWidth}pt or reduce font size to ${recommendedFontSize}pt.`;
  } else if (params.hasNeighborRight) {
    warningMessage = `Text risks overlapping adjacent content on this line (max safe width: ${Math.round(params.availableRightWidth)}pt). Auto-fit to ${recommendedFontSize}pt or reposition the text box.`;
  } else {
    warningMessage = `Text extends near the page margin (max safe width: ${Math.round(params.availableRightWidth)}pt). Reduce font size to ${recommendedFontSize}pt or wrap onto a new line.`;
  }

  return {
    isOverflowing: true,
    measuredWidth: maxLineWidth,
    boxWidth: params.currentWidth,
    canExpandSafely,
    recommendedWidth,
    recommendedFontSize,
    warningMessage,
  };
}
