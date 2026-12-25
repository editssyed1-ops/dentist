'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function ControlPage() {
  const [authed, setAuthed] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<'queue' | 'doctors' | 'services' | 'patients' | 'settings'>('queue');
  const [tokens, setTokens] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [webhookUrl, setWebhookUrl] = useState('');

  // Form states
  const [wiName, setWiName] = useState('');
  const [wiPhone, setWiPhone] = useState('');
  const [wiBranch, setWiBranch] = useState('DHA Phase 5');
  const [wiDoc, setWiDoc] = useState('');
  const [dName, setDName] = useState('');
  const [dRole, setDRole] = useState('');
  const [dBranch, setDBranch] = useState('Both');
  const [sName, setSName] = useState('');
  const [sCat, setSCat] = useState('');
  const [sDur, setSDur] = useState('30');
  const [sFee, setSFee] = useState('10000');

  async function loadAll() {
    const [q, d, s, p, st] = await Promise.all([
      fetch('/api/control/queue').then((r) => r.json()),
      fetch('/api/control/doctors').then((r) => r.json()),
      fetch('/api/control/services').then((r) => r.json()),
      fetch('/api/control/patients').then((r) => r.json()),
      fetch('/api/control/settings').then((r) => r.json()),
    ]);
    setTokens(q.tokens || []);
    setDoctors(d.doctors || []);
    setServices(s.services || []);
    setPatients(p.patients || []);
    setWebhooks(st.webhook_events || []);
    setWebhookUrl(st.settings?.webhook_url || '');
    if (!wiDoc && d.doctors?.[0]) setWiDoc(String(d.doctors[0].id));
  }

  useEffect(() => {
    fetch('/api/control/me').then((r) => { if (r.ok) { setAuthed(true); loadAll(); } });
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const r = await fetch('/api/control/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
    const d = await r.json();
    if (!r.ok) { setErr(d.error || 'Login failed'); return; }
    setAuthed(true); loadAll();
  }

  async function logout() { await fetch('/api/control/logout', { method: 'POST' }); setAuthed(false); }
  async function post(url: string, body: any) { await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); loadAll(); }

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#F2EEE7] flex items-center justify-center p-4">
        <form onSubmit={login} className="bg-white rounded-xl border p-8 w-full max-w-sm space-y-4">
          <h1 className="font-editorial text-2xl font-bold text-tealdeep">DWA Staff Control</h1>
          <p className="text-xs text-slatewarm">Sign in with your Cloudflare <code>ADMIN_PASSWORD</code> environment variable.</p>
          <input required type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Admin Password" className="w-full px-3.5 py-2.5 rounded-lg border text-sm" />
          {err && <p className="text-xs text-rose-700">{err}</p>}
          <button className="w-full py-3 rounded-lg bg-tealdeep text-ivory text-sm font-semibold">Sign In</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2EEE7] flex">
      <aside className="w-56 bg-tealdeep text-ivory p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-1">
          <div className="px-3 py-3 font-bold text-sm border-b border-white/10 mb-3">DWA Control</div>
          {(['queue', 'doctors', 'services', 'patients', 'settings'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`w-full text-left px-3 py-2.5 rounded-lg text-sm capitalize ${tab === t ? 'bg-brass text-tealdeep font-semibold' : 'hover:bg-white/10'}`}>{t}</button>
          ))}
        </div>
        <div className="space-y-2">
          <Link href="/" className="block text-center px-3 py-2 rounded-lg border border-white/20 text-xs">View Site</Link>
          <button onClick={logout} className="w-full px-3 py-2 rounded-lg bg-rose-700/80 text-xs font-semibold">Sign Out</button>
        </div>
      </aside>

      <main className="flex-1 p-6 max-w-6xl space-y-5 overflow-x-auto">
        <div className="flex justify-between items-center">
          <h2 className="font-editorial text-2xl font-bold text-tealdeep capitalize">{tab}</h2>
          <div className="flex gap-2">
            <button onClick={() => post('/api/control/queue', { action: 'call_next' })} className="px-4 py-2 rounded-lg bg-tealdeep text-white text-xs font-semibold">Call Next</button>
            <button onClick={loadAll} className="px-4 py-2 rounded-lg border bg-white text-xs font-semibold">Refresh</button>
          </div>
        </div>

        {tab === 'queue' && (
          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); post('/api/control/queue', { action: 'walk_in', name: wiName, phone: wiPhone, branch: wiBranch, doctor_id: wiDoc }); setWiName(''); setWiPhone(''); }} className="bg-white p-4 rounded-xl border grid md:grid-cols-5 gap-3">
              <input required value={wiName} onChange={(e) => setWiName(e.target.value)} placeholder="Walk-In Name" className="px-3 py-2 rounded border text-sm" />
              <input required value={wiPhone} onChange={(e) => setWiPhone(e.target.value)} placeholder="Phone" className="px-3 py-2 rounded border text-sm" />
              <select value={wiBranch} onChange={(e) => setWiBranch(e.target.value)} className="px-3 py-2 rounded border text-sm"><option>DHA Phase 5</option><option>Model Town</option></select>
              <select value={wiDoc} onChange={(e) => setWiDoc(e.target.value)} className="px-3 py-2 rounded border text-sm">{doctors.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              <button className="px-4 py-2 rounded bg-brass text-tealdeep text-xs font-bold">+ Walk-In Token</button>
            </form>
            <div className="bg-white rounded-xl border overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[700px]">
                <thead className="bg-travertine text-xs uppercase text-slatewarm"><tr><th className="p-3">Token</th><th className="p-3">Patient</th><th className="p-3">Doctor</th><th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y">
                  {tokens.map((t) => (
                    <tr key={t.id}>
                      <td className="p-3 font-semibold">{t.token_code}</td>
                      <td className="p-3">{t.patient_name}<div className="text-xs text-slatewarm">{t.patient_phone}</div></td>
                      <td className="p-3 text-xs">{t.doctor_name}<div className="text-slatewarm">{t.branch}</div></td>
                      <td className="p-3 text-xs">{t.source}</td>
                      <td className="p-3 text-xs font-semibold">{t.status}</td>
                      <td className="p-3 text-right space-x-1">
                        <button onClick={() => post('/api/control/queue', { action: 'status', id: t.id, status: 'in_chair' })} className="px-2 py-1 bg-tealdeep text-white rounded text-xs">Call</button>
                        <button onClick={() => post('/api/control/queue', { action: 'status', id: t.id, status: 'completed' })} className="px-2 py-1 bg-emerald-700 text-white rounded text-xs">Done</button>
                        <button onClick={() => post('/api/control/queue', { action: 'delete', id: t.id })} className="px-2 py-1 text-rose-700 text-xs">Del</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'doctors' && (
          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); post('/api/control/doctors', { name: dName, role_title: dRole, branch: dBranch }); setDName(''); setDRole(''); }} className="bg-white p-4 rounded-xl border grid md:grid-cols-4 gap-3">
              <input required value={dName} onChange={(e) => setDName(e.target.value)} placeholder="Doctor Name" className="px-3 py-2 rounded border text-sm" />
              <input required value={dRole} onChange={(e) => setDRole(e.target.value)} placeholder="Role Title" className="px-3 py-2 rounded border text-sm" />
              <select value={dBranch} onChange={(e) => setDBranch(e.target.value)} className="px-3 py-2 rounded border text-sm"><option>Both</option><option>DHA Phase 5</option><option>Model Town</option></select>
              <button className="px-4 py-2 rounded bg-tealdeep text-white text-xs font-semibold">Add Doctor</button>
            </form>
            <div className="grid md:grid-cols-2 gap-3">
              {doctors.map((d) => (
                <div key={d.id} className="bg-white p-4 rounded-xl border flex justify-between items-center">
                  <div><div className="font-semibold text-sm">{d.name}</div><div className="text-xs text-slatewarm">{d.role_title} · {d.branch}</div></div>
                  <button onClick={() => post('/api/control/doctors', { action: 'toggle', id: d.id })} className={`px-3 py-1 rounded text-xs font-semibold ${d.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{d.active ? 'On Duty' : 'Off'}</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'services' && (
          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); post('/api/control/services', { name: sName, category: sCat, duration_min: sDur, price_pkr: sFee }); setSName(''); setSCat(''); }} className="bg-white p-4 rounded-xl border grid md:grid-cols-5 gap-3">
              <input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Service Name" className="px-3 py-2 rounded border text-sm" />
              <input required value={sCat} onChange={(e) => setSCat(e.target.value)} placeholder="Category" className="px-3 py-2 rounded border text-sm" />
              <input type="number" value={sDur} onChange={(e) => setSDur(e.target.value)} placeholder="Mins" className="px-3 py-2 rounded border text-sm" />
              <input type="number" value={sFee} onChange={(e) => setSFee(e.target.value)} placeholder="PKR" className="px-3 py-2 rounded border text-sm" />
              <button className="px-4 py-2 rounded bg-tealdeep text-white text-xs font-semibold">Add Service</button>
            </form>
            <div className="grid md:grid-cols-2 gap-3">
              {services.map((s) => (
                <div key={s.id} className="bg-white p-4 rounded-xl border flex justify-between items-center">
                  <div><div className="font-semibold text-sm">{s.name}</div><div className="text-xs text-slatewarm">{s.category} · {s.duration_min}m · PKR {s.price_pkr}</div></div>
                  <button onClick={() => post('/api/control/services', { action: 'delete', id: s.id })} className="text-xs text-rose-700">Remove</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'patients' && (
          <div className="grid md:grid-cols-2 gap-3">
            {patients.map((p) => (
              <div key={p.id} className="bg-white p-4 rounded-xl border">
                <div className="font-semibold text-sm">{p.full_name}</div>
                <div className="text-xs text-slatewarm">{p.phone} · Visits: {p.visit_count} · {p.is_registered ? 'Registered' : 'Guest'}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); post('/api/control/settings', { settings: { webhook_url: webhookUrl } }); }} className="bg-white p-4 rounded-xl border flex gap-3">
              <input type="url" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://your-whatsapp-webhook.example/hook" className="flex-1 px-3 py-2 rounded border text-sm" />
              <button className="px-5 py-2 rounded bg-tealdeep text-white text-xs font-semibold">Save Webhook</button>
            </form>
            <div className="bg-white rounded-xl border divide-y text-xs font-mono">
              {webhooks.map((w) => <div key={w.id} className="p-3">{w.created_at} [{w.event_type}] {w.token_code} (HTTP {w.http_status})</div>)}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
