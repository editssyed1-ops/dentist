'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function MyBookingsPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [me, setMe] = useState<any>(null);

  async function loadMe() {
    const r = await fetch('/api/auth/me');
    if (r.ok) setMe(await r.json());
  }
  useEffect(() => { loadMe(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const body = mode === 'login' ? { phone, password } : { full_name: fullName, phone, email, password };
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { setErr(d.error || 'Failed'); return; }
    loadMe();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  return (
    <div className="min-h-screen bg-ivory">
      <header className="bg-tealdeep text-ivory px-6 h-16 flex items-center justify-between">
        <Link href="/" className="font-semibold">DWA Lahore</Link>
        <Link href="/" className="text-xs underline">Home</Link>
      </header>
      <main className="max-w-xl mx-auto p-6 mt-10">
        {!me ? (
          <form onSubmit={submit} className="bg-white rounded-xl border p-6 space-y-4">
            <h1 className="font-editorial text-2xl font-bold text-tealdeep">Patient Account</h1>
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={() => setMode('login')} className={`px-4 py-2 rounded font-semibold ${mode === 'login' ? 'bg-tealdeep text-white' : 'bg-travertine text-tealdeep'}`}>Sign In</button>
              <button type="button" onClick={() => setMode('register')} className={`px-4 py-2 rounded font-semibold ${mode === 'register' ? 'bg-tealdeep text-white' : 'bg-travertine text-tealdeep'}`}>Create Account</button>
            </div>
            {mode === 'register' && <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="w-full px-3.5 py-2.5 rounded-lg border text-sm" />}
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (03XX-XXXXXXX)" className="w-full px-3.5 py-2.5 rounded-lg border text-sm" />
            {mode === 'register' && <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" className="w-full px-3.5 py-2.5 rounded-lg border text-sm" />}
            <input required minLength={6} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (6+ chars)" className="w-full px-3.5 py-2.5 rounded-lg border text-sm" />
            {err && <p className="text-xs text-rose-700">{err}</p>}
            <button className="w-full py-3 rounded-lg bg-tealdeep text-white text-sm font-semibold">Continue</button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-xl p-5 border flex justify-between items-center">
              <div><h2 className="font-bold text-lg text-tealdeep">{me.patient.full_name}</h2><p className="text-xs text-slatewarm">{me.patient.phone}</p></div>
              <button onClick={logout} className="text-xs text-rose-700 underline">Sign out</button>
            </div>
            {(me.tokens || []).map((t: any) => (
              <div key={t.token_code} className="bg-white rounded-lg p-4 border flex justify-between text-sm">
                <div><strong>{t.token_code}</strong> · {t.service_name}<div className="text-xs text-slatewarm">{t.token_date} · {t.doctor_name}</div></div>
                <span className="text-xs font-semibold">{t.status}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
