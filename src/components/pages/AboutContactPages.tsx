import React, { useState } from 'react';
import {
  ShieldCheck,
  Cpu,
  FileWarning,
  CheckCircle2,
  Mail,
  Send,
  ExternalLink,
  Globe,
  MessageCircle,
  PlayCircle,
  Code2,
  Briefcase,
  Camera,
} from 'lucide-react';
import type { RouteId } from '../../types/pdf';

const CREATOR_LINKS: Array<{
  label: string;
  value: string;
  href: string;
  external: boolean;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    label: 'Profile',
    value: 'tarunakantasingh.ai.studio',
    href: 'https://tarunakantasingh.ai.studio/',
    external: true,
    Icon: Globe,
  },
  {
    label: 'GitHub',
    value: 'github.com/tarunakantasingh',
    href: 'https://github.com/tarunakantasingh',
    external: true,
    Icon: Code2,
  },
  {
    label: 'LinkedIn',
    value: 'linkedin.com/in/tarunakantasingh',
    href: 'https://www.linkedin.com/in/tarunakantasingh/',
    external: true,
    Icon: Briefcase,
  },
  {
    label: 'Instagram',
    value: 'instagram.com/tarunakantasingh',
    href: 'https://www.instagram.com/tarunakantasingh/',
    external: true,
    Icon: Camera,
  },
  {
    label: 'YouTube',
    value: 'youtube.com/@tarunakantaSingh',
    href: 'https://www.youtube.com/@tarunakantaSingh',
    external: true,
    Icon: PlayCircle,
  },
  {
    label: 'WhatsApp Channel',
    value: 'whatsapp.com/channel/0029VaBMLlGFi8xh88JeJW22',
    href: 'https://whatsapp.com/channel/0029VaBMLlGFi8xh88JeJW22',
    external: true,
    Icon: MessageCircle,
  },
  {
    label: 'Telegram Profile',
    value: 't.me/tarunakantasingh',
    href: 'https://t.me/tarunakantasingh',
    external: true,
    Icon: Send,
  },
  {
    label: 'Telegram Channel',
    value: 't.me/tarunakanta_singh',
    href: 'https://t.me/tarunakanta_singh',
    external: true,
    Icon: Send,
  },
  {
    label: 'Mail for Business',
    value: 'tarunakantasingh@gmail.com',
    href: 'mailto:tarunakantasingh@gmail.com',
    external: false,
    Icon: Mail,
  },
  {
    label: 'Mail for Contact',
    value: 'tarunakantasingh8@gmail.com',
    href: 'mailto:tarunakantasingh8@gmail.com',
    external: false,
    Icon: Mail,
  },
];

export const AboutPage: React.FC<{ onNavigate: (route: RouteId) => void }> = ({ onNavigate }) => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <div className="space-y-3">
        <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
          About FolioCraft PDF
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          FolioCraft is a privacy-first, browser-native PDF editing and document management suite engineered to handle confidential financial, legal, and corporate documents with typographic honesty and structural fidelity.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <ShieldCheck className="w-6 h-6 text-red-600" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Zero-Upload Privacy
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Every PDF render, text edit, merge, split, conversion, and OCR pass runs locally inside your browser&apos;s memory. No document is ever transmitted to or persisted on remote servers.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <Cpu className="w-6 h-6 text-red-600" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Proven PDF Stack
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Built on Mozilla PDF.js for operator-level font &amp; color forensics, pdf-lib for non-destructive document assembly, JSZip for bulk archive exports, and Tesseract.js WebAssembly workers for local OCR.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <FileWarning className="w-6 h-6 text-red-600" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Honest PDF Engineering
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            PDFs are not Word documents. FolioCraft distinguishes embedded subset fonts from standard fonts, flags scanned pages for OCR, warns on layout overflow, and clearly separates visual signatures from cryptographic PKI certificates.
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Technical Transparency &amp; Limitations
        </h2>
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          <p>
            <strong className="text-slate-900 dark:text-slate-100">Subset &amp; Embedded Fonts:</strong> Many commercial PDFs embed only the subset of glyphs originally used in the document. When you insert new characters into a subset-font span, FolioCraft identifies the closest metric-compatible font and notifies you explicitly before export while keeping all unedited spans 100% untouched.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-slate-100">Scanned Documents:</strong> Scanned PDFs consist of flattened raster imagery rather than vector text streams. Use our local OCR tool to extract searchable text, keeping in mind that OCR reconstruction cannot guarantee exact typographic fidelity.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-slate-100">Visual vs. Digital Signatures:</strong> Placing a drawn, typed, or uploaded signature image adds a visual graphic to the page. Cryptographically verifiable X.509/PAdES digital signatures require a trusted certificate authority and hardware/server signing key.
          </p>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('edit')}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
          >
            Open the PDF Editor
          </button>
        </div>
      </div>

      {/* Creator & Connect Section */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Creator &amp; Connect
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Connect with Tarunakanta Singh across social platforms, developer channels, or direct email.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CREATOR_LINKS.map(({ label, value, href, external, Icon }) => (
            <a
              key={label}
              href={href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noopener noreferrer' : undefined}
              className="group flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 hover:border-red-300 dark:hover:border-red-800 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 group-hover:text-red-600 dark:group-hover:text-red-400 flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                    {value}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-red-600 dark:group-hover:text-red-400 shrink-0 transition-colors" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Technical Support');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
          Contact &amp; Support
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Questions about font compatibility, complex document workflows, or enterprise deployment? Send us a message below.
        </p>
      </div>

      {submitted ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-8 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Message Recorded Locally
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Thank you, {name}. Your inquiry regarding <strong>{topic}</strong> has been prepared. Because FolioCraft operates strictly locally without collecting personal data on external servers, please also email complex PDF test cases directly to{' '}
              <a href="mailto:tarunakantasingh8@gmail.com" className="text-red-600 dark:text-red-400 underline">
                tarunakantasingh8@gmail.com
              </a>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setName('');
              setEmail('');
              setMessage('');
            }}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Your Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Topic
            </label>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option>Technical Support</option>
              <option>Font Detection &amp; Layout Inquiry</option>
              <option>Security &amp; Privacy Review</option>
              <option>Feature Request</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Message
            </label>
            <textarea
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your PDF workflow question or issue..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="inline-flex items-center gap-2 text-xs text-slate-500">
              <Mail className="w-4 h-4" />
              <span>Privacy-first · Never attach confidential PDFs in contact forms</span>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Send className="w-4 h-4" />
              Submit Inquiry
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
