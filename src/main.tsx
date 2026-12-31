import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, ready } from './firebase';
import Login from './Login';
import Chat from './Chat';
import './index.css';

class SafeBoundary extends React.Component<{ children: React.ReactNode }, { err: string | null }> {
  constructor(props: any) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { err: error?.message || String(error) };
  }
  render() {
    if (this.state.err) {
      return (
        <div style={{ background: '#141413', color: '#f4f3ef', height: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'sans-serif', textAlign: 'center' }}>
          <h2 style={{ color: '#d97757', marginBottom: 8 }}>UI Notice</h2>
          <pre style={{ background: '#1c1b1a', padding: 12, borderRadius: 8, maxWidth: '90vw', overflowX: 'auto', fontSize: 12, color: '#f87171', marginBottom: 16 }}>{this.state.err}</pre>
          <button onClick={() => { localStorage.clear(); location.reload(); }} style={{ background: '#d97757', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>
            Reset & Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Root() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let unsub = () => {};
    ready.then(() => {
      unsub = onAuthStateChanged(auth, (u) => setUser(u));
    });
    return () => unsub();
  }, []);

  if (user === undefined) {
    return (
      <div style={{ background: '#141413', color: '#9e9b95', height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif' }}>
        Loading Jilowa AI...
      </div>
    );
  }
  return user ? <Chat user={user} /> : <Login />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SafeBoundary>
      <Root />
    </SafeBoundary>
  </React.StrictMode>
);
