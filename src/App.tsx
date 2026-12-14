import { useEffect, useState } from 'react';
import { Navbar } from './components/layout/Navbar';
import { HomePage } from './components/pages/HomePage';
import { AllToolsPage } from './components/pages/AllToolsPage';
import { AboutPage, ContactPage } from './components/pages/AboutContactPages';
import { PdfEditorWorkspace } from './components/editor/PdfEditorWorkspace';
import { MergePdfTool } from './components/tools/MergePdfTool';
import { SplitPdfTool } from './components/tools/SplitPdfTool';
import { OrganizeRotatePdfTool } from './components/tools/OrganizeRotatePdfTool';
import { CompressPdfTool } from './components/tools/CompressPdfTool';
import { ImagesToPdfTool, PdfToImagesTool } from './components/tools/ImagePdfConverterTools';
import { PageNumbersPdfTool, WatermarkPdfTool } from './components/tools/WatermarkAndNumberTools';
import {
  PdfToExcelTool,
  PdfToWordTool,
  UnlockPdfTool,
  WordToPdfTool,
} from './components/tools/DocumentConversionTools';
import { ComparePdfsTool, OcrPdfTool } from './components/tools/OcrAndCompareTools';
import { createSampleFinancialPdf } from './lib/samplePdf';
import { validateAndReadPdfFile } from './lib/pdfWorker';
import type { RouteId } from './types/pdf';

export default function App() {
  const [route, setRoute] = useState<RouteId>('home');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('foliocraft-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [pendingEditorFile, setPendingEditorFile] = useState<{
    bytes: Uint8Array;
    fileName: string;
  } | null>(null);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('foliocraft-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  const navigate = (next: RouteId) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleQuickUploadPdf = async (file: File) => {
    setGlobalNotice(null);
    try {
      const bytes = await validateAndReadPdfFile(file);
      setPendingEditorFile({ bytes, fileName: file.name });
      navigate('edit');
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: string }).message)
          : 'Please upload a valid PDF document.';
      setGlobalNotice(msg);
      setTimeout(() => setGlobalNotice(null), 5000);
    }
  };

  const handleTrySampleInEditor = async () => {
    const sample = await createSampleFinancialPdf();
    setPendingEditorFile(sample);
    navigate('edit');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar
        currentRoute={route}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onNavigate={navigate}
        onQuickUploadPdf={handleQuickUploadPdf}
      />

      {globalNotice && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 px-4 py-2.5 text-center text-xs font-medium text-red-800 dark:text-red-200"
        >
          {globalNotice}
        </div>
      )}

      <div className="flex-1 flex flex-col">
        {route === 'home' && (
          <HomePage
            onNavigate={navigate}
            onQuickUploadPdf={handleQuickUploadPdf}
            onTrySampleInEditor={handleTrySampleInEditor}
          />
        )}
        {route === 'edit' && (
          <PdfEditorWorkspace
            initialFile={pendingEditorFile}
            onClearInitialFile={() => setPendingEditorFile(null)}
            onNavigate={navigate}
          />
        )}
        {route === 'merge' && <MergePdfTool />}
        {route === 'split' && <SplitPdfTool />}
        {route === 'tools' && <AllToolsPage onNavigate={navigate} />}
        {route === 'about' && <AboutPage onNavigate={navigate} />}
        {route === 'contact' && <ContactPage />}
        {route === 'tool-organize' && <OrganizeRotatePdfTool />}
        {route === 'tool-compress' && <CompressPdfTool />}
        {route === 'tool-pdf-to-img' && <PdfToImagesTool />}
        {route === 'tool-img-to-pdf' && <ImagesToPdfTool />}
        {route === 'tool-watermark' && <WatermarkPdfTool />}
        {route === 'tool-page-numbers' && <PageNumbersPdfTool />}
        {route === 'tool-ocr' && <OcrPdfTool />}
        {route === 'tool-compare' && <ComparePdfsTool />}
        {route === 'tool-pdf-to-word' && <PdfToWordTool />}
        {route === 'tool-word-to-pdf' && <WordToPdfTool />}
        {route === 'tool-pdf-to-excel' && <PdfToExcelTool />}
        {route === 'tool-unlock' && <UnlockPdfTool />}
      </div>

      {route !== 'edit' && (
        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-slate-900 dark:text-slate-100">
                FolioCraft
              </span>
              <span>·</span>
              <span>© {new Date().getFullYear()} FolioCraft PDF Suite · Browser-local privacy</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button type="button" onClick={() => navigate('edit')} className="hover:text-slate-900 dark:hover:text-white">
                Edit PDF
              </button>
              <button type="button" onClick={() => navigate('merge')} className="hover:text-slate-900 dark:hover:text-white">
                Merge PDF
              </button>
              <button type="button" onClick={() => navigate('split')} className="hover:text-slate-900 dark:hover:text-white">
                Split PDF
              </button>
              <button type="button" onClick={() => navigate('tool-organize')} className="hover:text-slate-900 dark:hover:text-white">
                Organize PDF
              </button>
              <button type="button" onClick={() => navigate('tools')} className="hover:text-slate-900 dark:hover:text-white">
                All Tools
              </button>
              <button type="button" onClick={() => navigate('about')} className="hover:text-slate-900 dark:hover:text-white">
                About
              </button>
              <button type="button" onClick={() => navigate('contact')} className="hover:text-slate-900 dark:hover:text-white">
                Contact
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
