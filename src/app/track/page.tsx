'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Search,
  Stethoscope,
  Users,
} from 'lucide-react';

interface TrackedToken {
  token_code: string;
  token_date: string;
  patient_name: string;
  doctor_name: string;
  service_name: string;
  branch: string;
  source: string;
  status: string;
  ahead_count: number;
  now_serving: string | null;
  estimated_wait_min: number;
  assigned_time: string;
  estimated_end_time: string;
  duration_min: number;
  accepted_at: string;
}

function format12h(hhmm?: string) {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

function TrackContent() {
  const params = useSearchParams();
  const initialQ = params.get('q') || '';
  const [q, setQ] = useState(initialQ);
  const [activeQuery, setActiveQuery] = useState(initialQ);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState<TrackedToken | null>(null);

  const fetchToken = useCallback(async (query: string, silent = false) => {
    const clean = query.trim();
    if (!clean) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/tokens/track?q=${encodeURIComponent(clean)}`, {
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.found) {
        if (!silent) {
          setToken(null);
          setError(data?.message || data?.error || 'No matching token found.');
        }
        return;
      }
      setToken(data.token);
    } catch {
      if (!silent) setError('Could not check live token status right now.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Load initial query from URL
  useEffect(() => {
    if (initialQ) {
      setActiveQuery(initialQ);
      fetchToken(initialQ);
    }
  }, [initialQ, fetchToken]);

  // Live auto-sync (BroadcastChannel instant + 3s background sync + tab focus)
  useEffect(() => {
    if (!activeQuery) return;
    const sync = () => fetchToken(activeQuery, true);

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
  }, [activeQuery, fetchToken]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActiveQuery(q.trim());
    fetchToken(q.trim());
  }

  const statusLabel = (t: TrackedToken) => {
    if (t.status === 'in_chair') return { text: 'NOW IN CHAIR', cls: 'bg-[#E3F574] text-[#0F1012]' };
    if (t.status === 'completed') return { text: 'COMPLETED', cls: 'bg-white/20 text-white' };
    if (t.status === 'no_show') return { text: 'NO SHOW', cls: 'bg-red-500/20 text-red-200' };
    if (t.status === 'cancelled') return { text: 'CANCELLED', cls: 'bg-red-500/20 text-red-200' };
    if (t.accepted_at && t.assigned_time) return { text: 'ACCEPTED & SCHEDULED', cls: 'bg-white text-[#0F1012]' };
    return { text: 'WAITING FOR ACCEPTANCE', cls: 'bg-white/15 text-white' };
  };

  const badge = token ? statusLabel(token) : null;

  return (
    <div className="min-h-screen bg-[#ECEEF0] px-4 py-6 text-[#0F1012] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold shadow-sm transition hover:bg-neutral-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Website
          </Link>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#0F1012] px-3.5 py-1.5 text-[11px] font-bold text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#E3F574]" />
            Live Sync Active
          </div>
        </div>

        {/* Search card */}
        <div className="rounded-[32px] bg-[#0F1012] p-7 text-white shadow-xl sm:p-10">
          <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Dental Works &amp; Aesthetics Lahore
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Track Your Live Token
          </h1>
          <p className="mt-2 text-sm text-neutral-300">
            Enter your token code (e.g. <strong>DL 25-12-001</strong>) or registered phone number
            for live queue position and assigned arrival time.
          </p>

          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                required
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="DL 25-12-001 or 03001234567"
                className="w-full rounded-full border border-white/15 bg-white/10 py-3.5 pl-11 pr-4 text-sm text-white placeholder:text-neutral-400 outline-none focus:border-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-white px-7 py-3.5 text-sm font-bold text-[#0F1012] transition hover:bg-neutral-200 disabled:opacity-60"
            >
              {loading ? 'Checking...' : 'Track Live'}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Live Boarding-Pass Ticket Result */}
        {token && badge && (
          <div className="overflow-hidden rounded-[32px] bg-white shadow-xl">
            <div className="bg-[#0F1012] p-7 text-white sm:p-9">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={`rounded-full px-3.5 py-1 text-[11px] font-extrabold ${badge.cls}`}>
                  {badge.text}
                </span>
                <span className="text-xs font-semibold text-neutral-400">{token.token_date}</span>
              </div>

              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs text-neutral-400">Your Token Number</div>
                  <div className="tabular-nums mt-1 text-4xl font-extrabold tracking-wider sm:text-5xl">
                    {token.token_code}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-xs text-neutral-400">Branch</div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold">
                    <MapPin className="h-4 w-4 text-[#E3F574]" />
                    {token.branch}
                  </div>
                </div>
              </div>
            </div>

            {/* Assigned Arrival Time Highlight */}
            {token.assigned_time ? (
              <div className="border-b border-black/10 bg-[#F7F8F9] p-6 sm:px-9">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F1012] text-white">
                      <CalendarClock className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#646B70]">
                        Assigned Arrival Time
                      </div>
                      <div className="tabular-nums text-xl font-extrabold text-[#0F1012]">
                        {format12h(token.assigned_time)}
                        {token.estimated_end_time ? ` – ${format12h(token.estimated_end_time)}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1012] px-3.5 py-1.5 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#E3F574]" />
                    {token.duration_min} mins reserved
                  </span>
                </div>
              </div>
            ) : (
              <div className="border-b border-black/10 bg-[#F7F8F9] p-5 text-xs font-medium text-[#5A6266] sm:px-9">
                Reception will assign your exact arrival time shortly after reviewing today&apos;s
                schedule. This screen updates automatically.
              </div>
            )}

            {/* Live Metrics */}
            <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-9">
              <div className="rounded-2xl border border-black/10 p-4">
                <div className="flex items-center gap-1.5 text-xs text-[#646B70]">
                  <Clock className="h-3.5 w-3.5" />
                  Now Serving
                </div>
                <div className="tabular-nums mt-1.5 text-xl font-extrabold">
                  {token.now_serving || '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-black/10 p-4">
                <div className="flex items-center gap-1.5 text-xs text-[#646B70]">
                  <Users className="h-3.5 w-3.5" />
                  Ahead of You
                </div>
                <div className="tabular-nums mt-1.5 text-xl font-extrabold">
                  {token.ahead_count} {token.ahead_count === 1 ? 'patient' : 'patients'}
                </div>
              </div>
              <div className="rounded-2xl border border-black/10 p-4">
                <div className="flex items-center gap-1.5 text-xs text-[#646B70]">
                  <Stethoscope className="h-3.5 w-3.5" />
                  Est. Queue Wait
                </div>
                <div className="tabular-nums mt-1.5 text-xl font-extrabold">
                  {token.status === 'in_chair'
                    ? 'Your Turn!'
                    : token.status === 'completed'
                    ? 'Done'
                    : `~${token.estimated_wait_min} mins`}
                </div>
              </div>
            </div>

            {/* Details */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/10 px-6 py-5 text-sm sm:px-9">
              <div>
                <span className="text-[#646B70]">Patient:</span>{' '}
                <strong>{token.patient_name}</strong> ·{' '}
                <span className="text-[#646B70]">Doctor:</span>{' '}
                <strong>{token.doctor_name}</strong>
              </div>
              <a
                href={`https://wa.me/923249400054?text=${encodeURIComponent(
                  `Hi DWA Lahore, checking live status for token ${token.token_code} (${token.branch}).`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#0F1012] px-5 py-2.5 text-xs font-bold text-white"
              >
                <Phone className="h-3.5 w-3.5" />
                WhatsApp Clinic
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#ECEEF0] p-10 text-center text-sm">Loading live tracker...</div>}>
      <TrackContent />
    </Suspense>
  );
}
