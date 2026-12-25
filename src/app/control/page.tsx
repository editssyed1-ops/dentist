'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
  Webhook,
} from 'lucide-react';

type Tab = 'queue' | 'doctors' | 'services' | 'patients' | 'settings';

export default function ControlPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('queue');
  const [loading, setLoading] = useState(false);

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
    setLoading(true);
    try {
      const [q, d, s, p, st] = await Promise.all([
        fetch('/api/control/queue').then((r) => r.json()).catch(() => ({})),
        fetch('/api/control/doctors').then((r) => r.json()).catch(() => ({})),
        fetch('/api/control/services').then((r) => r.json()).catch(() => ({})),
        fetch('/api/control/patients').then((r) => r.json()).catch(() => ({})),
        fetch('/api/control/settings').then((r) => r.json()).catch(() => ({})),
      ]);
      setTokens(q.tokens || []);
      setDoctors(d.doctors || []);
      setServices(s.services || []);
      setPatients(p.patients || []);
      setWebhooks(st.webhook_events || []);
      setWebhookUrl(st.settings?.webhook_url || '');
      if (!wiDoc && d.doctors?.[0]) setWiDoc(String(d.doctors[0].id));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch('/api/control/me')
      .then((r) => {
        if (r.ok) {
          setAuthed(true);
          loadAll();
        }
      })
      .finally(() => setChecking(false));
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const r = await fetch('/api/control/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr(d.error || 'Login failed. Verify ADMIN_PASSWORD in Cloudflare Environment Variables.');
      return;
    }
    setAuthed(true);
    setPw('');
    loadAll();
  }

  async function logout() {
    await fetch('/api/control/logout', { method: 'POST' });
    setAuthed(false);
  }

  async function post(url: string, body: any) {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    loadAll();
  }

  const waitingCount = tokens.filter((t) => t.status === 'waiting').length;
  const inChair = tokens.find((t) => t.status === 'in_chair');
  const completedCount = tokens.filter((t) => t.status === 'completed').length;

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0F1012] text-sm font-semibold text-neutral-300">
        Checking admin session...
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0F1012] p-4">
        <div className="w-full max-w-md rounded-[32px] border border-white/10 bg-[#17191C] p-8 text-white shadow-2xl sm:p-10">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-sm font-extrabold text-[#0F1012]">
              DW
            </span>
            <div>
              <h1 className="text-xl font-extrabold">DWA Staff Control</h1>
              <p className="text-xs text-neutral-400">Live Queue &amp; Clinic Admin Panel</p>
            </div>
          </div>

          <form onSubmit={login} className="mt-8 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-300">
                Admin Password
              </label>
              <input
                required
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder="Enter ADMIN_PASSWORD"
                className="w-full rounded-xl border border-white/15 bg-[#0F1012] px-4 py-3 text-sm text-white outline-none focus:border-white"
              />
            </div>

            {err && (
              <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                {err}
              </div>
            )}

            <button className="w-full rounded-full bg-white py-3.5 text-sm font-bold text-[#0F1012] transition hover:bg-neutral-200">
              Sign In to Admin Panel
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] leading-relaxed text-neutral-400">
            Password comes from Cloudflare Pages → Settings → Environment variables →{' '}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">ADMIN_PASSWORD</code>.
          </p>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'queue', label: 'Live Queue', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'doctors', label: 'Doctors', icon: <Stethoscope className="h-4 w-4" /> },
    { id: 'services', label: 'Services', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Webhooks', icon: <Webhook className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#ECEEF0] text-[#0F1012]">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-5 p-3 sm:p-5 lg:flex-row">
        {/* Sidebar */}
        <aside className="flex flex-col justify-between rounded-[28px] bg-[#0F1012] p-5 text-white lg:min-h-[calc(100vh-2.5rem)] lg:w-64 lg:shrink-0">
          <div>
            <div className="flex items-center gap-3 border-b border-white/10 pb-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0F1012]">
                DW
              </span>
              <div>
                <div className="text-sm font-extrabold">DWA Control</div>
                <div className="text-[11px] text-neutral-400">24/7 Live Desk</div>
              </div>
            </div>

            <nav className="mt-5 flex gap-2 overflow-x-auto lg:flex-col">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                    tab === item.id
                      ? 'bg-white text-[#0F1012]'
                      : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="mt-6 flex gap-2 lg:flex-col">
            <Link
              href="/"
              className="flex-1 rounded-full border border-white/20 py-2.5 text-center text-xs font-semibold text-white hover:bg-white/10"
            >
              View Site
            </Link>
            <button
              onClick={logout}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-red-500/80"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-white p-6 shadow-sm">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#646B70]">
                Dental Works &amp; Aesthetics
              </div>
              <h2 className="mt-1 text-2xl font-extrabold capitalize">
                {tab === 'queue' ? 'Live Token Queue' : tab}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={() => post('/api/control/queue', { action: 'call_next' })}
                className="inline-flex items-center gap-2 rounded-full bg-[#0F1012] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-neutral-800"
              >
                <Bell className="h-3.5 w-3.5" />
                Call Next Token
              </button>
              <button
                onClick={loadAll}
                className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-[#F7F8F9] px-4 py-2.5 text-xs font-bold text-[#0F1012] hover:border-black/40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* KPI Stats Row */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[24px] bg-[#0F1012] p-5 text-white">
              <div className="text-xs text-neutral-400">Now Serving</div>
              <div className="tabular-nums mt-2 text-2xl font-extrabold">
                {inChair?.token_code || 'None'}
              </div>
              <div className="mt-1 text-[11px] text-neutral-400">
                {inChair?.patient_name || 'Ready to call next'}
              </div>
            </div>
            <div className="rounded-[24px] bg-white p-5 shadow-sm">
              <div className="text-xs text-[#646B70]">Waiting</div>
              <div className="tabular-nums mt-2 text-3xl font-extrabold">{waitingCount}</div>
            </div>
            <div className="rounded-[24px] bg-white p-5 shadow-sm">
              <div className="text-xs text-[#646B70]">Completed Today</div>
              <div className="tabular-nums mt-2 text-3xl font-extrabold">{completedCount}</div>
            </div>
            <div className="rounded-[24px] bg-white p-5 shadow-sm">
              <div className="text-xs text-[#646B70]">Total Tokens</div>
              <div className="tabular-nums mt-2 text-3xl font-extrabold">{tokens.length}</div>
            </div>
          </div>

          {/* TAB: QUEUE */}
          {tab === 'queue' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/queue', {
                    action: 'walk_in',
                    name: wiName,
                    phone: wiPhone,
                    branch: wiBranch,
                    doctor_id: wiDoc,
                  });
                  setWiName('');
                  setWiPhone('');
                }}
                className="grid gap-3 rounded-[26px] bg-white p-5 shadow-sm md:grid-cols-5"
              >
                <input
                  required
                  value={wiName}
                  onChange={(e) => setWiName(e.target.value)}
                  placeholder="Walk-In Patient Name"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                />
                <input
                  required
                  value={wiPhone}
                  onChange={(e) => setWiPhone(e.target.value)}
                  placeholder="Phone (03XX...)"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                />
                <select
                  value={wiBranch}
                  onChange={(e) => setWiBranch(e.target.value)}
                  className="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none"
                >
                  <option>DHA Phase 5</option>
                  <option>Model Town</option>
                </select>
                <select
                  value={wiDoc}
                  onChange={(e) => setWiDoc(e.target.value)}
                  className="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none"
                >
                  {doctors
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
                <button className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F1012] px-4 py-2.5 text-xs font-bold text-white hover:bg-neutral-800">
                  <Plus className="h-4 w-4" />
                  Walk-In Token
                </button>
              </form>

              <div className="overflow-hidden rounded-[26px] bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="border-b border-black/10 bg-[#F7F8F9] text-xs font-bold uppercase text-[#646B70]">
                      <tr>
                        <th className="p-4">Token</th>
                        <th className="p-4">Patient</th>
                        <th className="p-4">Doctor &amp; Branch</th>
                        <th className="p-4">Source</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {tokens.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-10 text-center text-sm text-[#646B70]">
                            No tokens issued yet today.
                          </td>
                        </tr>
                      ) : (
                        tokens.map((t) => (
                          <tr key={t.id} className="hover:bg-[#F7F8F9]/60">
                            <td className="tabular-nums p-4 font-extrabold">{t.token_code}</td>
                            <td className="p-4">
                              <div className="font-semibold">{t.patient_name}</div>
                              <div className="text-xs text-[#646B70]">{t.patient_phone}</div>
                            </td>
                            <td className="p-4 text-xs">
                              <div className="font-semibold">{t.doctor_name}</div>
                              <div className="text-[#646B70]">{t.branch}</div>
                            </td>
                            <td className="p-4">
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  t.source === 'walk_in'
                                    ? 'bg-[#0F1012] text-white'
                                    : 'bg-neutral-200 text-[#0F1012]'
                                }`}
                              >
                                {t.source === 'walk_in' ? 'Walk-In' : 'Online'}
                              </span>
                            </td>
                            <td className="p-4">
                              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-bold capitalize">
                                {String(t.status).replace('_', ' ')}
                              </span>
                            </td>
                            <td className="space-x-1.5 p-4 text-right">
                              <button
                                onClick={() =>
                                  post('/api/control/queue', {
                                    action: 'status',
                                    id: t.id,
                                    status: 'in_chair',
                                  })
                                }
                                className="rounded-full bg-[#0F1012] px-3 py-1.5 text-xs font-bold text-white"
                              >
                                Call
                              </button>
                              <button
                                onClick={() =>
                                  post('/api/control/queue', {
                                    action: 'status',
                                    id: t.id,
                                    status: 'completed',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-black/20 px-3 py-1.5 text-xs font-bold"
                              >
                                <Check className="h-3 w-3" />
                                Done
                              </button>
                              <button
                                onClick={() =>
                                  post('/api/control/queue', { action: 'delete', id: t.id })
                                }
                                className="inline-flex rounded-full p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-700"
                                aria-label="Delete token"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: DOCTORS */}
          {tab === 'doctors' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/doctors', { name: dName, role_title: dRole, branch: dBranch });
                  setDName('');
                  setDRole('');
                }}
                className="grid gap-3 rounded-[26px] bg-white p-5 shadow-sm md:grid-cols-4"
              >
                <input
                  required
                  value={dName}
                  onChange={(e) => setDName(e.target.value)}
                  placeholder="Doctor Name"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  required
                  value={dRole}
                  onChange={(e) => setDRole(e.target.value)}
                  placeholder="Role Title"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <select
                  value={dBranch}
                  onChange={(e) => setDBranch(e.target.value)}
                  className="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none"
                >
                  <option>Both</option>
                  <option>DHA Phase 5</option>
                  <option>Model Town</option>
                </select>
                <button className="rounded-full bg-[#0F1012] px-4 py-2.5 text-xs font-bold text-white">
                  + Add Doctor
                </button>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {doctors.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-[24px] bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="font-bold">{d.name}</div>
                      <div className="text-xs text-[#646B70]">
                        {d.role_title} · {d.branch}
                      </div>
                    </div>
                    <button
                      onClick={() => post('/api/control/doctors', { action: 'toggle', id: d.id })}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                        d.active
                          ? 'bg-[#0F1012] text-white'
                          : 'border border-black/20 bg-white text-[#646B70]'
                      }`}
                    >
                      {d.active ? 'On Duty' : 'Off Duty'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SERVICES */}
          {tab === 'services' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/services', {
                    name: sName,
                    category: sCat,
                    duration_min: sDur,
                    price_pkr: sFee,
                  });
                  setSName('');
                  setSCat('');
                }}
                className="grid gap-3 rounded-[26px] bg-white p-5 shadow-sm md:grid-cols-5"
              >
                <input
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  placeholder="Service Name"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  required
                  value={sCat}
                  onChange={(e) => setSCat(e.target.value)}
                  placeholder="Category"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  type="number"
                  value={sDur}
                  onChange={(e) => setSDur(e.target.value)}
                  placeholder="Mins"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  type="number"
                  value={sFee}
                  onChange={(e) => setSFee(e.target.value)}
                  placeholder="PKR"
                  className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                />
                <button className="rounded-full bg-[#0F1012] px-4 py-2.5 text-xs font-bold text-white">
                  + Add Service
                </button>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-[24px] bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="font-bold">{s.name}</div>
                      <div className="tabular-nums text-xs text-[#646B70]">
                        {s.category} · {s.duration_min} mins · PKR{' '}
                        {Number(s.price_pkr).toLocaleString('en-PK')}
                      </div>
                    </div>
                    <button
                      onClick={() => post('/api/control/services', { action: 'delete', id: s.id })}
                      className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-bold text-neutral-600 hover:border-red-300 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: PATIENTS */}
          {tab === 'patients' && (
            <div className="grid gap-4 md:grid-cols-2">
              {patients.length === 0 ? (
                <div className="rounded-[24px] bg-white p-8 text-center text-sm text-[#646B70] md:col-span-2">
                  No patients registered yet.
                </div>
              ) : (
                patients.map((p) => (
                  <div key={p.id} className="rounded-[24px] bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-bold">{p.full_name}</div>
                      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-bold">
                        {p.is_registered ? 'Account' : 'Guest'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#646B70]">
                      {p.phone} · Visits: {p.visit_count}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: SETTINGS / WEBHOOKS */}
          {tab === 'settings' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/settings', { settings: { webhook_url: webhookUrl } });
                }}
                className="flex flex-col gap-3 rounded-[26px] bg-white p-5 shadow-sm sm:flex-row"
              >
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-whatsapp-webhook.example/hook"
                  className="flex-1 rounded-xl border border-black/15 px-4 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                />
                <button className="rounded-full bg-[#0F1012] px-6 py-2.5 text-xs font-bold text-white">
                  Save Webhook URL
                </button>
              </form>

              <div className="overflow-hidden rounded-[26px] bg-white shadow-sm">
                <div className="border-b border-black/10 px-5 py-3.5 text-xs font-bold uppercase text-[#646B70]">
                  Recent Webhook Events
                </div>
                <div className="divide-y divide-black/5 font-mono text-xs">
                  {webhooks.length === 0 ? (
                    <div className="p-6 text-center font-sans text-[#646B70]">
                      No webhook events fired yet.
                    </div>
                  ) : (
                    webhooks.map((w) => (
                      <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                        <span>
                          <strong className="text-[#0F1012]">[{w.event_type}]</strong> {w.token_code}
                        </span>
                        <span className="text-[#646B70]">
                          HTTP {w.http_status} · {w.created_at}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
