'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarClock, Eye, EyeOff, LogOut, UserCheck } from 'lucide-react';

export default function MyBookingsPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState<any>(null);
  const [tokens, setTokens] = useState<any[]>([]);
  const [err, setErr] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  async function loadMe() {
    setLoading(true);
    try {
      const r = await fetch('/api/auth/me', { cache: 'no-store' });
      if (r.ok) {
        const d = await r.json();
        setPatient(d.patient);
        setTokens(d.tokens || []);
      } else {
        setPatient(null);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMe();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const body =
      mode === 'login'
        ? { identifier: phone || email, password }
        : { full_name: fullName, phone, email: email || undefined, password };
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr(d.error || 'Authentication failed.');
      return;
    }
    setPassword('');
    loadMe();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setPatient(null);
    setTokens([]);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEF0] text-sm font-semibold">
        Loading account...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0F1012] p-4 text-white">
        <div className="w-full max-w-md rounded-[32px] border border-white/10 bg-[#17191C] p-8 shadow-2xl sm:p-10">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Website
          </Link>

          <h1 className="mt-5 text-2xl font-extrabold">Patient Account</h1>
          <p className="mt-1 text-xs text-neutral-400">
            View your live tokens, assigned times, and past visits.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-full bg-[#0F1012] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErr('');
              }}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === 'login' ? 'bg-white text-[#0F1012]' : 'text-neutral-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErr('');
              }}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === 'register' ? 'bg-white text-[#0F1012]' : 'text-neutral-400'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-white/15 bg-[#0F1012] px-4 py-3 text-sm text-white outline-none focus:border-white"
              />
            )}
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={mode === 'login' ? 'Phone or Email' : 'WhatsApp / Phone (03XX...)'}
              className="w-full rounded-xl border border-white/15 bg-[#0F1012] px-4 py-3 text-sm text-white outline-none focus:border-white"
            />
            {mode === 'register' && (
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className="w-full rounded-xl border border-white/15 bg-[#0F1012] px-4 py-3 text-sm text-white outline-none focus:border-white"
              />
            )}
            <div className="relative">
              <input
                required
                type={showPw ? 'text' : 'password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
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

            {err && (
              <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
                {err}
              </div>
            )}

            <button className="w-full rounded-full bg-white py-3.5 text-sm font-bold text-[#0F1012] transition hover:bg-neutral-200">
              {mode === 'login' ? 'Sign In' : 'Create Patient Account'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECEEF0] px-4 py-8 text-[#0F1012] sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-[#0F1012] p-7 text-white">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0F1012]">
              <UserCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold">{patient.full_name}</h1>
              <p className="text-xs text-neutral-400">
                {patient.phone} {patient.email ? `· ${patient.email}` : ''}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Link
              href="/#book-online"
              className="rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#0F1012]"
            >
              Book Token
            </Link>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2.5 text-xs font-bold text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="rounded-[28px] bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-extrabold">Your Token &amp; Visit History</h2>
          {tokens.length === 0 ? (
            <p className="mt-4 text-sm text-[#646B70]">No tokens booked yet.</p>
          ) : (
            <div className="mt-5 space-y-3">
              {tokens.map((t) => (
                <div
                  key={t.token_code}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/10 p-4"
                >
                  <div>
                    <div className="tabular-nums text-base font-extrabold">{t.token_code}</div>
                    <div className="mt-0.5 text-xs text-[#646B70]">
                      {t.token_date} · {t.branch} · {t.doctor_name}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {t.assigned_time && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-3 py-1 text-xs font-bold">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {t.assigned_time}
                      </span>
                    )}
                    <span className="rounded-full bg-[#0F1012] px-3 py-1 text-[11px] font-bold capitalize text-white">
                      {String(t.status).replace('_', ' ')}
                    </span>
                    <Link
                      href={`/track?q=${encodeURIComponent(t.token_code)}`}
                      className="rounded-full border border-black/20 px-3 py-1 text-xs font-bold"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
