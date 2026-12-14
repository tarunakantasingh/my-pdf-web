import React, { useEffect, useRef, useState } from 'react';
import { X, PenTool, Type, Upload, Eraser, ShieldAlert } from 'lucide-react';

interface SignatureModalProps {
  onConfirm: (dataUrl: string, kind: 'visual-drawn' | 'visual-typed' | 'visual-uploaded') => void;
  onClose: () => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({ onConfirm, onClose }) => {
  const [mode, setMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState('#0f172a');
  const [typedName, setTypedName] = useState('');
  const [typedStyle, setTypedStyle] = useState<'italic-serif' | 'cursive' | 'clean'>('italic-serif');
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (mode !== 'draw' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = inkColor;
    }
  }, [mode, inkColor]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pos = getPointerPos(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInsert = () => {
    if (mode === 'draw') {
      if (!canvasRef.current || !hasDrawn) return;
      onConfirm(canvasRef.current.toDataURL('image/png'), 'visual-drawn');
      return;
    }

    if (mode === 'type') {
      if (!typedName.trim()) return;
      const c = document.createElement('canvas');
      c.width = 520;
      c.height = 160;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = inkColor;
      const fontSpec =
        typedStyle === 'cursive'
          ? 'italic 54px "Brush Script MT", "Segoe Script", Georgia, serif'
          : typedStyle === 'italic-serif'
            ? 'italic 46px Georgia, "Times New Roman", serif'
            : '600 38px "Plus Jakarta Sans", Helvetica, sans-serif';
      ctx.font = fontSpec;
      ctx.textBaseline = 'middle';
      ctx.fillText(typedName.trim(), 20, 82);
      onConfirm(c.toDataURL('image/png'), 'visual-typed');
      return;
    }

    if (mode === 'upload' && uploadedUrl) {
      onConfirm(uploadedUrl, 'visual-uploaded');
    }
  };

  const canConfirm =
    (mode === 'draw' && hasDrawn) ||
    (mode === 'type' && typedName.trim().length > 0) ||
    (mode === 'upload' && Boolean(uploadedUrl));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Create visual signature"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Add Visual Signature
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Draw, type, or upload a signature image to place on the document
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close signature dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Mandatory Distinction Notice */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Visual Signature vs. Cryptographic Digital Signature</p>
              <p>
                This tool embeds a <strong>visual signature graphic</strong> into the PDF page. It does not apply a PKI/X.509 cryptographic digital certificate (PAdES). For regulated contracts requiring tamper-evident cryptographic validation, use a certified PKI signing service.
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('draw')}
              className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-colors ${
                mode === 'draw'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Draw
            </button>
            <button
              type="button"
              onClick={() => setMode('type')}
              className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-colors ${
                mode === 'type'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Type
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-colors ${
                mode === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Image
            </button>
          </div>

          {/* Color selector for Draw / Type */}
          {mode !== 'upload' && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Ink Color
              </span>
              <div className="flex items-center gap-2">
                {[
                  { label: 'Ink Black', hex: '#0f172a' },
                  { label: 'Navy Blue', hex: '#1d4ed8' },
                  { label: 'Crimson', hex: '#b91c1c' },
                ].map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setInkColor(c.hex)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      inkColor === c.hex
                        ? 'border-red-500 scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                    aria-label={c.label}
                  />
                ))}
              </div>
            </div>
          )}

          {mode === 'draw' && (
            <div className="space-y-2">
              <div className="relative rounded-xl border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={180}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-44 touch-none cursor-crosshair block"
                />
                {!hasDrawn && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                    Sign here with mouse, trackpad, or touch
                  </span>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Clear Pad
                </button>
              </div>
            </div>
          )}

          {mode === 'type' && (
            <div className="space-y-3">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type your full name"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'italic-serif', label: 'Editorial Italic' },
                    { id: 'cursive', label: 'Script' },
                    { id: 'clean', label: 'Modern Sans' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setTypedStyle(st.id)}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      typedStyle === st.id
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="h-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center px-4 overflow-hidden">
                <span
                  style={{
                    color: inkColor,
                    fontFamily:
                      typedStyle === 'cursive'
                        ? '"Brush Script MT", "Segoe Script", Georgia, serif'
                        : typedStyle === 'italic-serif'
                          ? 'Georgia, "Times New Roman", serif'
                          : '"Plus Jakarta Sans", Helvetica, sans-serif',
                    fontStyle: typedStyle === 'clean' ? 'normal' : 'italic',
                    fontWeight: typedStyle === 'clean' ? 600 : 400,
                    fontSize: typedStyle === 'clean' ? '26px' : '34px',
                  }}
                >
                  {typedName.trim() || 'Signature Preview'}
                </span>
              </div>
            </div>
          )}

          {mode === 'upload' && (
            <div className="space-y-3">
              <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-6 text-center cursor-pointer hover:border-red-400 transition-colors">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadChange}
                  className="hidden"
                />
                {uploadedUrl ? (
                  <img
                    src={uploadedUrl}
                    alt="Uploaded signature preview"
                    className="max-h-28 mx-auto object-contain"
                  />
                ) : (
                  <div className="space-y-1">
                    <Upload className="w-6 h-6 mx-auto text-slate-400" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Click to upload PNG, JPG, or WebP signature image
                    </p>
                    <p className="text-xs text-slate-500">
                      Transparent PNG recommended for cleanest document placement
                    </p>
                  </div>
                )}
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleInsert}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white transition-colors"
            >
              Place Visual Signature
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
