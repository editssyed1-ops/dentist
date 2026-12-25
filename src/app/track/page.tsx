'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function TrackPage() {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [token, setToken] = useState<any>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setToken(null);
    const res = await fetch('/api/tokens/track?q=' + encodeURIComponent(q.trim()));
    const d = await res.json();
    if (!res.ok || !d.found) { setMsg(d.message || 'No matching token found.'); return; }
    setToken(d.token);
  }

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <header className="bg-tealdeep text-ivory px-6 h-16 flex items-center justify-between">
        <Link href="/" className="font-semibold">DWA Lahore</Link>
        <Link href="/" className="text-xs underline">Home</Link>
      </header>
      <main className="max-w-lg w-full mx-auto p-6 my-auto space-y-5">
        <h1 className="font-editorial text-3xl text-tealdeep font-bold">Track Your Token</h1>
        <form onSubmit={submit} className="flex gap-2">
          <input required value={q} onChange={(e) => setQ(e.target.value)} placeholder="DL 25-12-001 or phone" className="flex-1 px-4 py-3 rounded-lg border bg-white text-sm" />
          <button className="px-5 py-3 rounded-lg bg-tealdeep text-ivory text-sm font-semibold">Check</button>
        </form>
        {msg && <div className="p-4 rounded-lg bg-rose-50 text-rose-800 text-sm">{msg}</div>}
        {token && (
          <div className="p-5 rounded-xl bg-white border space-y-2 text-sm">
            <div className="flex justify-between items-center">
              <strong className="font-editorial text-2xl text-tealdeep">{token.token_code}</strong>
              <span className="px-2.5 py-1 rounded bg-tealdeep text-brass text-xs font-semibold">{token.status}</span>
            </div>
            <div>{token.patient_name} ({token.source})</div>
            <div className="text-xs text-slatewarm">{token.doctor_name} · {token.service_name} · {token.branch}</div>
            <div className="text-xs font-medium">Patients ahead: {token.ahead_count}</div>
          </div>
        )}
      </main>
    </div>
  );
}
