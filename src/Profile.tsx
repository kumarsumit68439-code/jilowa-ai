import { useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { auth } from './firebase';

export default function Profile({ user, chats, model }: { user: User; chats: number; model: string }) {
  const [error, setError] = useState('');
  const name = user.displayName || user.email?.split('@')[0] || 'User';
  const joined = user.metadata.creationTime ? new Date(user.metadata.creationTime).toLocaleDateString() : '-';
  const rows: [string, string][] = [
    ['Email', user.email || '-'],
    ['Sign-in method', user.providerData[0]?.providerId === 'google.com' ? 'Google' : 'Email and password'],
    ['Joined', joined],
    ['Saved chats', chats >= 50 ? '50+' : String(chats)],
    ['Current model', model],
  ];
  return <>
    <div className="flex flex-col items-center gap-2">
      {user.photoURL
        ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-20 rounded-full border border-line"/>
        : <div className="size-20 rounded-full bg-accent text-canvas grid place-items-center text-3xl font-serif">{name[0].toUpperCase()}</div>}
      <p className="text-xl font-serif">{name}</p>
    </div>
    <dl className="border border-line rounded-xl divide-y divide-line">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-3"><dt className="opacity-60">{k}</dt><dd className="text-right break-all">{v}</dd></div>)}
    </dl>
    <button className="primary w-full" onClick={() => signOut(auth).catch(() => setError('Log out nahi ho paya. Dobara try karein.'))}>Sign Out</button>
    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
  </>;
}
