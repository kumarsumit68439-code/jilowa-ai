import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Logo, Sheet, Markdown, ModelSwitcher, MODELS } from './ui';
import Profile from './Profile';
import Connectors, { NAMES } from './Connectors';

type Step = { id: string; label: string; status: string; ms: number };
type Msg = { role: 'user' | 'assistant'; content: string; model?: string; ms?: number; usage?: string; trace?: Step[] };
type Store = Record<string, { title: string; messages: Msg[]; at: number }>;
const PAGES = { connectors: 'Connectors & Integrations', artifacts: 'Artifacts Library', how: 'How It Works', settings: 'Settings & Preferences', privacy: 'Privacy & Terms', profile: 'Profile & Account' };
type Page = keyof typeof PAGES | null;
const CHIPS = [['3D Game Banao', 'Make a playable 3D game in one HTML file using Three.js.'], ['Website Banao', 'Make a responsive website in one HTML file about '], ['Web Search', 'Search the web for '], ['Scan Website', 'Scan this website: '], ['Run Python CLI', 'Run this Python code: ']];

export default function Chat({ user }: { user: User }) {
  const cacheKey = `jilowa_chats_${user.uid}`;
  const [store, setStore] = useState<Store>(() => { try { return JSON.parse(localStorage.getItem(cacheKey) || '{}'); } catch { return {}; } });
  const [chatId, setChatId] = useState<string>(() => crypto.randomUUID());
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [model, setModel] = useState(() => MODELS.find(m => m.id === localStorage.getItem('jilowa_model'))?.id ?? MODELS[0].id);
  const [side, setSide] = useState(() => innerWidth >= 768), [menu, setMenu] = useState(false);
  const [page, setPage] = useState<Page>(null), [preview, setPreview] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]), [tools, setTools] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  const msgs = store[chatId]?.messages ?? [];

  const api = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` } });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Request failed (${r.status})`);
    return r;
  };
  const report = (e: Error) => setError(e.message);
  const reload = () => api('/api/connectors').then(r => r.json()).then((c: string[]) => { setConnected(c); setTools(t => t.filter(x => c.includes(x))); }).catch(report);
  useEffect(() => {
    reload();
    api('/api/chat').then(r => r.json()).then((list: { chatId: string; title: string }[]) => setStore(s => {
      const next = { ...s };
      list.forEach((c, i) => next[c.chatId] ??= { title: c.title, messages: [], at: -i });
      return next;
    })).catch(report);
  }, []);
  useEffect(() => { try { localStorage.setItem(cacheKey, JSON.stringify(store)); } catch { /* storage full */ } }, [store]);
  useEffect(() => { localStorage.setItem('jilowa_model', model); }, [model]);
  useEffect(() => { scroll.current?.scrollTo({ top: scroll.current.scrollHeight }); }, [msgs]);

  const go = (id: string) => { setChatId(id); setError(''); if (innerWidth < 768) setSide(false); };
  const open = async (id: string) => {
    if (busy) return;
    go(id);
    try {
      const messages: Msg[] = await (await api('/api/chat?id=' + encodeURIComponent(id))).json();
      if (messages.length) setStore(s => ({ ...s, [id]: { ...s[id], messages } }));
    } catch (e) { report(e as Error); }
  };
  const remove = async (id: string) => {
    if (busy || !confirm('Delete this chat?')) return;
    try {
      await api('/api/chat?sessionId=' + encodeURIComponent(id), { method: 'DELETE' });
      setStore(s => { const { [id]: _, ...rest } = s; return rest; });
      if (id === chatId) setChatId(crypto.randomUUID());
    } catch (e) { report(e as Error); }
  };
  const send = async () => {
    const prompt = input.trim(), id = chatId;
    if (!prompt || busy) return;
    setBusy(true); setError(''); setInput('');
    const reply: Msg = { role: 'assistant', content: '', trace: [] };
    const base: Msg[] = [...msgs, { role: 'user', content: prompt }];
    const put = () => setStore(s => ({ ...s, [id]: { title: s[id]?.title ?? prompt.slice(0, 60), at: Date.now(), messages: [...base, { ...reply, trace: [...reply.trace!] }] } }));
    put();
    try {
      const r = await api('/api/chat', { method: 'POST', body: JSON.stringify({ chatId: id, prompt, model, tools }) });
      const reader = r.body!.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop()!;
        for (const line of lines) {
          const ev = JSON.parse(line);
          if (ev.error) throw new Error(ev.error);
          if (ev.step) reply.trace = [...reply.trace!.filter(x => x.id !== ev.step.id), ev.step];
          if (ev.delta) reply.content += ev.delta;
          if (ev.meta) Object.assign(reply, ev.meta);
          put();
        }
      }
    } catch (e) { report(e as Error); setInput(prompt); }
    setBusy(false);
  };
  const artifacts = Object.values(store).flatMap(c => c.messages.flatMap(m => [...m.content.matchAll(/```html\n([\s\S]*?)```/g)].map(x => ({ title: c.title, code: x[1] }))));
  const show = (p: Page) => { setPage(p); setMenu(false); };

  return <div className="h-full flex">
    {side && <aside className="fixed md:static inset-y-0 left-0 z-20 w-64 bg-raised border-r border-line flex flex-col p-3 gap-2">
      <div className="flex items-center gap-2"><Logo className="size-7"/><span className="font-serif text-lg flex-1">Jilowa AI</span><button className="btn md:hidden" aria-label="Hide sidebar" onClick={() => setSide(false)}>☰</button></div>
      <button className="primary" disabled={busy} onClick={() => go(crypto.randomUUID())}>+ New Chat</button>
      <nav id="sidebarScrollList" className="flex-1 min-h-0">{Object.entries(store).sort((a, b) => b[1].at - a[1].at).map(([id, c]) => <div key={id} className={`flex rounded-lg ${id === chatId ? 'bg-line' : ''}`}><button className="flex-1 min-w-0 truncate text-left p-2" onClick={() => open(id)}>{c.title}</button><button className="px-2" aria-label="Delete chat" onClick={() => remove(id)}>🗑</button></div>)}</nav>
      <button className="btn" onClick={() => show('connectors')}>Connectors</button>
      <button className="btn" onClick={() => show('artifacts')}>Artifacts</button>
      <button className="truncate text-sm text-left" onClick={() => show('profile')}>{user.displayName || user.email}</button>
    </aside>}
    <main className="flex-1 min-w-0 flex flex-col">
      <header className="flex justify-between p-3 border-b border-line relative">
        <button className="btn" aria-label="Toggle sidebar" onClick={() => setSide(!side)}>☰</button>
        <ModelSwitcher value={model} onChange={setModel}/>
        <button className="btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>⋮</button>
        {menu && <div className="absolute right-3 top-14 z-10 bg-raised border border-line rounded-lg p-1">{Object.entries(PAGES).map(([p, label]) => <button key={p} className="block w-full text-left px-3 py-2 hover:bg-line rounded" onClick={() => show(p as Page)}>{label}</button>)}</div>}
      </header>
      <div id="chatScrollArea" ref={scroll} className="flex-1 min-h-0 p-4"><div className="max-w-3xl mx-auto space-y-4">
        {!msgs.length && <div className="pt-16 space-y-5"><h1 className="font-serif text-3xl">What shall we build today?</h1><div className="flex flex-wrap gap-2">{CHIPS.map(([l, p]) => <button key={l} className="btn" onClick={() => setInput(p)}>{l}</button>)}</div></div>}
        {msgs.map((m, i) => m.role === 'user' ? <p key={i} className="ml-auto w-fit max-w-[85%] bg-raised rounded-2xl px-4 py-2 whitespace-pre-wrap break-words">{m.content}</p> : <div key={i}>
          {!!m.trace?.length && <details className="border border-line rounded-lg p-2 text-sm"><summary>{m.trace[m.trace.length - 1].label}</summary>{m.trace.map(s => <p key={s.id} className="flex gap-2 items-center mt-1"><span className={`size-2 rounded-full ${s.status === 'error' ? 'bg-red-400' : 'bg-accent'} ${s.status === 'running' && busy ? 'animate-pulse' : ''}`}/>{s.label}{s.status !== 'running' && ` (${s.status}, ${s.ms} ms)`}</p>)}</details>}
          <Markdown text={m.content} onPreview={setPreview}/>{m.usage && <p className="text-xs opacity-60">{m.model} | {m.ms} ms | {m.usage}</p>}</div>)}
      </div></div>
      <div className="p-3 max-w-3xl w-full mx-auto">{error && <p role="alert" className="text-red-400 text-sm mb-2">{error}</p>}
        <div className="flex gap-2 mb-2 flex-wrap"><ModelSwitcher up value={model} onChange={setModel}/>{connected.map(c => <button key={c} className={`btn text-sm ${tools.includes(c) ? 'border-accent text-accent' : ''}`} aria-pressed={tools.includes(c)} onClick={() => setTools(t => t.includes(c) ? t.filter(x => x !== c) : [...t, c])}>{NAMES[c]}</button>)}</div>
        <div className="flex gap-2"><textarea className="flex-1 min-w-0 resize-none" rows={2} aria-label="Message" maxLength={8000} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}/><button className="primary" disabled={busy} onClick={send}>Send</button></div></div>
    </main>
    {page && <Sheet title={PAGES[page]} onClose={() => setPage(null)}>
      {page === 'connectors' && <Connectors user={user} api={api} connected={connected} reload={reload}/>}
      {page === 'artifacts' && (artifacts.length ? artifacts.map((a, i) => <button key={i} className="btn block w-full text-left" onClick={() => setPreview(a.code)}>{a.title}</button>) : <p>HTML made in your chats appears here.</p>)}
      {page === 'how' && <><ol className="list-decimal pl-5 space-y-2"><li>Sign in. Your engine key is created automatically.</li><li>Connect services in Connectors, then switch them on below the chat.</li><li>Pick a model and send your prompt.</li></ol><a className="primary inline-block" href="https://jilowa-ai-console.web.app" target="_blank" rel="noopener noreferrer">Developer Console</a></>}
      {page === 'settings' && <><p>Default model</p><ModelSwitcher value={model} onChange={setModel}/><button className="btn block" onClick={() => { setStore({}); setPage(null); }}>Clear chats cached on this device</button></>}
      {page === 'privacy' && <p>Chats are saved in this browser and in our database. Connector credentials are encrypted on the server. Data from a switched-on connector is sent to the Jilowa engine, and can appear in saved replies. AI answers can be wrong.</p>}
      {page === 'profile' && <Profile user={user} chats={Object.keys(store).length} model={model}/>}
    </Sheet>}
    {preview !== null && <Sheet title="Live Preview" onClose={() => setPreview(null)}><iframe title="Preview" src="/preview.html" sandbox="allow-scripts" className="w-full h-full bg-white" onLoad={e => e.currentTarget.contentWindow?.postMessage(preview, '*')}/></Sheet>}
  </div>;
}
