'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  Clock,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Webhook,
  X,
} from 'lucide-react';

type Tab = 'queue' | 'walk_in' | 'doctors' | 'services' | 'media' | 'patients' | 'settings';
type BranchFilter = 'All' | 'DHA Phase 5' | 'Model Town';

function format12h(hhmm?: string) {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

export default function ControlPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('queue');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('All');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  const [tokens, setTokens] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [siteSettings, setSiteSettings] = useState<Record<string, string>>({});
  const [cloudStatus, setCloudStatus] = useState<{ configured: boolean; cloud_name: string | null } | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string>('');

  // Accept & Assign Time Modal state
  const [acceptTarget, setAcceptTarget] = useState<any>(null);
  const [slotsData, setSlotsData] = useState<any>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [assignTime, setAssignTime] = useState('16:00');
  const [assignDur, setAssignDur] = useState('30');
  const [assignError, setAssignError] = useState('');

  // Walk-In form
  const [wiName, setWiName] = useState('');
  const [wiPhone, setWiPhone] = useState('');
  const [wiBranch, setWiBranch] = useState('DHA Phase 5');
  const [wiDoc, setWiDoc] = useState('');
  const [wiSvc, setWiSvc] = useState('');
  const [wiNotes, setWiNotes] = useState('');

  // Doctors & Services forms
  const [dName, setDName] = useState('');
  const [dRole, setDRole] = useState('');
  const [dBranch, setDBranch] = useState('Both');
  const [dImg, setDImg] = useState('');
  const [sName, setSName] = useState('');
  const [sCat, setSCat] = useState('');
  const [sDur, setSDur] = useState('30');
  const [sFee, setSFee] = useState('10000');
  const [sImg, setSImg] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const broadcastSync = () => {
    try {
      if ('BroadcastChannel' in window) {
        const ch = new BroadcastChannel('dwa-live-queue');
        ch.postMessage({ type: 'queue.updated', ts: Date.now() });
        ch.close();
      }
      localStorage.setItem('dwa_queue_ping', String(Date.now()));
    } catch {}
  };

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qUrl =
          branchFilter === 'All'
            ? '/api/control/queue'
            : `/api/control/queue?branch=${encodeURIComponent(branchFilter)}`;
        const [q, d, s, p, st, cl] = await Promise.all([
          fetch(qUrl, { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/control/doctors', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/control/services', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/control/patients', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/control/settings', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/control/upload', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        setTokens(q.tokens || []);
        setDoctors(d.doctors || []);
        setServices(s.services || []);
        setPatients(p.patients || []);
        setWebhooks(st.webhook_events || []);
        setWebhookUrl(st.settings?.webhook_url || '');
        if (st.settings && typeof st.settings === 'object') setSiteSettings(st.settings);
        if (cl) setCloudStatus(cl);
        if (!wiDoc && d.doctors?.[0]) setWiDoc(String(d.doctors[0].id));
        if (!wiSvc && s.services?.[0]) setWiSvc(String(s.services[0].id));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [branchFilter, wiDoc, wiSvc]
  );

  // Check session
  useEffect(() => {
    fetch('/api/control/me', { cache: 'no-store' })
      .then((r) => {
        if (r.ok) {
          setAuthed(true);
        }
      })
      .finally(() => setChecking(false));
  }, []);

  // Load whenever authed or branch filter changes
  useEffect(() => {
    if (authed) loadAll();
  }, [authed, branchFilter, loadAll]);

  // Real-time auto-sync (BroadcastChannel instant + storage ping + tab focus + 3s silent sync)
  useEffect(() => {
    if (!authed) return;
    const sync = () => loadAll(true);

    let ch: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel('dwa-live-queue');
      ch.onmessage = sync;
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dwa_queue_ping') sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', sync);
    const iv = window.setInterval(sync, 3000);

    return () => {
      ch?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', sync);
      window.clearInterval(iv);
    };
  }, [authed, loadAll]);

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
      setErr(d.error || 'Login failed. Check ADMIN_PASSWORD in Cloudflare Environment Variables.');
      return;
    }
    setAuthed(true);
    setPw('');
  }

  async function logout() {
    await fetch('/api/control/logout', { method: 'POST' });
    setAuthed(false);
  }

  async function post(url: string, body: any, successMsg?: string) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      notify(d.error || 'Action failed');
      return { ok: false, data: d };
    }
    broadcastSync();
    await loadAll(true);
    if (successMsg) notify(successMsg);
    return { ok: true, data: d };
  }

  async function uploadToCloudinary(file: File | undefined | null, key: string, folder = 'dwa-lahore') {
    if (!file) return null;
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', folder);
      const r = await fetch('/api/control/upload', { method: 'POST', body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) {
        notify(d.error || 'Cloudinary upload failed');
        return null;
      }
      return String(d.url);
    } catch {
      notify('Upload failed. Check your connection.');
      return null;
    } finally {
      setUploadingKey('');
    }
  }

  // Open Accept & Assign Time Modal + load live free/booked slots
  async function openAcceptModal(tok: any) {
    setAcceptTarget(tok);
    setAssignError('');
    setAssignTime(tok.assigned_time || (tok.branch === 'Model Town' ? '16:00' : '11:00'));
    setAssignDur(String(tok.duration_min || 30));
    setSlotsLoading(true);
    try {
      const qs = new URLSearchParams({
        date: tok.token_date,
        branch: tok.branch,
        doctor_id: String(tok.doctor_id || ''),
      });
      const r = await fetch(`/api/control/slots?${qs.toString()}`, { cache: 'no-store' });
      const d = await r.json().catch(() => null);
      setSlotsData(d);
      if (d?.free_windows?.[0]?.start && !tok.assigned_time) {
        setAssignTime(d.free_windows[0].start);
      }
    } finally {
      setSlotsLoading(false);
    }
  }

  async function confirmAccept(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptTarget) return;
    setAssignError('');
    const r = await fetch('/api/control/queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'accept',
        id: acceptTarget.id,
        assigned_time: assignTime,
        duration_min: Number(assignDur),
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setAssignError(d.error || 'Could not assign time slot.');
      return;
    }
    setAcceptTarget(null);
    broadcastSync();
    await loadAll(true);
    notify(`${d.token_code} scheduled for ${format12h(d.assigned_time)} (${d.duration_min} mins)`);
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
              <p className="text-xs text-neutral-400">Live Queue &amp; Time Slot Admin Panel</p>
            </div>
          </div>

          <form onSubmit={login} className="mt-8 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-300">
                Admin Password
              </label>
              <div className="relative">
                <input
                  required
                  type={showPw ? 'text' : 'password'}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Enter ADMIN_PASSWORD"
                  className="w-full rounded-xl border border-white/15 bg-[#0F1012] px-4 py-3 pr-11 text-sm text-white outline-none focus:border-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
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
            Uses your Cloudflare Pages Environment Variable{' '}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">ADMIN_PASSWORD</code>.
          </p>
          <div className="mt-4 text-center">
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
    { id: 'walk_in', label: 'Walk-In Desk', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'doctors', label: 'Doctors', icon: <Stethoscope className="h-4 w-4" /> },
    { id: 'services', label: 'Services', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'media', label: 'Media & Cards', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Webhooks', icon: <Webhook className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#ECEEF0] text-[#0F1012]">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-[#0F1012] px-5 py-3 text-xs font-bold text-white shadow-2xl">
          {toast}
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 p-3 sm:p-5 lg:flex-row">
        {/* Sidebar */}
        <aside className="flex flex-col justify-between rounded-[28px] bg-[#0F1012] p-5 text-white lg:min-h-[calc(100vh-2.5rem)] lg:w-64 lg:shrink-0">
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0F1012]">
                  DW
                </span>
                <div>
                  <div className="text-sm font-extrabold">DWA Control</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#E3F574]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E3F574]" />
                    Live Sync On
                  </div>
                </div>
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
          {/* Header + Strict Branch Filter */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-white p-6 shadow-sm">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#646B70]">
                {branchFilter === 'All' ? 'Both Branches' : branchFilter}
              </div>
              <h2 className="mt-1 text-2xl font-extrabold">
                {tab === 'queue'
                  ? 'Live Token Queue'
                  : tab === 'walk_in'
                  ? 'Walk-In Priority Desk'
                  : tab === 'media'
                  ? 'Media & Site Cards'
                  : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'DHA Phase 5', 'Model Town'] as BranchFilter[]).map((b) => (
                <button
                  key={b}
                  onClick={() => setBranchFilter(b)}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                    branchFilter === b
                      ? 'bg-[#0F1012] text-white'
                      : 'border border-black/15 bg-[#F7F8F9] text-[#0F1012] hover:border-black/40'
                  }`}
                >
                  {b === 'All' ? 'All Branches' : b}
                </button>
              ))}
              <button
                onClick={() =>
                  post('/api/control/queue', { action: 'call_next', branch: branchFilter }, 'Next token called!')
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#E3F574] px-5 py-2 text-xs font-extrabold text-[#0F1012] transition hover:brightness-95"
              >
                <Bell className="h-3.5 w-3.5" />
                Call Next
              </button>
              <button
                onClick={() => loadAll()}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 py-2 text-xs font-bold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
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
                {inChair ? `${inChair.patient_name} · ${inChair.branch}` : 'Ready to call next'}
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

          {/* TAB: LIVE QUEUE */}
          {tab === 'queue' && (
            <div className="overflow-hidden rounded-[26px] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="border-b border-black/10 bg-[#F7F8F9] text-xs font-bold uppercase text-[#646B70]">
                    <tr>
                      <th className="p-4">Token</th>
                      <th className="p-4">Patient</th>
                      <th className="p-4">Doctor &amp; Branch</th>
                      <th className="p-4">Assigned Time</th>
                      <th className="p-4">Source / Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {tokens.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-sm text-[#646B70]">
                          No tokens in {branchFilter === 'All' ? 'either branch' : branchFilter} yet today.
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
                          <td className="p-4 text-xs">
                            {t.assigned_time ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F574] px-2.5 py-1 font-bold text-[#0F1012]">
                                <Clock className="h-3 w-3" />
                                {format12h(t.assigned_time)} ({t.duration_min || 30}m)
                              </span>
                            ) : (
                              <span className="text-[#646B70]">Not assigned</span>
                            )}
                          </td>
                          <td className="space-y-1 p-4">
                            <div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  t.source === 'walk_in'
                                    ? 'bg-[#0F1012] text-white'
                                    : 'bg-neutral-200 text-[#0F1012]'
                                }`}
                              >
                                {t.source === 'walk_in' ? 'Walk-In' : 'Online'}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold capitalize text-[#5A6266]">
                              {t.status === 'waiting' && t.accepted_at
                                ? 'Accepted'
                                : String(t.status).replace('_', ' ')}
                            </div>
                          </td>
                          <td className="space-x-1.5 p-4 text-right">
                            <button
                              onClick={() => openAcceptModal(t)}
                              className="rounded-full border border-[#0F1012] px-3 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-[#0F1012] hover:text-white"
                            >
                              {t.assigned_time ? 'Edit Time' : 'Accept & Time'}
                            </button>
                            <button
                              onClick={() =>
                                post('/api/control/queue', {
                                  action: 'status',
                                  id: t.id,
                                  status: 'in_chair',
                                }, `Called ${t.token_code}`)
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
                                }, `Completed ${t.token_code}`)
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-black/20 px-3 py-1.5 text-xs font-bold"
                            >
                              <Check className="h-3 w-3" />
                              Done
                            </button>
                            <button
                              onClick={() =>
                                post('/api/control/queue', { action: 'delete', id: t.id }, 'Token removed')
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
          )}

          {/* TAB: DEDICATED WALK-IN DESK */}
          {tab === 'walk_in' && (
            <div className="rounded-[28px] bg-white p-7 shadow-sm sm:p-10">
              <div className="max-w-xl">
                <h3 className="text-xl font-extrabold">Issue Priority Walk-In Token</h3>
                <p className="mt-1 text-xs text-[#646B70]">
                  Walk-in patients receive priority over colliding online requests and appear
                  immediately in the selected branch queue.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await post(
                      '/api/control/queue',
                      {
                        action: 'walk_in',
                        name: wiName,
                        phone: wiPhone,
                        branch: wiBranch,
                        doctor_id: wiDoc,
                        service_id: wiSvc,
                        notes: wiNotes,
                      },
                      'Walk-in token issued!'
                    );
                    if (res.ok) {
                      setWiName('');
                      setWiPhone('');
                      setWiNotes('');
                      setTab('queue');
                    }
                  }}
                  className="mt-6 space-y-4"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    {['DHA Phase 5', 'Model Town'].map((b) => (
                      <button
                        type="button"
                        key={b}
                        onClick={() => setWiBranch(b)}
                        className={`rounded-full border py-2.5 text-xs font-bold ${
                          wiBranch === b
                            ? 'border-[#0F1012] bg-[#0F1012] text-white'
                            : 'border-black/15 bg-[#F7F8F9]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={wiName}
                      onChange={(e) => setWiName(e.target.value)}
                      placeholder="Patient Name *"
                      className="rounded-xl border border-black/15 px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                    />
                    <input
                      required
                      value={wiPhone}
                      onChange={(e) => setWiPhone(e.target.value)}
                      placeholder="Phone (03XX...) *"
                      className="rounded-xl border border-black/15 px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      required
                      value={wiDoc}
                      onChange={(e) => setWiDoc(e.target.value)}
                      className="rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none"
                    >
                      {doctors
                        .filter((d) => d.active)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={wiSvc}
                      onChange={(e) => setWiSvc(e.target.value)}
                      className="rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={wiNotes}
                    onChange={(e) => setWiNotes(e.target.value)}
                    placeholder="Reception notes (optional)"
                    className="w-full rounded-xl border border-black/15 px-4 py-2.5 text-sm outline-none"
                  />
                  <button className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0F1012] py-3.5 text-sm font-bold text-white hover:bg-neutral-800">
                    <Plus className="h-4 w-4" />
                    Issue Walk-In Token
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB: DOCTORS */}
          {tab === 'doctors' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post(
                    '/api/control/doctors',
                    {
                      name: dName,
                      role_title: dRole,
                      branch: dBranch,
                      image_url: dImg.trim() || '/images/dr-saad.jpg',
                    },
                    'Doctor added!'
                  );
                  setDName('');
                  setDRole('');
                  setDImg('');
                }}
                className="space-y-3 rounded-[26px] bg-white p-5 shadow-sm"
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <input
                    required
                    value={dName}
                    onChange={(e) => setDName(e.target.value)}
                    placeholder="Doctor Name *"
                    className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    required
                    value={dRole}
                    onChange={(e) => setDRole(e.target.value)}
                    placeholder="Role Title *"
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
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/20 bg-[#F7F8F9] px-4 py-2 text-xs font-bold text-[#0F1012] hover:bg-black/5">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingKey === 'new-doctor' ? 'Uploading...' : 'Upload Photo to Cloudinary'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingKey === 'new-doctor'}
                      onChange={async (e) => {
                        const url = await uploadToCloudinary(e.target.files?.[0], 'new-doctor', 'dwa-lahore/doctors');
                        if (url) {
                          setDImg(url);
                          notify('Photo uploaded to Cloudinary!');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {dImg && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                      <img src={dImg} alt="Preview" className="h-9 w-9 rounded-full object-cover" />
                      Uploaded
                    </div>
                  )}
                  <button className="ml-auto rounded-full bg-[#0F1012] px-6 py-2.5 text-xs font-bold text-white">
                    + Add Doctor
                  </button>
                </div>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {doctors.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center gap-3.5">
                      <img
                        src={d.image_url || '/images/dr-saad.jpg'}
                        alt={d.name}
                        className="h-14 w-14 rounded-2xl object-cover"
                      />
                      <div>
                        <div className="font-bold">{d.name}</div>
                        <div className="text-xs text-[#646B70]">
                          {d.role_title} · {d.branch}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/15 bg-[#F7F8F9] px-3 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-black/5">
                        <Upload className="h-3 w-3" />
                        {uploadingKey === `doc-${d.id}` ? 'Uploading...' : 'Change Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingKey === `doc-${d.id}`}
                          onChange={async (e) => {
                            const url = await uploadToCloudinary(e.target.files?.[0], `doc-${d.id}`, 'dwa-lahore/doctors');
                            if (url) {
                              await post(
                                '/api/control/doctors',
                                { action: 'update_image', id: d.id, image_url: url },
                                `${d.name} photo saved to Cloudinary!`
                              );
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        onClick={() => post('/api/control/doctors', { action: 'toggle', id: d.id }, 'Duty updated')}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                          d.active
                            ? 'bg-[#0F1012] text-white'
                            : 'border border-black/20 bg-white text-[#646B70]'
                        }`}
                      >
                        {d.active ? 'On Duty' : 'Off Duty'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SERVICES (with Cloudinary / Image URL support) */}
          {tab === 'services' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post(
                    '/api/control/services',
                    {
                      name: sName,
                      category: sCat,
                      duration_min: sDur,
                      price_pkr: sFee,
                      image_url: sImg.trim() || '/images/step-care.jpg',
                    },
                    'Service added!'
                  );
                  setSName('');
                  setSCat('');
                  setSImg('');
                }}
                className="space-y-3 rounded-[26px] bg-white p-5 shadow-sm"
              >
                <div className="grid gap-3 md:grid-cols-4">
                  <input
                    required
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="Service Name *"
                    className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    required
                    value={sCat}
                    onChange={(e) => setSCat(e.target.value)}
                    placeholder="Category *"
                    className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="number"
                    value={sDur}
                    onChange={(e) => setSDur(e.target.value)}
                    placeholder="Duration (mins)"
                    className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="number"
                    value={sFee}
                    onChange={(e) => setSFee(e.target.value)}
                    placeholder="Fee (PKR)"
                    className="rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/20 bg-[#F7F8F9] px-4 py-2.5 text-xs font-bold text-[#0F1012] hover:bg-black/5">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingKey === 'new-service' ? 'Uploading...' : 'Upload Image to Cloudinary'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingKey === 'new-service'}
                      onChange={async (e) => {
                        const url = await uploadToCloudinary(e.target.files?.[0], 'new-service', 'dwa-lahore/services');
                        if (url) {
                          setSImg(url);
                          notify('Image uploaded to Cloudinary!');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="relative min-w-[220px] flex-1">
                    <ImageIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646B70]" />
                    <input
                      type="url"
                      value={sImg}
                      onChange={(e) => setSImg(e.target.value)}
                      placeholder="Auto-filled after upload (or paste URL)"
                      className="w-full rounded-xl border border-black/15 py-2.5 pl-10 pr-3.5 text-sm outline-none"
                    />
                  </div>
                  {sImg && <img src={sImg} alt="Preview" className="h-10 w-10 rounded-xl object-cover" />}
                  <button className="rounded-full bg-[#0F1012] px-6 py-2.5 text-xs font-bold text-white">
                    + Add Service
                  </button>
                </div>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-[24px] bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center gap-3.5">
                      <img
                        src={s.image_url || '/images/step-care.jpg'}
                        alt={s.name}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                      <div>
                        <div className="font-bold">{s.name}</div>
                        <div className="tabular-nums text-xs text-[#646B70]">
                          {s.category} · {s.duration_min}m · PKR{' '}
                          {Number(s.price_pkr).toLocaleString('en-PK')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/15 bg-[#F7F8F9] px-3 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-black/5">
                        <Upload className="h-3 w-3" />
                        {uploadingKey === `svc-${s.id}` ? 'Uploading...' : 'Change Image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingKey === `svc-${s.id}`}
                          onChange={async (e) => {
                            const url = await uploadToCloudinary(e.target.files?.[0], `svc-${s.id}`, 'dwa-lahore/services');
                            if (url) {
                              await post(
                                '/api/control/services',
                                { action: 'update_image', id: s.id, image_url: url },
                                `${s.name} image saved to Cloudinary!`
                              );
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        onClick={() => post('/api/control/services', { action: 'delete', id: s.id }, 'Service removed')}
                        className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-bold text-neutral-600 hover:border-red-300 hover:text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: MEDIA & SITE CARDS (Direct Cloudinary Upload) */}
          {tab === 'media' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-white p-5 shadow-sm">
                <div>
                  <div className="text-sm font-extrabold">Automatic Cloudinary Media Manager</div>
                  <p className="mt-1 text-xs text-[#646B70]">
                    Select any image below to upload directly to Cloudinary and update the live site automatically. The Hero 3D tooth artwork stays protected.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    cloudStatus?.configured
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {cloudStatus?.configured
                    ? `Cloudinary Connected (${cloudStatus.cloud_name})`
                    : 'Add Cloudinary Env Vars in Cloudflare'}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[
                  { key: 'img_step_1', label: 'Process Step 1 Card', fallback: '/images/step-book.jpg', folder: 'dwa-lahore/steps' },
                  { key: 'img_step_2', label: 'Process Step 2 Card', fallback: '/images/step-plan.jpg', folder: 'dwa-lahore/steps' },
                  { key: 'img_step_3', label: 'Process Step 3 Card', fallback: '/images/step-care.jpg', folder: 'dwa-lahore/steps' },
                  { key: 'img_smile_1', label: 'Smile Card 1 (Kubra Review)', fallback: '/images/smile-1.jpg', folder: 'dwa-lahore/smiles' },
                  { key: 'img_smile_2', label: 'Smile Card 2 (Gohar Review)', fallback: '/images/smile-2.jpg', folder: 'dwa-lahore/smiles' },
                  { key: 'img_smile_3', label: 'Smile Card 3 (Merub Review)', fallback: '/images/smile-3.jpg', folder: 'dwa-lahore/smiles' },
                  { key: 'img_clinic_branch', label: 'Booking Section Clinic Photo', fallback: '/images/hero-clinic.jpg', folder: 'dwa-lahore/clinic' },
                ].map((slot) => {
                  const currentUrl = siteSettings[slot.key] || slot.fallback;
                  const isCloud = currentUrl.includes('res.cloudinary.com');
                  return (
                    <div key={slot.key} className="overflow-hidden rounded-[24px] bg-white shadow-sm">
                      <img
                        src={currentUrl}
                        alt={slot.label}
                        className="h-44 w-full object-cover"
                      />
                      <div className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold">{slot.label}</div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isCloud ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-100 text-neutral-600'
                            }`}
                          >
                            {isCloud ? 'Cloudinary' : 'Default'}
                          </span>
                        </div>
                        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0F1012] px-4 py-2.5 text-xs font-bold text-white hover:bg-neutral-800">
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingKey === slot.key ? 'Uploading to Cloudinary...' : 'Upload & Replace'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingKey === slot.key}
                            onChange={async (e) => {
                              const url = await uploadToCloudinary(e.target.files?.[0], slot.key, slot.folder);
                              if (url) {
                                await post(
                                  '/api/control/settings',
                                  { settings: { [slot.key]: url } },
                                  `${slot.label} saved to Cloudinary!`
                                );
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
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
                      {p.phone} · Visits: {p.visit_count} · No-shows: {p.no_show_count || 0}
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
                  post('/api/control/settings', { settings: { webhook_url: webhookUrl } }, 'Webhook URL saved!');
                }}
                className="flex flex-col gap-3 rounded-[26px] bg-white p-5 shadow-sm sm:flex-row"
              >
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-whatsapp-or-make-webhook.example/hook"
                  className="flex-1 rounded-xl border border-black/15 px-4 py-2.5 text-sm outline-none"
                />
                <button className="rounded-full bg-[#0F1012] px-6 py-2.5 text-xs font-bold text-white">
                  Save Webhook URL
                </button>
              </form>

              <div className="overflow-hidden rounded-[26px] bg-white shadow-sm">
                <div className="border-b border-black/10 px-5 py-3.5 text-xs font-bold uppercase text-[#646B70]">
                  Live Webhook Delivery Log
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

      {/* ACCEPT & ASSIGN TIME SLOT MODAL */}
      {acceptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between border-b border-black/10 pb-4">
              <div>
                <div className="text-xs font-bold text-[#646B70]">
                  {acceptTarget.branch} · {acceptTarget.token_date}
                </div>
                <h3 className="mt-1 text-xl font-extrabold">
                  Accept {acceptTarget.token_code} — {acceptTarget.patient_name}
                </h3>
              </div>
              <button
                onClick={() => setAcceptTarget(null)}
                className="rounded-full p-1.5 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {/* Live Booked & Free Windows */}
              <div className="rounded-2xl bg-[#F4F5F7] p-4 text-xs">
                <div className="font-bold text-[#0F1012]">
                  Doctor Schedule ({acceptTarget.doctor_name})
                </div>
                {slotsLoading ? (
                  <p className="mt-2 text-[#646B70]">Loading free slots...</p>
                ) : (
                  <>
                    <div className="mt-2 text-[#5A6266]">
                      Clinic Hours: <strong>{slotsData?.hours?.label || '—'}</strong>
                    </div>
                    {slotsData?.booked?.length > 0 && (
                      <div className="mt-3">
                        <div className="font-semibold text-red-700">Already Booked:</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {slotsData.booked.map((b: any) => (
                            <span
                              key={b.token_code}
                              className="rounded-full bg-red-100 px-2.5 py-0.5 font-semibold text-red-800"
                            >
                              {format12h(b.start)}–{format12h(b.end)} ({b.token_code})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="mt-3">
                      <div className="font-semibold text-emerald-800">Free Windows:</div>
                      {slotsData?.free_windows?.length > 0 ? (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {slotsData.free_windows.map((fw: any, idx: number) => (
                            <button
                              type="button"
                              key={idx}
                              onClick={() => setAssignTime(fw.start)}
                              className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-900 hover:bg-emerald-200"
                            >
                              {format12h(fw.start)}–{format12h(fw.end)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1 font-semibold text-red-700">
                          All clinic hours are fully booked on this date!
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <form onSubmit={confirmAccept} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Arrival Time *</label>
                    <input
                      required
                      type="time"
                      value={assignTime}
                      onChange={(e) => setAssignTime(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Est. Duration *</label>
                    <select
                      value={assignDur}
                      onChange={(e) => setAssignDur(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none"
                    >
                      <option value="15">15 mins</option>
                      <option value="30">30 mins</option>
                      <option value="45">45 mins</option>
                      <option value="60">60 mins (1 hr)</option>
                      <option value="90">90 mins</option>
                      <option value="120">120 mins (2 hrs)</option>
                    </select>
                  </div>
                </div>

                {assignError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {assignError}
                  </div>
                )}

                <button className="w-full rounded-full bg-[#0F1012] py-3.5 text-sm font-bold text-white hover:bg-neutral-800">
                  Accept &amp; Assign Time Slot
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
