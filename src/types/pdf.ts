export type RouteId =
  | 'home'
  | 'edit'
  | 'merge'
  | 'split'
  | 'tools'
  | 'about'
  | 'contact'
  | 'tool-organize'
  | 'tool-compress'
  | 'tool-pdf-to-img'
  | 'tool-img-to-pdf'
  | 'tool-watermark'
  | 'tool-page-numbers'
  | 'tool-ocr'
  | 'tool-compare'
  | 'tool-pdf-to-word'
  | 'tool-word-to-pdf'
  | 'tool-pdf-to-excel'
  | 'tool-unlock';

export type FontMatchStatus = 'exact' | 'close_match' | 'fallback';

export type PdfFontCategory = 'helvetica' | 'times' | 'courier';

export type TextAlign = 'left' | 'center' | 'right';

export interface FontDetectionResult {
  rawFontName: string;
  cleanFontFamily: string;
  cssFontFamily: string;
  pdfFontCategory: PdfFontCategory;
  isEmbedded: boolean;
  isSubset: boolean;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  matchStatus: FontMatchStatus;
  matchWarning: string | null;
}

export interface DetectedTextSpan {
  id: string;
  pageIndex: number;
  originalText: string;
  text: string;
  deleted: boolean;
  modified: boolean;
  // Original coordinates in unrotated PDF screen space (top-left origin, PDF points)
  origX: number;
  origY: number;
  origWidth: number;
  origHeight: number;
  // Current editable coordinates in PDF points (top-left origin)
  x: number;
  y: number;
  width: number;
  height: number;
  origFontSize: number;
  fontSize: number;
  rawFontName: string;
  fontFamily: string;
  cssFontFamily: string;
  pdfFontCategory: PdfFontCategory;
  isEmbedded: boolean;
  isSubset: boolean;
  matchStatus: FontMatchStatus;
  matchWarning: string | null;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  underline: boolean;
  color: string;
  backgroundColor: string; // Sampled underlying canvas color for seamless replacement
  highlightColor: string | null; // Optional user background highlight
  align: TextAlign;
  letterSpacing: number;
  lineHeight: number;
  rotation: number; // Degrees
  hasNeighborRight: boolean;
  availableRightWidth: number; // Max width before colliding with right neighbor or margin
}

export interface AddedTextElement {
  id: string;
  pageIndex: number;
  kind: 'text' | 'heading' | 'paragraph' | 'textbox';
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  cssFontFamily: string;
  pdfFontCategory: PdfFontCategory;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  underline: boolean;
  color: string;
  backgroundColor: string | null;
  borderColor: string | null;
  align: TextAlign;
  letterSpacing: number;
  lineHeight: number;
  rotation: number;
}

export interface ImageCrop {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface ImageElement {
  id: string;
  pageIndex: number;
  dataUrl: string;
  mimeType: string;
  fileName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  naturalWidth: number;
  naturalHeight: number;
  crop: ImageCrop;
  opacity: number;
}

export interface DetectedImageRegion {
  id: string;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  deleted?: boolean;
  coverColor?: string;
}

export type AnnotationType =
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'freehand'
  | 'comment'
  | 'sticky-note'
  | 'signature'
  | 'hyperlink';

export interface AnnotationElement {
  id: string;
  pageIndex: number;
  type: AnnotationType;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fillColor?: string | null;
  opacity: number;
  strokeWidth: number;
  // For line/arrow
  x2?: number;
  y2?: number;
  // For freehand
  points?: Array<{ x: number; y: number }>;
  // For comments & sticky notes
  noteText?: string;
  author?: string;
  createdAt?: string;
  // For visual signatures
  signatureDataUrl?: string;
  signatureKind?: 'visual-drawn' | 'visual-typed' | 'visual-uploaded';
  // For hyperlinks
  url?: string;
  linkLabel?: string;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number;
  fontSize: number;
  rotation: number;
  position: 'center' | 'tiled' | 'top-right' | 'bottom-right';
}

export interface PageNumberConfig {
  enabled: boolean;
  format: 'number' | 'page-of' | 'slash';
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-center';
  startNumber: number;
  fontSize: number;
  color: string;
  margin: number;
}

export interface PageAnalysis {
  pageIndex: number;
  width: number; // PDF points
  height: number; // PDF points
  baseRotation: number;
  textSpans: DetectedTextSpan[];
  detectedImages: DetectedImageRegion[];
  isLikelyScanned: boolean;
  uniqueFonts: FontDetectionResult[];
  hasComplexLayoutWarning: boolean;
}

export interface EditorSnapshot {
  textSpansByPage: Record<number, DetectedTextSpan[]>;
  detectedImagesByPage: Record<number, DetectedImageRegion[]>;
  addedTexts: AddedTextElement[];
  images: ImageElement[];
  annotations: AnnotationElement[];
  pageRotations: Record<number, number>; // Additional rotation in degrees (0, 90, 180, 270)
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
}

export type PdfErrorCode =
  | 'INVALID_PDF'
  | 'PASSWORD_REQUIRED'
  | 'INCORRECT_PASSWORD'
  | 'FILE_TOO_LARGE'
  | 'CORRUPTED'
  | 'UNSUPPORTED_FORMAT'
  | 'PROCESSING_ERROR'
  | 'OCR_ERROR';

export interface PdfErrorInfo {
  code: PdfErrorCode;
  title: string;
  message: string;
  suggestion: string;
}

export interface ExportResult {
  bytes: Uint8Array;
  blobUrl: string;
  fileName: string;
  sizeBytes: number;
  originalSizeBytes: number;
  pageCount: number;
  warnings: string[];
}
