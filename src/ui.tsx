import { useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehype from 'rehype-highlight';

export const Logo = ({ className = '' }) => <svg viewBox="0 0 40 40" className={className} aria-hidden><path d="M20 2 36 11v18L20 38 4 29V11z" fill="none" stroke="#d97757" strokeWidth="2.5"/><path d="M24 11v13a6 6 0 0 1-11 3" fill="none" stroke="#f4f3ef" strokeWidth="3"/></svg>;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-30 bg-black/60 flex justify-end" role="dialog" aria-modal aria-label={title}>
    <div className="rise bg-raised border-l border-line w-full max-w-xl h-full flex flex-col">
      <header className="flex justify-between items-center p-4 border-b border-line"><h2 className="font-serif text-xl">{title}</h2>
        <button aria-label="Close" className="btn" onClick={onClose}><svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 4h6v16h-6M15 12H3m5-5-5 5 5 5"/></svg></button></header>
      <div id="modalScrollBody" className="flex-1 min-h-0 p-4 space-y-3">{children}</div>
    </div></div>;
}

function Code({ children, onPreview }: { children?: ReactNode; onPreview: (c: string) => void }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const text = () => ref.current?.textContent ?? '';
  return <div className="border border-line rounded-lg">
    <div className="flex justify-end gap-2 p-1 text-xs">
      <button className="btn" onClick={() => { navigator.clipboard.writeText(text()).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy'}</button>
      <button className="btn" onClick={() => /<(!doctype|html|canvas|body|div|script)/i.test(text()) ? onPreview(text()) : alert('Preview works with HTML code only.')}>Live Preview</button>
    </div><pre ref={ref}>{children}</pre></div>;
}

// react-markdown ignores raw HTML, so model output cannot inject markup
export const Markdown = ({ text, onPreview }: { text: string; onPreview: (c: string) => void }) =>
  <div className="md break-words"><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehype]}
    components={{ pre: p => <Code onPreview={onPreview}>{p.children}</Code>, img: () => null }}>{text}</ReactMarkdown></div>;

export const MODELS = [
  { id: 'ultragods-0.1s', name: 'ultragods-0.1s', badge: 'FLAGSHIP · 7B', desc: 'Deep reasoning, 3D WebGL games, full-stack code & multi-language Q&A.' },
  { id: 'Sonnet-0.1', name: 'Sonnet-0.1', badge: 'SONNET · 9B', desc: 'Structured essays, deep analysis & Claude-style creative intelligence.' },
  { id: 'hyper-1s', name: 'hyper-1s', badge: 'CODE & FAST · 7B', desc: 'High-speed code architect, debugging & rapid technical answers.' },
  { id: 'god-20b', name: 'god-20b', badge: 'OWN TRAINED', desc: '100% Sumit Jilowa custom fine-tuned neural brain.' }
];

export function ModelSwitcher({ value, onChange, up = false }: { value: string; onChange: (m: string) => void; up?: boolean }) {
  const [open, setOpen] = useState(false);
  return <div className="relative" onKeyDown={e => e.key === 'Escape' && setOpen(false)}>
    <button type="button" className="btn text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{value} ▾</button>
    {open && <>
      <div className="fixed inset-0 z-10" onClick={() => setOpen(false)}/>
      <div className={`absolute z-20 w-72 max-w-[85vw] bg-raised border border-line rounded-xl p-1 ${up ? 'bottom-full mb-2 left-0' : 'top-full mt-2 left-1/2 -translate-x-1/2'}`}>
        {MODELS.map(m => <button type="button" key={m.id} aria-pressed={m.id === value} className={`block w-full text-left rounded-lg p-3 hover:bg-line ${m.id === value ? 'bg-line' : ''}`} onClick={() => { onChange(m.id); setOpen(false); }}>
          <span className="flex justify-between gap-2"><b>{m.id}</b>{m.id === value && <span className="text-accent">✓</span>}</span>
          <span className="text-xs text-accent">{m.badge}</span><span className="block text-sm opacity-75">{m.text}</span>
        </button>)}
      </div></>}
  </div>;
}
