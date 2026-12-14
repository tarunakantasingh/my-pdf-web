import React, { useRef, useState } from 'react';
import { Upload, FileText, AlertTriangle, Lock, Sparkles } from 'lucide-react';
import type { PdfErrorInfo } from '../../types/pdf';

interface PdfDropzoneProps {
  title: string;
  description: string;
  accept?: string;
  multiple?: boolean;
  buttonLabel?: string;
  error?: PdfErrorInfo | null;
  onFilesSelected: (files: File[]) => void;
  onLoadSample?: () => void;
  sampleLabel?: string;
  loading?: boolean;
  loadingLabel?: string;
  passwordPrompt?: {
    fileName: string;
    errorText?: string;
    onSubmit: (password: string) => void;
    onCancel: () => void;
  } | null;
}

export const PdfDropzone: React.FC<PdfDropzoneProps> = ({
  title,
  description,
  accept = '.pdf,application/pdf',
  multiple = false,
  buttonLabel = 'Select PDF File',
  error,
  onFilesSelected,
  onLoadSample,
  sampleLabel = 'Try Sample Financial Statement',
  loading = false,
  loadingLabel = 'Analyzing document locally...',
  passwordPrompt,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
    e.target.value = '';
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordPrompt || !passwordInput.trim()) return;
    passwordPrompt.onSubmit(passwordInput);
    setPasswordInput('');
  };

  return (
    <div className="w-full max-w-3xl mx-auto">
      {error && (
        <div
          role="alert"
          className="mb-5 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-900 dark:text-red-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{error.title}</p>
              <p className="text-red-800 dark:text-red-200">{error.message}</p>
              <p className="text-xs text-red-700 dark:text-red-300 pt-1">
                Suggested action: {error.suggestion}
              </p>
            </div>
          </div>
        </div>
      )}

      {passwordPrompt && (
        <form
          onSubmit={handlePasswordSubmit}
          className="mb-5 p-5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Password Required — {passwordPrompt.fileName}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Enter the authorized document password to decrypt and open locally in your browser.
                </p>
                {passwordPrompt.errorText && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1 font-medium">
                    {passwordPrompt.errorText}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter PDF password"
                  autoFocus
                  className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors whitespace-nowrap"
                >
                  Unlock Document
                </button>
                <button
                  type="button"
                  onClick={passwordPrompt.onCancel}
                  className="px-3 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed p-10 sm:p-14 text-center transition-colors ${
          isDragging
            ? 'border-red-500 bg-red-50/70 dark:bg-red-950/25'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
        />

        {loading ? (
          <div className="py-6 flex flex-col items-center gap-4">
            <div className="w-11 h-11 rounded-full border-3 border-slate-200 dark:border-slate-700 border-t-red-600 animate-spin" />
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {loadingLabel}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Processing happens privately inside your browser memory.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-100 dark:border-red-900/50 flex items-center justify-center text-red-600 dark:text-red-400">
              <Upload className="w-6 h-6" />
            </div>

            <div className="space-y-1.5 max-w-lg">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                {buttonLabel}
              </button>

              {onLoadSample && (
                <button
                  type="button"
                  onClick={onLoadSample}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-red-600 dark:text-red-400" />
                  {sampleLabel}
                </button>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
              Drag and drop files here · Max 100 MB · Original file is never modified · 100% browser-local privacy
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
