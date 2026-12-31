import { useState } from 'react';
import { GoogleAuthProvider, linkWithPopup, reauthenticateWithPopup, type User } from 'firebase/auth';

export const NAMES: Record<string, string> = { gmail: 'Gmail', calendar: 'Google Calendar', stripe: 'Stripe', vercel: 'Vercel', supabase: 'Supabase', mongodb: 'MongoDB Atlas', neon: 'Neon' };
const HINT: Record<string, string> = { stripe: 'rk_... or sk_test_...', vercel: 'Access token', supabase: 'https://xyz.supabase.co|KEY', mongodb: 'mongodb+srv://...', neon: 'Neon API key' };

export default function Connectors({ user, api, connected, reload }: { user: User; api: (path: string, init?: RequestInit) => Promise<Response>; connected: string[]; reload: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({}), [note, setNote] = useState<Record<string, string>>({});
  const run = async (name: string, action: string) => {
    setNote(n => ({ ...n, [name]: 'Working...' }));
    try {
      let secret = vals[name];
      if (action === 'connect' && (name === 'gmail' || name === 'calendar')) {
        const p = new GoogleAuthProvider();
        p.addScope('https://www.googleapis.com/auth/' + (name === 'gmail' ? 'gmail.readonly' : 'calendar.events.readonly'));
        const linked = user.providerData.some(x => x.providerId === 'google.com');
        const r = await (linked ? reauthenticateWithPopup : linkWithPopup)(user, p);
        secret = GoogleAuthProvider.credentialFromResult(r)?.accessToken ?? '';
      }
      await api('/api/connectors', { method: 'POST', body: JSON.stringify({ name, action, secret }) });
      setNote(n => ({ ...n, [name]: action === 'disconnect' ? 'Disconnected' : 'Connection works' }));
      setVals(v => ({ ...v, [name]: '' })); reload();
    } catch (e) { setNote(n => ({ ...n, [name]: (e as Error).message })); }
  };
  return <>{Object.entries(NAMES).map(([id, label]) => <section key={id} className="border border-line rounded-xl p-3 space-y-2">
    <h3 className="font-semibold">{label} {connected.includes(id) && <span className="text-accent text-sm">● Connected</span>}</h3>
    {HINT[id] && <input className="w-full" type="password" autoComplete="off" aria-label={label + ' credential'} placeholder={HINT[id]} value={vals[id] ?? ''} onChange={e => setVals({ ...vals, [id]: e.target.value })}/>}
    <div className="flex gap-2 flex-wrap"><button className="primary" onClick={() => run(id, 'connect')}>Connect</button>
      {connected.includes(id) && <><button className="btn" onClick={() => run(id, 'test')}>Test Connection</button><button className="btn" onClick={() => run(id, 'disconnect')}>Disconnect</button></>}</div>
    {note[id] && <p role="status" className="text-sm">{note[id]}</p>}
  </section>)}</>;
}
