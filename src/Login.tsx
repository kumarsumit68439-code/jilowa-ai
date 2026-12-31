import { useState, type FormEvent } from 'react';
import { GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, ready } from './firebase';
import { Logo } from './ui';

export default function Login() {
  const [email, setEmail] = useState(''), [pw, setPw] = useState('');
  const [register, setRegister] = useState(false), [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await ready; await fn(); } catch (e) { setError((e as Error).message.replace('Firebase: ', '')); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); run(() => (register ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email, pw)); };
  return <main className="h-full grid place-items-center p-4">
    <div className="rise w-full max-w-sm max-h-full overflow-y-auto bg-raised border border-line rounded-2xl p-6 flex flex-col gap-3">
      <Logo className="size-12 self-center"/><h1 className="text-2xl font-serif text-center">Jilowa AI</h1>
      <button className="btn flex justify-center gap-2 items-center" onClick={() => run(() => signInWithPopup(auth, new GoogleAuthProvider()))}>
        <svg viewBox="0 0 48 48" className="size-5" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.9c-.6 3-2.3 5.500-4.800 7.200l7.700 6c4.500-4.200 7.200-10.400 7.200-17.700z"/><path fill="#FBBC05" d="M10.500 28.600c-.5-1.400-.8-3-.8-4.600s.3-3.200.8-4.600l-8-6.200C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>
        Continue with Google</button>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input type="email" required aria-label="Email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)}/>
        <input type="password" required minLength={6} aria-label="Password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)}/>
        <button className="primary">{register ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="text-sm text-accent" onClick={() => setRegister(!register)}>{register ? 'I already have an account' : 'Create a new account'}</button>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div></main>;
}
