import { useEffect, useState, FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { Session } from '@supabase/supabase-js';
import { db, Profile } from './db';
import Planner from './Planner';
import './styles.css';

function Auth() {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [msg, setMsg] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const { error } =
      mode === 'in' ? await db.auth.signInWithPassword({ email: f.email, password: f.password })
      : mode === 'up' ? await db.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name } } })
      : await db.auth.resetPasswordForEmail(f.email, { redirectTo: location.origin });
    setMsg(error ? error.message : mode === 'in' ? '' : 'Check your email to continue.');
  }
  return (
    <form className="panel gate" onSubmit={submit}>
      <h1>Purple Progress</h1>
      {mode === 'up' && <input name="name" placeholder="Full name" required />}
      <input name="email" type="email" placeholder="Email" required />
      {mode !== 'reset' && <input name="password" type="password" placeholder="Password" minLength={8} required />}
      <button>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
      <p role="status">{msg}</p>
      {(['in', 'up', 'reset'] as const).filter(m => m !== mode).map(m => (
        <button type="button" className="quiet" key={m} onClick={() => { setMode(m); setMsg(''); }}>
          {m === 'in' ? 'Sign in instead' : m === 'up' ? 'Create an account' : 'Forgot password'}
        </button>
      ))}
    </form>
  );
}

function NewPassword({ done }: { done: () => void }) {
  const [msg, setMsg] = useState('');
  return (
    <form className="panel gate" onSubmit={async e => {
      e.preventDefault();
      const password = String(new FormData(e.currentTarget).get('password'));
      const { error } = await db.auth.updateUser({ password });
      error ? setMsg(error.message) : done();
    }}>
      <input name="password" type="password" minLength={8} placeholder="New password" required />
      <button>Save password</button><p role="status">{msg}</p>
    </form>
  );
}

function Admin() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [msg, setMsg] = useState('');
  const load = async () => {
    const { data, error } = await db.from('profiles').select('*').eq('role', 'client').order('created_at');
    setUsers(data ?? []); setMsg(error?.message ?? '');
  };
  useEffect(() => { load(); }, []);
  const set = async (target: string, new_status: string) => {
    const { error } = await db.rpc('set_status', { target, new_status });
    error ? setMsg(error.message) : load();
  };
  return (
    <section className="panel"><h2>Accounts</h2><p role="status">{msg}</p>
      {users.length === 0 && <p>No client registrations yet.</p>}
      {users.map(u => (
        <div className="row" key={u.id}><span>{u.full_name} ({u.email}): {u.status}</span>
          <button onClick={() => set(u.id, 'approved')}>Approve</button>
          <button className="quiet" onClick={() => set(u.id, 'rejected')}>Reject</button>
        </div>
      ))}
    </section>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    setProfile(null);
    if (uid) db.from('profiles').select('*').eq('id', uid).single().then(({ data, error }) => { setProfile(data); setMsg(error?.message ?? ''); });
  }, [uid]);
  useEffect(() => { document.documentElement.dataset.theme = profile?.theme ?? 'purple'; }, [profile?.theme]);

  if (session === undefined) return <p>Loading…</p>;
  if (!session) return <Auth />;
  if (recovering) return <NewPassword done={() => setRecovering(false)} />;
  const out = <button className="quiet" onClick={() => db.auth.signOut()}>Sign out</button>;
  if (!profile) return <p>{msg || 'Loading your profile…'} {out}</p>;
  if (profile.status !== 'approved') return (
    <div className="panel gate"><h2>{profile.status === 'pending' ? 'Waiting for approval' : 'Application not approved'}</h2><p>An admin manages access to Purple Progress.</p>{out}</div>
  );
  const theme = async (value: string) => {
    const { error } = await db.from('profiles').update({ theme: value }).eq('id', profile.id);
    if (!error) setProfile({ ...profile, theme: value });
  };
  return (
    <main>
      <header><h1>Purple Progress</h1>
        <select aria-label="Theme" value={profile.theme} onChange={e => theme(e.target.value)}>
          {['purple', 'black', 'green', 'pink', 'blue'].map(t => <option key={t}>{t}</option>)}
        </select>{out}
      </header>
      {profile.role === 'admin' && <Admin />}
      <Planner />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
