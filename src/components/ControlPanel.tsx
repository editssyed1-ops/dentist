'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getOfflineOutbox,
  saveOfflineWalkIn,
  removeOfflineWalkIn,
  type OfflineWalkInItem,
} from '@/lib/offlineQueue';
import {
  KeyRound,
  Wifi,
  WifiOff,
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  Clock,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Printer,
  CalendarOff,
  Coffee,
  Receipt,
  Repeat,
  Search,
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

type Tab = 'queue' | 'walk_in' | 'history' | 'closures' | 'breaks' | 'policies' | 'doctors' | 'services' | 'media' | 'staff' | 'patients' | 'settings';
type BranchFilter = 'All' | 'DHA Phase 5' | 'Model Town';

function format12h(hhmm?: string) {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

export function ControlPanel({ lockedBranch }: { lockedBranch?: 'DHA Phase 5' | 'Model Town' }) {
  const isBranchLocked = Boolean(lockedBranch);
  const currentScope: 'owner' | 'control1' | 'control2' =
    lockedBranch === 'DHA Phase 5' ? 'control1' : lockedBranch === 'Model Town' ? 'control2' : 'owner';

  const broadcastAuthRevoke = useCallback((targetScope: 'owner' | 'control1' | 'control2') => {
    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel('dwa-auth-events');
        bc.postMessage({ type: 'revoke', scope: targetScope, ts: Date.now() });
        bc.close();
      }
      localStorage.setItem('dwa_auth_revoke', JSON.stringify({ scope: targetScope, ts: Date.now() }));
    } catch {}
  }, []);

  const authHeaders = useCallback(
    (extra: Record<string, string> = {}) => ({
      'X-Control-Scope': currentScope,
      ...extra,
    }),
    [currentScope]
  );
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [offlineItems, setOfflineItems] = useState<OfflineWalkInItem[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [offlineSavedCode, setOfflineSavedCode] = useState('');
  const [ownerOtpEmail, setOwnerOtpEmail] = useState('');
  const [c1Id, setC1Id] = useState('');
  const [c1Pw, setC1Pw] = useState('');
  const [c1Email, setC1Email] = useState('');
  const [c1HasPw, setC1HasPw] = useState(false);
  const [c2Id, setC2Id] = useState('');
  const [c2Pw, setC2Pw] = useState('');
  const [c2Email, setC2Email] = useState('');
  const [c2HasPw, setC2HasPw] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>(lockedBranch ? 'queue' : 'doctors');
  const getPktToday = () => new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const addPktDays = (ds: string, days: number) => {
    const d = new Date(`${ds}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const [branchFilter, setBranchFilter] = useState<BranchFilter>(lockedBranch || 'All');
  const [queueDate, setQueueDate] = useState<string>(() => getPktToday());
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  const [tokens, setTokens] = useState<any[]>([]);
  const [lateTokens, setLateTokens] = useState<any[]>([]);
  const [upcomingTokens, setUpcomingTokens] = useState<any[]>([]);
  const queueInFlightRef = useRef(false);
  const [allTokens, setAllTokens] = useState<any[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [viewTarget, setViewTarget] = useState<any>(null);
  const [billFee, setBillFee] = useState('0');
  const [billPaid, setBillPaid] = useState('0');
  const [billMethod, setBillMethod] = useState('Cash');
  const [billSaving, setBillSaving] = useState(false);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [siteSettings, setSiteSettings] = useState<Record<string, string>>({});
  const [cloudStatus, setCloudStatus] = useState<{ configured: boolean; cloud_name: string | null } | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string>('');
  const [closures, setClosures] = useState<any[]>([]);
  const [dailyBreaks, setDailyBreaks] = useState<any[]>([]);
  const [extraBreaks, setExtraBreaks] = useState<any[]>([]);
  const [validityDays, setValidityDays] = useState('3');
  const [clBranch, setClBranch] = useState('All Branches');
  const [clReason, setClReason] = useState('');
  const [clStartDate, setClStartDate] = useState('');
  const [clStartTime, setClStartTime] = useState('09:00');
  const [clEndDate, setClEndDate] = useState('');
  const [clEndTime, setClEndTime] = useState('21:00');
  const [dbBranch, setDbBranch] = useState<string>(lockedBranch || 'DHA Phase 5');
  const [dbDoc, setDbDoc] = useState('all');
  const [dbStart, setDbStart] = useState('13:30');
  const [dbEnd, setDbEnd] = useState('14:30');
  const [dbLabel, setDbLabel] = useState('Lunch & Prayer Break');
  const [ebDate, setEbDate] = useState('');
  const [ebBranch, setEbBranch] = useState<string>(lockedBranch || 'DHA Phase 5');
  const [ebDoc, setEbDoc] = useState('all');
  const [ebStart, setEbStart] = useState('15:00');
  const [ebEnd, setEbEnd] = useState('16:00');
  const [ebLabel, setEbLabel] = useState('Extra Break');
  const [reslotCode, setReslotCode] = useState('');
  const [reslotMode, setReslotMode] = useState<'next_free' | 'custom_insert'>('next_free');
  const [reslotDate, setReslotDate] = useState(() => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10));
  const [reslotTime, setReslotTime] = useState('18:30');
  const [reslotDur, setReslotDur] = useState('30');
  const [reslotAllowExpired, setReslotAllowExpired] = useState(false);
  const [reslotMsg, setReslotMsg] = useState<{ text: string; type: 'ok' | 'warn' | 'err' } | null>(null);
  const [breakReport, setBreakReport] = useState('');

  // Accept & Assign Time Modal state
  const [acceptTarget, setAcceptTarget] = useState<any>(null);
  const [slotsData, setSlotsData] = useState<any>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [assignTime, setAssignTime] = useState('16:00');
  const [assignDur, setAssignDur] = useState('30');
  const [assignError, setAssignError] = useState('');
  const [autoShiftOnConflict, setAutoShiftOnConflict] = useState(true);
  const [suggestedSlot, setSuggestedSlot] = useState<string | null>(null);

  // Walk-In form
  const [wiName, setWiName] = useState('');
  const [wiPhone, setWiPhone] = useState('');
  const [wiBranch, setWiBranch] = useState<string>(lockedBranch || 'DHA Phase 5');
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

  const forceSignOut = useCallback((reason?: string) => {
    setAuthed(false);
    setPw('');
    setTokens([]);
    setLateTokens([]);
    setUpcomingTokens([]);
    setAllTokens([]);
    setPatients([]);
    setWebhooks([]);
    setClosures([]);
    setDailyBreaks([]);
    setExtraBreaks([]);
    if (reason) setErr(reason);
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qUrl =
          branchFilter === 'All'
            ? `/api/control/queue?date=${encodeURIComponent(queueDate)}`
            : `/api/control/queue?date=${encodeURIComponent(queueDate)}&branch=${encodeURIComponent(branchFilter)}`;
        const histUrl =
          branchFilter === 'All'
            ? '/api/control/queue?all=1'
            : `/api/control/queue?all=1&branch=${encodeURIComponent(branchFilter)}`;
        const hdrs = authHeaders();
        const isOwner = currentScope === 'owner';
        const reqs = await Promise.all([
          fetch(qUrl, { cache: 'no-store', headers: hdrs }),
          fetch(histUrl, { cache: 'no-store', headers: hdrs }),
          fetch('/api/control/doctors', { cache: 'no-store', headers: hdrs }),
          fetch('/api/control/services', { cache: 'no-store', headers: hdrs }),
          fetch('/api/control/patients', { cache: 'no-store', headers: hdrs }),
          fetch('/api/control/settings', { cache: 'no-store', headers: hdrs }),
          isOwner ? fetch('/api/control/upload', { cache: 'no-store', headers: hdrs }) : Promise.resolve(null),
          fetch('/api/control/operations', { cache: 'no-store', headers: hdrs }),
        ]);
        // If ANY endpoint returns 401 (password/ID changed or session revoked), force immediate logout & wipe UI state!
        if (reqs.some((r) => r && r.status === 401)) {
          forceSignOut('Your session ended (ID or password was changed, or you were signed out). Please log in again.');
          return;
        }
        const [q, qAll, d, s, p, st, cl, ops] = await Promise.all([
          reqs[0].json().catch(() => ({})),
          reqs[1].json().catch(() => ({})),
          reqs[2].json().catch(() => ({})),
          reqs[3].json().catch(() => ({})),
          reqs[4].json().catch(() => ({})),
          reqs[5].json().catch(() => ({})),
          reqs[6] && reqs[6].ok ? reqs[6].json().catch(() => null) : Promise.resolve(null),
          reqs[7].ok ? reqs[7].json().catch(() => null) : Promise.resolve(null),
        ]);
        setTokens(q.tokens || []);
        setLateTokens(q.late_tokens || []);
        setUpcomingTokens(q.upcoming_tokens || []);
        setAllTokens(qAll.tokens || []);
        setDoctors(d.doctors || []);
        setServices(s.services || []);
        setPatients(p.patients || []);
        setWebhooks(st.webhook_events || []);
        setWebhookUrl(st.settings?.webhook_url || '');
        if (st.settings && typeof st.settings === 'object') setSiteSettings(st.settings);
        if (cl) setCloudStatus(cl);
        if (ops) {
          setClosures(ops.closures || []);
          setDailyBreaks(ops.daily_breaks || []);
          setExtraBreaks(ops.extra_breaks || []);
          setValidityDays(String(ops.token_validity_days || 3));
          if (!clStartDate && ops.today) {
            setClStartDate(ops.today);
            setClEndDate(ops.today);
            setEbDate(ops.today);
          }
        }
        if (!wiDoc && d.doctors?.[0]) setWiDoc(String(d.doctors[0].id));
        if (!wiSvc && s.services?.[0]) setWiSvc(String(s.services[0].id));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [branchFilter, queueDate, wiDoc, wiSvc, currentScope, authHeaders, forceSignOut]
  );

  // Check strictly scoped session (Owner login NEVER unlocks /control1 or /control2!)
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/control/me?scope=${encodeURIComponent(currentScope)}`, {
      cache: 'no-store',
      headers: authHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (d?.authenticated && d.scope === currentScope) {
          if (currentScope === 'owner' && d.role === 'owner') setAuthed(true);
          else if (currentScope !== 'owner' && d.role === 'reception' && d.branch === lockedBranch) setAuthed(true);
          else setAuthed(false);
        } else {
          setAuthed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthed(false);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => { cancelled = true; };
  }, [currentScope, lockedBranch, authHeaders]);

  // Listen for instant logout / credential-change revocations from other tabs in the same browser
  useEffect(() => {
    const handleRevoke = (targetScope: string) => {
      if (targetScope === currentScope) {
        forceSignOut('Your ID or password was updated by the Owner. Please sign in again.');
      }
    };
    let bc: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('dwa-auth-events');
      bc.onmessage = (e) => {
        if (e?.data?.type === 'revoke' && e?.data?.scope) handleRevoke(e.data.scope);
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dwa_auth_revoke' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed?.scope) handleRevoke(parsed.scope);
        } catch {}
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible' && authed) {
        fetch(`/api/control/me?scope=${encodeURIComponent(currentScope)}`, {
          cache: 'no-store',
          headers: authHeaders(),
        })
          .then((r) => {
            if (r.status === 401) {
              forceSignOut('Your session ended (ID or password changed). Please sign in again.');
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      bc?.close();
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [currentScope, authed, authHeaders, forceSignOut]);

  // Load whenever authed or branch filter changes
  useEffect(() => {
    if (authed) loadAll();
  }, [authed, branchFilter, queueDate, loadAll]);

  // Ultra-fast 1-second live queue sync (single lightweight D1 call, in-flight locked, cache-busted)
  const loadQueueFast = useCallback(async () => {
    if (queueInFlightRef.current) return;
    queueInFlightRef.current = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const qUrl =
        branchFilter === 'All'
          ? `/api/control/queue?fast=1&date=${encodeURIComponent(queueDate)}&_t=${Date.now()}`
          : `/api/control/queue?fast=1&date=${encodeURIComponent(queueDate)}&branch=${encodeURIComponent(branchFilter)}&_t=${Date.now()}`;
      const r = await fetch(qUrl, {
        cache: 'no-store',
        headers: authHeaders({ 'Cache-Control': 'no-cache', Pragma: 'no-cache' }),
        signal: controller.signal,
      });
      if (r.status === 401) {
        forceSignOut('Your session ended (ID or password was changed, or you were signed out). Please log in again.');
        return;
      }
      if (!r.ok) return;
      const q = await r.json().catch(() => null);
      if (q) {
        setTokens(q.tokens || []);
        setLateTokens(q.late_tokens || []);
        setUpcomingTokens(q.upcoming_tokens || []);
      }
    } catch {
      // ignore transient abort/network hiccup; next 1s tick retries immediately
    } finally {
      window.clearTimeout(timer);
      queueInFlightRef.current = false;
    }
  }, [branchFilter, queueDate, authHeaders, forceSignOut]);

  // Real-time auto-sync (BroadcastChannel instant + 1s lightweight queue sync + 15s full sync)
  useEffect(() => {
    if (!authed) return;
    const fastSync = () => {
      if (document.visibilityState === 'visible') loadQueueFast();
    };
    const fullSync = () => {
      if (document.visibilityState === 'visible') loadAll(true);
    };

    let ch: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel('dwa-live-queue');
      ch.onmessage = () => {
        loadQueueFast();
        loadAll(true);
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dwa_queue_ping') {
        loadQueueFast();
        loadAll(true);
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', fullSync);
    window.addEventListener('online', fullSync);
    const fastIv = window.setInterval(fastSync, 1000);
    const fullIv = window.setInterval(fullSync, 15000);

    return () => {
      ch?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', fullSync);
      window.removeEventListener('online', fullSync);
      window.clearInterval(fastIv);
      window.clearInterval(fullIv);
    };
  }, [authed, loadQueueFast, loadAll]);

  const refreshOfflineOutbox = useCallback(async () => {
    const items = await getOfflineOutbox();
    const filtered = lockedBranch ? items.filter((x) => x.branch === lockedBranch) : items;
    setOfflineItems(filtered);
    return filtered;
  }, [lockedBranch]);

  const syncOfflineOutbox = useCallback(async () => {
    if (syncingOffline) return;
    const pending = await getOfflineOutbox();
    const targets = lockedBranch ? pending.filter((x) => x.branch === lockedBranch) : pending;
    if (targets.length === 0) return;
    setSyncingOffline(true);
    let syncedCount = 0;
    try {
      for (const item of targets) {
        const res = await fetch('/api/control/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'walk_in',
            client_uuid: item.client_uuid,
            name: item.name,
            phone: item.phone,
            branch: item.branch,
            doctor_id: item.doctor_id,
            service_id: item.service_id,
            notes: `${item.notes ? item.notes + ' · ' : ''}[Offline: ${item.offline_code}]`,
            token_date: item.token_date,
          }),
        });
        if (res.ok) {
          await removeOfflineWalkIn(item.client_uuid);
          syncedCount++;
        }
      }
      if (syncedCount > 0) {
        notify(`Synced ${syncedCount} offline walk-in token(s) to database!`);
        broadcastSync();
        loadAll(true);
      }
    } catch {
      // Still offline; auto-retries when internet reconnects
    } finally {
      setSyncingOffline(false);
      refreshOfflineOutbox();
    }
  }, [lockedBranch, syncingOffline, loadAll, notify, broadcastSync, refreshOfflineOutbox]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    refreshOfflineOutbox();
    const onOnline = () => {
      setIsOnline(true);
      if (authed) syncOfflineOutbox();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [authed, refreshOfflineOutbox, syncOfflineOutbox]);

  useEffect(() => {
    if (!authed || lockedBranch) return;
    fetch('/api/control/staff?scope=owner', { cache: 'no-store', headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setOwnerOtpEmail(d.owner_otp_email || '');
        if (d.control1) {
          setC1Id(d.control1.username || '');
          setC1Email(d.control1.otp_email || '');
          setC1HasPw(Boolean(d.control1.has_password));
        }
        if (d.control2) {
          setC2Id(d.control2.username || '');
          setC2Email(d.control2.otp_email || '');
          setC2HasPw(Boolean(d.control2.has_password));
        }
      })
      .catch(() => {});
  }, [authed, lockedBranch]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const r = await fetch('/api/control/login', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        scope: currentScope,
        username: lockedBranch ? loginId.trim() : undefined,
        password: pw,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr(d.error || 'Sign-in failed. Please check your credentials and try again.');
      return;
    }
    setAuthed(true);
    setPw('');
  }

  async function logout() {
    await fetch(`/api/control/logout?scope=${encodeURIComponent(currentScope)}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ scope: currentScope }),
    }).catch(() => {});
    forceSignOut();
  }

  async function post(url: string, body: any, successMsg?: string) {
    const r = await fetch(url, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) {
      forceSignOut(d.error || 'Your session ended. Please sign in again.');
      return { ok: false, data: d };
    }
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
      setSuggestedSlot(null);
      const qs = new URLSearchParams({
        date: tok.token_date,
        branch: tok.branch,
        doctor_id: String(tok.doctor_id || ''),
        exclude_id: String(tok.id || ''),
      });
      const r = await fetch(`/api/control/slots?${qs.toString()}`, { cache: 'no-store' });
      const d = await r.json().catch(() => null);
      setSlotsData(d);
      if (!tok.assigned_time) {
        if (d?.suggested_start) setAssignTime(d.suggested_start);
        else if (d?.free_windows?.[0]?.start) setAssignTime(d.free_windows[0].start);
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
        auto_shift: autoShiftOnConflict,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setAssignError(d.error || 'Could not assign time slot.');
      setSuggestedSlot(d.suggested_time || null);
      return;
    }
    setSuggestedSlot(null);
    setAcceptTarget(null);
    broadcastSync();
    await loadAll(true);
    notify(
      d.auto_shifted
        ? `${d.token_code} auto-shifted past break to ${format12h(d.assigned_time)} (${d.duration_min} mins)!`
        : `${d.token_code} scheduled for ${format12h(d.assigned_time)} (${d.duration_min} mins)`
    );
  }

  function openViewModal(tok: any) {
    setViewTarget(tok);
    const defaultFee = Number(tok.fee_pkr || 0) > 0 ? Number(tok.fee_pkr) : Number(tok.service_price_pkr || 0);
    setBillFee(String(defaultFee));
    setBillPaid(String(Number(tok.paid_amount_pkr || 0)));
    setBillMethod(tok.payment_method || 'Cash');
  }

  async function saveBilling(e: React.FormEvent) {
    e.preventDefault();
    if (!viewTarget) return;
    setBillSaving(true);
    try {
      const res = await post(
        '/api/control/queue',
        {
          action: 'update_billing',
          id: viewTarget.id,
          fee_pkr: Number(billFee) || 0,
          paid_amount_pkr: Number(billPaid) || 0,
          payment_method: billMethod,
        },
        `Billing saved for ${viewTarget.token_code}!`
      );
      if (res.ok) {
        setViewTarget({
          ...viewTarget,
          fee_pkr: res.data.fee_pkr,
          paid_amount_pkr: res.data.paid_amount_pkr,
          payment_status: res.data.payment_status,
          payment_method: res.data.payment_method,
        });
      }
    } finally {
      setBillSaving(false);
    }
  }

  function formatEndTime(startHHMM: string, durStr: string) {
    if (!startHHMM || !startHHMM.includes(':')) return '';
    const [h, m] = startHHMM.split(':').map(Number);
    const tot = h * 60 + m + (Number(durStr) || 30);
    const eh = String(Math.floor(tot / 60) % 24).padStart(2, '0');
    const em = String(tot % 60).padStart(2, '0');
    return format12h(`${eh}:${em}`);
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
              <h1 className="text-xl font-extrabold">{lockedBranch ? (lockedBranch === 'DHA Phase 5' ? 'DHA Reception Desk' : 'Model Town Reception') : 'DWA Owner Control'}</h1>
              <p className="text-xs text-neutral-400">Live Queue &amp; Time Slot Admin Panel</p>
            </div>
          </div>

          <form onSubmit={login} className="mt-8 space-y-4">
            {lockedBranch && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-300">
                  {lockedBranch === 'DHA Phase 5' ? 'DHA Reception ID' : 'Model Town Reception ID'}
                </label>
                <input
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={lockedBranch === 'DHA Phase 5' ? 'e.g. dha_desk' : 'e.g. modeltown_desk'}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-semibold text-white placeholder-neutral-400 outline-none focus:border-[#E3F574]"
                />
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-300">
                {lockedBranch ? 'Reception Password' : 'Owner Admin Password'}
              </label>
              <div className="relative">
                <input
                  required
                  type={showPw ? 'text' : 'password'}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Enter owner password"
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
            your owner credentials.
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

  const allNavItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'queue', label: 'Live Queue', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'walk_in', label: 'Walk-In Desk', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'history', label: 'Past Patients', icon: <History className="h-4 w-4" /> },
    { id: 'closures', label: 'Closures & Notice', icon: <CalendarOff className="h-4 w-4" /> },
    { id: 'breaks', label: 'Breaks & Slots', icon: <Coffee className="h-4 w-4" /> },
    { id: 'policies', label: 'Token Rules', icon: <Repeat className="h-4 w-4" /> },
    { id: 'doctors', label: 'Doctors', icon: <Stethoscope className="h-4 w-4" /> },
    { id: 'services', label: 'Services', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'media', label: 'Media & Cards', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'staff', label: 'Staff & Passwords', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Webhooks', icon: <Webhook className="h-4 w-4" /> },
  ];
  const branchOnlyTabs: Tab[] = ['queue', 'walk_in', 'history', 'closures', 'breaks', 'policies', 'patients'];
  const ownerOnlyTabs: Tab[] = ['doctors', 'services', 'media', 'staff', 'settings'];
  const navItems = isBranchLocked
    ? allNavItems.filter((n) => branchOnlyTabs.includes(n.id))
    : allNavItems.filter((n) => ownerOnlyTabs.includes(n.id));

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
                  <div className="text-sm font-extrabold">{lockedBranch ? (lockedBranch === 'DHA Phase 5' ? 'DHA Reception' : 'Model Town Desk') : 'Owner Control'}</div>
                  <div className={`flex items-center gap-1.5 text-[11px] ${isOnline ? 'text-[#E3F574]' : 'text-amber-300'}`}>
                    {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    {isOnline ? 'Online' : 'Offline Mode'}{offlineItems.length > 0 ? ` · ${offlineItems.length} Pending` : ''}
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
                  : tab === 'history'
                  ? 'Past Patients & Billing'
                  : tab === 'closures'
                  ? 'Clinic Closures & Banner'
                  : tab === 'breaks'
                  ? 'Doctor Breaks & Auto-Reschedule'
                  : tab === 'policies'
                  ? 'Token Validity & Late-Comers'
                  : tab === 'media'
                  ? 'Media & Site Cards'
                  : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isBranchLocked && (
                <>
                  <a href="/control1" className="rounded-full border border-black/15 px-3 py-1.5 text-[11px] font-bold text-[#0F1012] hover:bg-neutral-100">
                    /control1 (DHA)
                  </a>
                  <a href="/control2" className="rounded-full border border-black/15 px-3 py-1.5 text-[11px] font-bold text-[#0F1012] hover:bg-neutral-100">
                    /control2 (Model Town)
                  </a>
                </>
              )}
              {(!isBranchLocked ? (['All', 'DHA Phase 5', 'Model Town'] as BranchFilter[]) : ([lockedBranch!] as BranchFilter[])).map((b) => (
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
                {inChair ? `${inChair.patient_name} · ${inChair.branch}${inChair.estimated_end_time ? ` (until ${format12h(inChair.estimated_end_time)})` : ''}` : 'Ready to call next'}
              </div>
              {inChair && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/control/queue', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'extend_chair', id: inChair.id, extra_min: 15 }),
                      });
                      const d = await r.json().catch(() => ({}));
                      notify(d.message || d.error || 'Extended!');
                      broadcastSync();
                      loadAll(true);
                    }}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-[#E3F574] transition hover:bg-white/25"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/control/queue', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'extend_chair', id: inChair.id, extra_min: 30 }),
                      });
                      const d = await r.json().catch(() => ({}));
                      notify(d.message || d.error || 'Extended!');
                      broadcastSync();
                      loadAll(true);
                    }}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-[#E3F574] transition hover:bg-white/25"
                  >
                    +30m
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      post('/api/control/queue', { action: 'status', id: inChair.id, status: 'completed' }, `${inChair.token_code} completed!`)
                    }
                    className="rounded-full bg-[#E3F574] px-2.5 py-1 text-[10px] font-extrabold text-[#0F1012]"
                  >
                    Done
                  </button>
                </div>
              )}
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

          {/* TAB: LIVE QUEUE (Today Only — Clean Fixed Columns + View Invoice) */}
          {tab === 'queue' && (
            <div className="overflow-hidden rounded-[26px] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-[#FAFAFB] px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#0F1012]">
                    Queue Date:
                  </span>
                  <input
                    type="date"
                    min={getPktToday()}
                    value={queueDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) setQueueDate(val);
                    }}
                    className="rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs font-bold text-[#0F1012] outline-none focus:border-[#0F1012]"
                  />
                  <button
                    type="button"
                    onClick={() => setQueueDate(getPktToday())}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                      queueDate === getPktToday()
                        ? 'bg-[#0F1012] text-white'
                        : 'border border-black/15 bg-white text-[#0F1012] hover:bg-neutral-100'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueDate(addPktDays(getPktToday(), 1))}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                      queueDate === addPktDays(getPktToday(), 1)
                        ? 'bg-[#0F1012] text-white'
                        : 'border border-black/15 bg-white text-[#0F1012] hover:bg-neutral-100'
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
                <span className="rounded-full bg-[#E3F574] px-3 py-1 text-[11px] font-extrabold text-[#0F1012]">
                  {queueDate === getPktToday() ? `Showing Today (${queueDate})` : `Viewing Future Date: ${queueDate}`}
                </span>
              </div>
          {upcomingTokens.length > 0 && (
            <div className="mb-5 rounded-[24px] border border-[#0F1012]/10 bg-[#F7FCE0] p-4 shadow-sm">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F1012]">
                  Upcoming Advance Bookings ({upcomingTokens.length})
                </div>
                <span className="text-[11px] font-semibold text-[#4B5357]">
                  Booked for tomorrow / future dates
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingTokens.slice(0, 9).map((ut: any) => (
                  <button
                    type="button"
                    key={ut.id}
                    onClick={() => setQueueDate(ut.token_date)}
                    className="flex w-full items-center justify-between rounded-xl border border-black/10 bg-white px-3 py-2 text-left text-xs transition hover:border-[#0F1012] hover:bg-neutral-50"
                  >
                    <div>
                      <div className="font-extrabold text-[#0F1012]">{ut.token_code}</div>
                      <div className="text-[11px] text-[#5A6266]">{ut.patient_name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#0F1012]">{ut.token_date}</div>
                      <div className="text-[10px] font-semibold text-[#646B70]">{ut.branch}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] table-fixed text-left text-sm">
                  <thead className="border-b border-black/10 bg-[#F7F8F9] text-[11px] font-bold uppercase tracking-wide text-[#646B70]">
                    <tr>
                      <th className="w-[15%] px-5 py-3.5">Token</th>
                      <th className="w-[19%] px-4 py-3.5">Patient</th>
                      <th className="w-[18%] px-4 py-3.5">Doctor</th>
                      <th className="w-[15%] px-4 py-3.5">Time Assigned</th>
                      <th className="w-[11%] px-4 py-3.5">Status</th>
                      <th className="w-[22%] px-5 py-3.5 text-right">Actions</th>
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
                      (() => {
                        const nextCallableByBranch: Record<string, number> = {};
                        const waitingSorted = [...tokens]
                          .filter((x) => x.status === 'waiting')
                          .sort((a, b) => {
                            const ta = a.assigned_time || '99:99';
                            const tb = b.assigned_time || '99:99';
                            if (ta !== tb) return ta < tb ? -1 : 1;
                            return Number(a.seq_number || 0) - Number(b.seq_number || 0);
                          });
                        waitingSorted.forEach((w) => {
                          if (!nextCallableByBranch[w.branch]) nextCallableByBranch[w.branch] = w.id;
                        });
                        return tokens.map((t) => {
                        const isNextCallable = t.status === 'waiting' && nextCallableByBranch[t.branch] === t.id;
                        const statusLabel =
                          t.status === 'no_show'
                            ? 'Late / Absent'
                            : t.status === 'waiting' && t.accepted_at
                            ? 'Accepted'
                            : String(t.status).replace('_', ' ');
                        const statusStyle =
                          t.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'in_chair'
                            ? 'bg-[#0F1012] text-white'
                            : t.status === 'no_show'
                            ? 'bg-amber-100 text-amber-800'
                            : t.accepted_at
                            ? 'bg-[#E3F574] text-[#0F1012]'
                            : 'bg-neutral-100 text-neutral-700';
                        return (
                          <tr key={t.id} className="align-middle transition hover:bg-[#F7F8F9]/70">
                            <td className="tabular-nums truncate px-5 py-4 font-extrabold text-[#0F1012]">
                              {t.token_code}
                            </td>
                            <td className="truncate px-4 py-4 font-semibold text-[#0F1012]">
                              {t.patient_name}
                            </td>
                            <td className="truncate px-4 py-4 text-xs font-semibold text-[#4B5357]">
                              {t.doctor_name}
                            </td>
                            <td className="px-4 py-4 text-xs">
                              {t.assigned_time ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F574] px-2.5 py-1 font-bold text-[#0F1012]">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  {format12h(t.assigned_time)}
                                </span>
                              ) : (
                                <span className="text-[#646B70]">Not assigned</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <span
                                className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${statusStyle}`}
                              >
                                {statusLabel}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => openViewModal(t)}
                                  className="inline-flex items-center gap-1 rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-neutral-100"
                                >
                                  <Receipt className="h-3 w-3" />
                                  View
                                </button>
                                {t.status === 'waiting' && (
                                  <button
                                    onClick={() => openAcceptModal(t)}
                                    className="rounded-full border border-[#0F1012] px-3 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-[#0F1012] hover:text-white"
                                  >
                                    {t.assigned_time ? 'Time' : 'Accept'}
                                  </button>
                                )}
                                {isNextCallable ? (
                                  <>
                                    <button
                                      onClick={async () => {
                                        const r = await fetch('/api/control/queue', {
                                          method: 'POST',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({
                                            action: 'mark_late_and_next',
                                            id: t.id,
                                            call_next: true,
                                          }),
                                        });
                                        const d = await r.json().catch(() => ({}));
                                        notify(d.message || d.error || 'Moved to Late List.');
                                        broadcastSync();
                                        loadAll(true);
                                      }}
                                      className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                                      title="Mark absent/late & call next"
                                    >
                                      Late
                                    </button>
                                    <button
                                      onClick={() => {
                                        const activeInBranch = tokens.find(
                                          (x) => x.status === 'in_chair' && x.branch === t.branch
                                        );
                                        if (
                                          activeInBranch &&
                                          !window.confirm(
                                            `${activeInBranch.token_code} (${activeInBranch.patient_name}) is still in chair at ${t.branch}. Mark it Done and call ${t.token_code}?`
                                          )
                                        ) {
                                          return;
                                        }
                                        post('/api/control/queue', {
                                          action: 'status',
                                          id: t.id,
                                          status: 'in_chair',
                                        }, `Called ${t.token_code}`);
                                      }}
                                      className="rounded-full bg-[#0F1012] px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800"
                                    >
                                      Call
                                    </button>
                                  </>
                                ) : t.status === 'in_chair' ? (
                                  <button
                                    onClick={() =>
                                      post('/api/control/queue', {
                                        action: 'status',
                                        id: t.id,
                                        status: 'completed',
                                      }, `${t.token_code} completed!`)
                                    }
                                    className="rounded-full bg-[#E3F574] px-3 py-1.5 text-xs font-extrabold text-[#0F1012]"
                                  >
                                    Done
                                  </button>
                                ) : t.status === 'no_show' ? (
                                  <button
                                    onClick={() => {
                                      setReslotCode(t.token_code);
                                      setTab('policies');
                                    }}
                                    className="rounded-full bg-amber-100 px-3 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-200"
                                  >
                                    Re-Slot
                                  </button>
                                ) : t.status === 'waiting' ? (
                                  <span className="rounded-full bg-neutral-100 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500">
                                    Queued
                                  </span>
                                ) : t.status === 'completed' ? (
                                  <span className="rounded-full bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700">
                                    Locked
                                  </span>
                                ) : t.status === 'cancelled' ? (
                                  <span className="rounded-full bg-neutral-100 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500">
                                    Cancelled
                                  </span>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      });
                      })()
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: PAST PATIENTS & DAILY BILLING HISTORY */}
          {tab === 'history' && (() => {
            const qLower = historySearch.trim().toLowerCase();
            const filtered = allTokens.filter((t) => {
              if (!qLower) return true;
              return (
                String(t.token_code || '').toLowerCase().includes(qLower) ||
                String(t.patient_name || '').toLowerCase().includes(qLower) ||
                String(t.patient_phone || '').toLowerCase().includes(qLower) ||
                String(t.doctor_name || '').toLowerCase().includes(qLower) ||
                String(t.token_date || '').toLowerCase().includes(qLower)
              );
            });
            const grouped: Record<string, any[]> = {};
            filtered.forEach((t) => {
              const d = t.token_date || 'Unknown';
              if (!grouped[d]) grouped[d] = [];
              grouped[d].push(t);
            });
            const dates = Object.keys(grouped).sort((a, b) => (a < b ? 1 : -1));
            const totalCollected = filtered.reduce((acc, t) => acc + Number(t.paid_amount_pkr || 0), 0);
            const totalPending = filtered.reduce((acc, t) => {
              const fee = Number(t.fee_pkr || 0);
              const paid = Number(t.paid_amount_pkr || 0);
              return acc + (fee > paid ? fee - paid : 0);
            }, 0);

            return (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-[24px] bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold text-[#646B70]">Total Records</div>
                    <div className="tabular-nums mt-1 text-2xl font-extrabold">{filtered.length}</div>
                  </div>
                  <div className="rounded-[24px] bg-[#0F1012] p-5 text-white shadow-sm">
                    <div className="text-xs font-semibold text-neutral-400">Total Collected</div>
                    <div className="tabular-nums mt-1 text-2xl font-extrabold text-[#E3F574]">
                      PKR {totalCollected.toLocaleString('en-PK')}
                    </div>
                  </div>
                  <div className="rounded-[24px] bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold text-[#646B70]">Pending Balance</div>
                    <div className="tabular-nums mt-1 text-2xl font-extrabold text-amber-700">
                      PKR {totalPending.toLocaleString('en-PK')}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646B70]" />
                  <input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search by date (2026-12-25), token code, patient name, phone, or doctor..."
                    className="w-full rounded-full border border-black/15 bg-white py-3 pl-11 pr-5 text-sm outline-none focus:border-[#0F1012]"
                  />
                </div>

                {dates.length === 0 ? (
                  <div className="rounded-[26px] bg-white p-10 text-center text-sm text-[#646B70] shadow-sm">
                    No past patient records match your filter.
                  </div>
                ) : (
                  dates.map((dt) => {
                    const list = grouped[dt];
                    const dayCollected = list.reduce((a, t) => a + Number(t.paid_amount_pkr || 0), 0);
                    const dayCompleted = list.filter((t) => t.status === 'completed').length;
                    return (
                      <div key={dt} className="overflow-hidden rounded-[26px] bg-white shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-[#F7F8F9] px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="rounded-full bg-[#0F1012] px-3.5 py-1 text-xs font-extrabold text-white">
                              {dt}
                            </span>
                            <span className="text-xs font-semibold text-[#5A6266]">
                              {list.length} checkups · {dayCompleted} completed
                            </span>
                          </div>
                          <div className="tabular-nums text-xs font-extrabold text-emerald-800">
                            Collected: PKR {dayCollected.toLocaleString('en-PK')}
                          </div>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[780px] table-fixed text-left text-xs">
                            <thead className="border-b border-black/5 text-[10px] font-bold uppercase text-[#646B70]">
                              <tr>
                                <th className="w-[16%] px-5 py-2.5">Token</th>
                                <th className="w-[18%] px-3 py-2.5">Patient</th>
                                <th className="w-[22%] px-3 py-2.5">Doctor &amp; Service</th>
                                <th className="w-[14%] px-3 py-2.5">Time</th>
                                <th className="w-[18%] px-3 py-2.5">Payment</th>
                                <th className="w-[12%] px-5 py-2.5 text-right">Details</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/5">
                              {list.map((t) => {
                                const fee = Number(t.fee_pkr || 0);
                                const paid = Number(t.paid_amount_pkr || 0);
                                const pStatus = t.payment_status || (paid > 0 && paid >= fee && fee > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid');
                                return (
                                  <tr key={t.id} className="hover:bg-[#F7F8F9]/60">
                                    <td className="tabular-nums truncate px-5 py-3 font-extrabold text-[#0F1012]">
                                      {t.token_code}
                                    </td>
                                    <td className="truncate px-3 py-3 font-semibold">{t.patient_name}</td>
                                    <td className="truncate px-3 py-3 text-[#4B5357]">
                                      {t.doctor_name} · {t.service_name}
                                    </td>
                                    <td className="truncate px-3 py-3 text-[#4B5357]">
                                      {t.assigned_time ? format12h(t.assigned_time) : '—'}
                                    </td>
                                    <td className="px-3 py-3">
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                          pStatus === 'paid'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : pStatus === 'partial'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-neutral-100 text-neutral-600'
                                        }`}
                                      >
                                        {pStatus.toUpperCase()}
                                        {fee > 0 || paid > 0 ? ` · PKR ${paid.toLocaleString('en-PK')}` : ''}
                                      </span>
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                      <button
                                        onClick={() => openViewModal(t)}
                                        className="rounded-full border border-black/15 px-3 py-1 font-bold text-[#0F1012] hover:bg-[#0F1012] hover:text-white"
                                      >
                                        View
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })()}

          {/* TAB: DEDICATED WALK-IN DESK */}
          {tab === 'walk_in' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-black/10 bg-white px-5 py-3.5 shadow-sm">
              <div className="flex items-center gap-2.5 text-xs font-bold">
                {isOnline ? <Wifi className="h-4 w-4 text-emerald-600" /> : <WifiOff className="h-4 w-4 text-amber-600" />}
                <span>
                  {isOnline ? 'Internet Connected' : 'Offline Mode Active'} ·{' '}
                  <strong className={offlineItems.length > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    {offlineItems.length} Offline Token(s) Pending Sync
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!wiName.trim() || wiPhone.replace(/\D/g, '').length < 10) {
                      notify('Enter patient name & valid phone first.');
                      return;
                    }
                    const branchToUse = (lockedBranch || wiBranch) === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
                    const nowPkt = new Date(Date.now() + 5 * 3600000);
                    const dateStr = nowPkt.toISOString().slice(0, 10);
                    const ddmmyy = `${dateStr.slice(8, 10)}-${dateStr.slice(5, 7)}`;
                    const tag = branchToUse === 'Model Town' ? 'MT' : 'DHA';
                    const localNum = 100 + offlineItems.length + 1;
                    const offCode = `${tag} ${ddmmyy}-W${localNum}`;
                    const uuid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `off_${Date.now()}_${Math.random()}`;
                    await saveOfflineWalkIn({
                      client_uuid: uuid,
                      offline_code: offCode,
                      branch: branchToUse,
                      name: wiName.trim(),
                      phone: wiPhone.trim(),
                      doctor_id: wiDoc ? Number(wiDoc) : null,
                      service_id: wiSvc ? Number(wiSvc) : null,
                      notes: wiNotes.trim(),
                      token_date: dateStr,
                      created_at: Date.now(),
                    });
                    setOfflineSavedCode(offCode);
                    setWiName('');
                    setWiPhone('');
                    setWiNotes('');
                    await refreshOfflineOutbox();
                    notify(`Saved offline: ${offCode} (auto-syncs when online)`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0F1012] bg-[#FAFAFB] px-4 py-1.5 text-xs font-bold text-[#0F1012] hover:bg-[#E3F574]"
                >
                  <WifiOff className="h-3.5 w-3.5" />
                  Save Offline Token
                </button>
                {offlineItems.length > 0 && (
                  <button
                    type="button"
                    disabled={syncingOffline}
                    onClick={syncOfflineOutbox}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1012] px-4 py-1.5 text-xs font-bold text-[#E3F574] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                    {syncingOffline ? 'Syncing...' : `Sync Now (${offlineItems.length})`}
                  </button>
                )}
              </div>
              {offlineSavedCode && (
                <div className="w-full rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900">
                  Last offline token saved locally: <span className="tabular-nums">{offlineSavedCode}</span> — will auto-sync to D1 as soon as internet reconnects.
                </div>
              )}
            </div>
          )}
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

          {/* TAB: CLINIC CLOSURES & BANNER */}
          {tab === 'closures' && (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await post(
                    '/api/control/operations',
                    {
                      action: 'add_closure',
                      branch: clBranch,
                      reason: clReason,
                      start_date: clStartDate,
                      start_time: clStartTime,
                      end_date: clEndDate,
                      end_time: clEndTime,
                    },
                    'Closure banner scheduled!'
                  );
                  if (res.ok) setClReason('');
                }}
                className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="text-sm font-extrabold">Schedule Clinic Closure (Hours or Multi-Day)</div>
                  <p className="mt-1 text-xs text-[#646B70]">
                    Add a closure anytime in advance. The website automatically displays a top headline banner with your reason and exact dates/times.
                  </p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <select
                    value={clBranch}
                    onChange={(e) => setClBranch(e.target.value)}
                    className="rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-semibold outline-none"
                  >
                    <option value="All Branches">All Branches</option>
                    <option value="DHA Phase 5">DHA Phase 5</option>
                    <option value="Model Town">Model Town</option>
                  </select>
                  <input
                    required
                    value={clReason}
                    onChange={(e) => setClReason(e.target.value)}
                    placeholder="Closure Reason (e.g., Eid Holidays, Maintenance) *"
                    className="rounded-xl border border-black/15 px-4 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#646B70]">Start Date</label>
                    <input
                      required
                      type="date"
                      value={clStartDate}
                      onChange={(e) => setClStartDate(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#646B70]">Start Time</label>
                    <input
                      required
                      type="time"
                      value={clStartTime}
                      onChange={(e) => setClStartTime(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#646B70]">End Date</label>
                    <input
                      required
                      type="date"
                      value={clEndDate}
                      onChange={(e) => setClEndDate(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#646B70]">End Time</label>
                    <input
                      required
                      type="time"
                      value={clEndTime}
                      onChange={(e) => setClEndTime(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
                <button className="rounded-full bg-[#0F1012] px-6 py-3 text-xs font-bold text-white hover:bg-neutral-800">
                  + Publish Closure Banner
                </button>
              </form>

              <div className="space-y-3">
                {closures.length === 0 ? (
                  <div className="rounded-[24px] bg-white p-8 text-center text-sm text-[#646B70] shadow-sm">
                    No closures scheduled. Both clinics are running normally.
                  </div>
                ) : (
                  closures.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white p-5 shadow-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#E3F574] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0F1012]">
                            {c.branch}
                          </span>
                          <span className="font-bold text-[#0F1012]">{c.reason}</span>
                        </div>
                        <div className="tabular-nums mt-1 text-xs text-[#646B70]">
                          Closed: {c.start_date} {c.start_time} → {c.end_date} {c.end_time}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => post('/api/control/operations', { action: 'toggle_closure', id: c.id }, 'Status updated')}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                            c.active ? 'bg-[#0F1012] text-white' : 'border border-black/15 text-[#646B70]'
                          }`}
                        >
                          {c.active ? 'Banner Live' : 'Paused'}
                        </button>
                        <button
                          onClick={() => post('/api/control/operations', { action: 'delete_closure', id: c.id }, 'Closure removed')}
                          className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: DOCTOR BREAKS & AUTO-RESCHEDULER */}
          {tab === 'breaks' && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                {/* Fixed Daily Break */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const r = await fetch('/api/control/operations', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: 'save_daily_break',
                        branch: dbBranch,
                        doctor_id: dbDoc,
                        start: dbStart,
                        end: dbEnd,
                        label: dbLabel,
                      }),
                    });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok) {
                      setToast(d.error || 'Could not save daily break.');
                      return;
                    }
                    const shiftedCount = d?.shifted?.length || 0;
                    const ovCount = d?.overflow?.length || 0;
                    setBreakReport(
                      `${d.message || 'Fixed daily break saved!'}${ovCount > 0 ? ` (${ovCount} booking(s) need next-day reschedule due to closing hours.)` : ''}${shiftedCount > 0 ? ' Shifted: ' + d.shifted.map((x: any) => `${x.token_code} → ${format12h(x.to)}`).join(', ') : ''}`
                    );
                    broadcastSync();
                    await loadAll(true);
                    notify(d.message || 'Fixed daily break saved!');
                  }}
                  className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
                >
                  <div>
                    <div className="text-sm font-extrabold">Fixed Daily Break (Recurring)</div>
                    <p className="mt-1 text-xs text-[#646B70]">
                      Automatically blocks this break window every day so no patient can be slotted during it.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      value={dbBranch}
                      onChange={(e) => setDbBranch(e.target.value)}
                      className="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold"
                    >
                      <option>DHA Phase 5</option>
                      <option>Model Town</option>
                    </select>
                    <select
                      value={dbDoc}
                      onChange={(e) => setDbDoc(e.target.value)}
                      className="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold"
                    >
                      <option value="all">All Doctors</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={String(d.id)}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    value={dbLabel}
                    onChange={(e) => setDbLabel(e.target.value)}
                    placeholder="Break label (e.g., Lunch & Prayer)"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#646B70]">Start</label>
                      <input type="time" value={dbStart} onChange={(e) => setDbStart(e.target.value)} className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#646B70]">End</label>
                      <input type="time" value={dbEnd} onChange={(e) => setDbEnd(e.target.value)} className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm" />
                    </div>
                  </div>
                  <button className="w-full rounded-full bg-[#0F1012] py-3 text-xs font-bold text-white">
                    Save Daily Break
                  </button>
                </form>

                {/* Live Extra Break + Auto-Reschedule */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBreakReport('');
                    const res = await post(
                      '/api/control/operations',
                      {
                        action: 'apply_extra_break',
                        date: ebDate,
                        branch: ebBranch,
                        doctor_id: ebDoc,
                        start: ebStart,
                        end: ebEnd,
                        label: ebLabel,
                      },
                      'Extra break applied!'
                    );
                    if (res.ok) {
                      const shiftedCount = res.data?.shifted?.length || 0;
                      const ovCount = res.data?.overflow?.length || 0;
                      setBreakReport(
                        `${res.data.message}${ovCount > 0 ? ` (${ovCount} booking(s) need next-day reschedule due to closing hours.)` : ''}${shiftedCount > 0 ? ' Shifted: ' + res.data.shifted.map((x: any) => `${x.token_code} → ${format12h(x.to)}`).join(', ') : ''}`
                      );
                    }
                  }}
                  className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
                >
                  <div>
                    <div className="text-sm font-extrabold">Extra Break &amp; Auto-Reschedule</div>
                    <p className="mt-1 text-xs text-[#646B70]">
                      Taking an extra or shifted break? Apply it here — overlapping bookings are automatically pushed to the next free slot.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input type="date" value={ebDate} onChange={(e) => setEbDate(e.target.value)} className="rounded-xl border border-black/15 px-3 py-2 text-sm" />
                    <select value={ebBranch} onChange={(e) => setEbBranch(e.target.value)} className="rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-semibold">
                      <option>DHA Phase 5</option>
                      <option>Model Town</option>
                    </select>
                    <select value={ebDoc} onChange={(e) => setEbDoc(e.target.value)} className="rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-semibold">
                      <option value="all">All Doctors</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={String(d.id)}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#646B70]">Break Start</label>
                      <input type="time" value={ebStart} onChange={(e) => setEbStart(e.target.value)} className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#646B70]">Break End</label>
                      <input type="time" value={ebEnd} onChange={(e) => setEbEnd(e.target.value)} className="w-full rounded-xl border border-black/15 px-3 py-2 text-sm" />
                    </div>
                  </div>
                  <button className="w-full rounded-full bg-[#E3F574] py-3 text-xs font-extrabold text-[#0F1012]">
                    Apply Break &amp; Auto-Reschedule Queue
                  </button>
                  {breakReport && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                      {breakReport}
                    </div>
                  )}
                </form>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-[24px] bg-white p-5 shadow-sm">
                  <div className="mb-3 text-xs font-extrabold uppercase text-[#646B70]">Active Daily Breaks</div>
                  {dailyBreaks.length === 0 ? (
                    <div className="text-xs text-[#646B70]">No daily breaks configured yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {dailyBreaks.map((br) => (
                        <div key={br.id} className="flex items-center justify-between rounded-xl bg-[#F7F8F9] px-3.5 py-2.5 text-xs">
                          <div>
                            <strong>{br.label}</strong> · {br.branch} ({format12h(br.start)}–{format12h(br.end)})
                          </div>
                          <button onClick={() => post('/api/control/operations', { action: 'delete_daily_break', id: br.id }, 'Removed')} className="font-bold text-red-700">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="rounded-[24px] bg-white p-5 shadow-sm">
                  <div className="mb-3 text-xs font-extrabold uppercase text-[#646B70]">Date-Specific Extra Breaks</div>
                  {extraBreaks.length === 0 ? (
                    <div className="text-xs text-[#646B70]">No extra break overrides applied.</div>
                  ) : (
                    <div className="space-y-2">
                      {extraBreaks.map((br) => (
                        <div key={br.id} className="flex items-center justify-between rounded-xl bg-[#F7F8F9] px-3.5 py-2.5 text-xs">
                          <div>
                            <strong>{br.date}</strong> · {br.branch} ({format12h(br.start)}–{format12h(br.end)})
                          </div>
                          <button onClick={() => post('/api/control/operations', { action: 'delete_extra_break', id: br.id }, 'Removed')} className="font-bold text-red-700">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: TOKEN VALIDITY & LATE-COMER RE-SLOT ENGINE */}
          {tab === 'policies' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/operations', { action: 'save_policy', token_validity_days: Number(validityDays) }, 'Validity policy saved!');
                }}
                className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="text-sm font-extrabold">Token Validity Window (Late-Comers)</div>
                  <p className="mt-1 text-xs text-[#646B70]">
                    Set how many days a missed token remains valid. Within this window, the system places the same token into the earliest free slot today (otherwise asks them to book the next day).
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={validityDays}
                    onChange={(e) => setValidityDays(e.target.value)}
                    className="rounded-xl border border-black/15 bg-white px-4 py-3 text-sm font-bold"
                  >
                    {[1, 2, 3, 4, 5, 7, 10, 14].map((d) => (
                      <option key={d} value={String(d)}>
                        Valid for {d} day{d > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                  <button className="rounded-full bg-[#0F1012] px-6 py-3 text-xs font-bold text-white">
                    Save Rule
                  </button>
                </div>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setReslotMsg(null);
                  const r = await fetch('/api/control/queue', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'reslot_manual',
                      token_code: reslotCode.trim(),
                      mode: reslotMode,
                      target_date: reslotDate,
                      custom_time: reslotMode === 'custom_insert' ? reslotTime : undefined,
                      duration_min: Number(reslotDur) || 30,
                      allow_expired: reslotAllowExpired,
                    }),
                  });
                  const d = await r.json().catch(() => ({}));
                  if (r.ok) {
                    const shiftedTxt =
                      d.shifted?.length > 0
                        ? ' Shifted: ' + d.shifted.map((x: any) => `${x.token_code} → ${format12h(x.to)}`).join(', ')
                        : '';
                    const ovTxt =
                      d.overflow?.length > 0
                        ? ` (${d.overflow.length} token(s) overflowed past closing time!)`
                        : '';
                    setReslotMsg({ text: `${d.message || 'Re-slotted!'}${shiftedTxt}${ovTxt}`, type: d.overflow?.length ? 'warn' : 'ok' });
                    setReslotCode('');
                    broadcastSync();
                    loadAll(true);
                  } else if (d.full) {
                    setReslotMsg({ text: d.error || d.message || 'Clinic full — pick next day or use Custom Insert.', type: 'warn' });
                  } else {
                    setReslotMsg({ text: d.error || d.message || 'Could not re-slot token.', type: 'err' });
                  }
                }}
                className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="text-sm font-extrabold">Late Patients List &amp; Flexible Re-Slot</div>
                  <p className="mt-1 text-xs text-[#646B70]">
                    Absent/skipped patients appear automatically in this dropdown. Slot them into the next free time, or insert at a custom time to auto-push later bookings forward.
                  </p>
                </div>

                {/* Auto-populated Late Patients Dropdown */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                      Select Late / Absent Patient ({lateTokens.length})
                    </label>
                    <select
                      value={lateTokens.some((lt) => lt.token_code === reslotCode) ? reslotCode : ''}
                      onChange={(e) => {
                        if (e.target.value) setReslotCode(e.target.value);
                      }}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none"
                    >
                      <option value="">
                        {lateTokens.length > 0 ? 'Choose a late patient...' : 'No late patients right now'}
                      </option>
                      {lateTokens.map((lt) => (
                        <option key={lt.id} value={lt.token_code}>
                          {lt.token_code} — {lt.patient_name} ({lt.token_date}{lt.is_expired ? ' · Expired' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                      Or Enter Token Code Manually
                    </label>
                    <input
                      required
                      value={reslotCode}
                      onChange={(e) => setReslotCode(e.target.value)}
                      placeholder="DL DD-MM-001"
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm font-semibold outline-none"
                    />
                  </div>
                </div>

                {/* Target Date, Mode & Duration */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                      Target Date
                    </label>
                    <input
                      type="date"
                      value={reslotDate}
                      onChange={(e) => setReslotDate(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm font-semibold outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                      Slot Mode
                    </label>
                    <select
                      value={reslotMode}
                      onChange={(e) => setReslotMode(e.target.value as 'next_free' | 'custom_insert')}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none"
                    >
                      <option value="next_free">Next Free Slot (After Current Chair)</option>
                      <option value="custom_insert">Custom Time (Auto-Push Others)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                      Duration
                    </label>
                    <select
                      value={reslotDur}
                      onChange={(e) => setReslotDur(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none"
                    >
                      <option value="15">15 mins</option>
                      <option value="30">30 mins</option>
                      <option value="45">45 mins</option>
                      <option value="60">60 mins</option>
                      <option value="90">90 mins</option>
                    </select>
                  </div>
                </div>

                {reslotMode === 'custom_insert' && (
                  <div className="rounded-2xl border border-black/10 bg-[#FAFAFB] p-4">
                    <label className="mb-1.5 block text-xs font-bold text-[#0F1012]">
                      Insert Time (Everyone booked at or after this time will automatically push forward)
                    </label>
                    <input
                      type="time"
                      required
                      value={reslotTime}
                      onChange={(e) => setReslotTime(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-semibold outline-none sm:w-56"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#5A6266]">
                  <input
                    type="checkbox"
                    checked={reslotAllowExpired}
                    onChange={(e) => setReslotAllowExpired(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0F1012]"
                  />
                  Override validity limit if this token is expired
                </label>

                <button className="w-full rounded-full bg-[#E3F574] px-6 py-3.5 text-xs font-extrabold text-[#0F1012] sm:w-auto">
                  {reslotMode === 'custom_insert'
                    ? 'Insert & Auto-Adjust Queue'
                    : 'Assign Next Free Slot'}
                </button>

                {reslotMsg && (
                  <div
                    className={`rounded-xl border p-3 text-xs font-semibold ${
                      reslotMsg.type === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : reslotMsg.type === 'warn'
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {reslotMsg.text}
                  </div>
                )}
              </form>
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

          {/* TAB: OWNER STAFF & PASSWORDS (CONTROL 1 & CONTROL 2 + OTP GMAIL READY) */}
          {tab === 'staff' && !isBranchLocked && (
            <div className="space-y-5">
              <div className="rounded-[26px] bg-[#0F1012] p-6 text-white">
                <div className="text-xs font-bold uppercase tracking-widest text-[#E3F574]">
                  Owner Security Hub
                </div>
                <h3 className="mt-1 text-xl font-extrabold">
                  Manage Reception Logins &amp; OTP Email
                </h3>
                <p className="mt-1 text-xs text-neutral-300">
                  Both reception desks require their own ID + Password. Passwords are PBKDF2-hashed in the backend (never visible in browser). Updating a password immediately signs out that desk&apos;s old sessions.
                </p>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await post('/api/control/staff', {
                      action: 'save_staff',
                      scope: 'control1',
                      username: c1Id,
                      password: c1Pw,
                      otp_email: c1Email,
                    }, 'DHA Reception login saved!');
                    if (res.ok) {
                      setC1Pw('');
                      setC1HasPw(true);
                      if (res.data?.revoked) broadcastAuthRevoke('control1');
                    }
                  }}
                  className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-extrabold">Control 1 — DHA Phase 5 Reception</div>
                      <div className="text-[11px] text-[#646B70]">Login URL: /control1</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${c1HasPw ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {c1HasPw ? 'Password Set' : 'Not Configured'}
                    </span>
                  </div>
                  <input
                    required
                    value={c1Id}
                    onChange={(e) => setC1Id(e.target.value)}
                    placeholder="Reception ID (e.g. dha_desk)"
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <input
                    type="password"
                    value={c1Pw}
                    onChange={(e) => setC1Pw(e.target.value)}
                    placeholder={c1HasPw ? 'New Password (leave blank to keep current)' : 'Set Password (6+ chars)'}
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <input
                    type="email"
                    value={c1Email}
                    onChange={(e) => setC1Email(e.target.value)}
                    placeholder="Gmail for future OTP (optional)"
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button className="flex-1 rounded-full bg-[#0F1012] py-3 text-xs font-bold text-white">
                      Save DHA Reception Login
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await post('/api/control/staff', { action: 'revoke_sessions', scope: 'control1' }, 'DHA Reception signed out from ALL devices!');
                        if (r.ok) broadcastAuthRevoke('control1');
                      }}
                      className="rounded-full border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      Sign Out All Devices
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await post('/api/control/staff', {
                      action: 'save_staff',
                      scope: 'control2',
                      username: c2Id,
                      password: c2Pw,
                      otp_email: c2Email,
                    }, 'Model Town Desk login saved!');
                    if (res.ok) {
                      setC2Pw('');
                      setC2HasPw(true);
                      if (res.data?.revoked) broadcastAuthRevoke('control2');
                    }
                  }}
                  className="space-y-4 rounded-[26px] bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-extrabold">Control 2 — Model Town Reception</div>
                      <div className="text-[11px] text-[#646B70]">Login URL: /control2</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${c2HasPw ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {c2HasPw ? 'Password Set' : 'Not Configured'}
                    </span>
                  </div>
                  <input
                    required
                    value={c2Id}
                    onChange={(e) => setC2Id(e.target.value)}
                    placeholder="Reception ID (e.g. modeltown_desk)"
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <input
                    type="password"
                    value={c2Pw}
                    onChange={(e) => setC2Pw(e.target.value)}
                    placeholder={c2HasPw ? 'New Password (leave blank to keep current)' : 'Set Password (6+ chars)'}
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <input
                    type="email"
                    value={c2Email}
                    onChange={(e) => setC2Email(e.target.value)}
                    placeholder="Gmail for future OTP (optional)"
                    className="w-full rounded-xl border border-black/15 px-4 py-3 text-sm font-semibold outline-none"
                  />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button className="flex-1 rounded-full bg-[#0F1012] py-3 text-xs font-bold text-white">
                      Save Model Town Login
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await post('/api/control/staff', { action: 'revoke_sessions', scope: 'control2' }, 'Model Town Desk signed out from ALL devices!');
                        if (r.ok) broadcastAuthRevoke('control2');
                      }}
                      className="rounded-full border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      Sign Out All Devices
                    </button>
                  </div>
                </form>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post('/api/control/staff', { action: 'save_owner_otp', otp_email: ownerOtpEmail }, 'Owner OTP Gmail saved!');
                }}
                className="flex flex-col gap-3 rounded-[26px] bg-white p-6 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="flex-1">
                  <div className="text-sm font-extrabold">Owner Gmail (Reserved for 2FA OTP)</div>
                  <p className="text-xs text-[#646B70]">OTP delivery will be activated when you enable the email provider later.</p>
                </div>
                <input
                  type="email"
                  value={ownerOtpEmail}
                  onChange={(e) => setOwnerOtpEmail(e.target.value)}
                  placeholder="owner@gmail.com"
                  className="rounded-xl border border-black/15 px-4 py-2.5 text-sm font-semibold outline-none sm:w-64"
                />
                <button className="rounded-full bg-[#E3F574] px-6 py-2.5 text-xs font-extrabold text-[#0F1012]">
                  Save Gmail
                </button>
              </form>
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

      {/* ACCEPT & ASSIGN TIME SLOT MODAL (Clean 2-Column Schedule Layout) */}
      {acceptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-[30px] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between border-b border-black/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#646B70]">
                  <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[#0F1012]">
                    {acceptTarget.branch}
                  </span>
                  <span>{acceptTarget.token_date}</span>
                </div>
                <h3 className="mt-2 text-xl font-extrabold tracking-tight text-[#0F1012]">
                  {acceptTarget.token_code} · {acceptTarget.patient_name}
                </h3>
              </div>
              <button
                onClick={() => setAcceptTarget(null)}
                className="rounded-full p-2 text-[#646B70] hover:bg-neutral-100 hover:text-[#0F1012]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div className="overflow-hidden rounded-[22px] border border-black/10 bg-[#F7F8F9]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-white px-4 py-3">
                  <div className="text-xs font-extrabold text-[#0F1012]">
                    {acceptTarget.doctor_name}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1012] px-3 py-1 text-[11px] font-bold text-white">
                    <Clock className="h-3 w-3" />
                    {slotsData?.hours?.label || 'Clinic Hours'}
                  </div>
                </div>

                {slotsLoading ? (
                  <div className="p-5 text-center text-xs text-[#646B70]">
                    Loading doctor schedule...
                  </div>
                ) : (
                  <div className="grid gap-3 p-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-red-200/70 bg-red-50/70 p-3.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wide text-red-700">
                        Already Booked ({slotsData?.booked?.length || 0})
                      </div>
                      {slotsData?.booked?.length > 0 ? (
                        <div className="mt-2.5 space-y-1.5">
                          {slotsData.booked.map((b: any) => (
                            <div
                              key={b.token_code}
                              className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-red-900 shadow-sm"
                            >
                              <span className="tabular-nums">
                                {format12h(b.start)}–{format12h(b.end)}
                              </span>
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px]">
                                {b.token_code}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-2 text-xs font-medium text-red-700/75">
                          No slots booked yet.
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                        Free Windows (Click to pick)
                      </div>
                      {slotsData?.free_windows?.length > 0 ? (
                        <div className="mt-2.5 space-y-1.5">
                          {slotsData.free_windows.map((fw: any, idx: number) => (
                            <button
                              type="button"
                              key={idx}
                              onClick={() => setAssignTime(fw.start)}
                              className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-600 hover:text-white"
                            >
                              <span className="tabular-nums">
                                {format12h(fw.start)}–{format12h(fw.end)}
                              </span>
                              <span className="text-[10px] opacity-75">Use</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-2 text-xs font-semibold text-red-700">
                          Fully booked today.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={confirmAccept} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#0F1012]">
                      Arrival Time *
                    </label>
                    <input
                      required
                      type="time"
                      value={assignTime}
                      onChange={(e) => setAssignTime(e.target.value)}
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#0F1012]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#0F1012]">
                      Est. Duration *
                    </label>
                    <select
                      value={assignDur}
                      onChange={(e) => setAssignDur(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#0F1012]"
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

                {assignTime && (
                  <div className="flex items-center justify-between rounded-xl bg-[#F4F5F7] px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[#5A6266]">Selected Slot Window</span>
                    <span className="tabular-nums font-extrabold text-[#0F1012]">
                      {format12h(assignTime)} – {formatEndTime(assignTime, assignDur)}
                    </span>
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-black/10 bg-[#FAFAFB] px-3.5 py-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={autoShiftOnConflict}
                    onChange={(e) => setAutoShiftOnConflict(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-black/20 accent-[#0F1012]"
                  />
                  <span className="leading-snug text-[#4F565B]">
                    <strong className="text-[#0F1012]">Auto-shift after break/conflict:</strong> If the chosen time overlaps a break or booking, automatically slot this patient into the next free time.
                  </span>
                </label>

                {assignError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    <div>{assignError}</div>
                    {suggestedSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignTime(suggestedSlot);
                          setAssignError('');
                          setSuggestedSlot(null);
                        }}
                        className="mt-2 inline-flex items-center rounded-full bg-[#0F1012] px-3 py-1 text-[11px] font-bold text-[#E3F574]"
                      >
                        Use Next Free Slot ({format12h(suggestedSlot)})
                      </button>
                    )}
                  </div>
                )}

                <button className="w-full rounded-full bg-[#0F1012] py-3.5 text-sm font-bold text-white transition hover:bg-neutral-800">
                  Accept &amp; Assign Time Slot
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* VIEW TOKEN DETAILS & BILLING INVOICE MODAL */}
      {viewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[30px] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between border-b border-black/10 pb-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#646B70]">
                  <span>DWA Lahore Invoice Card</span>
                  <span>·</span>
                  <span>{viewTarget.token_date}</span>
                </div>
                <h3 className="tabular-nums mt-1 text-2xl font-extrabold text-[#0F1012]">
                  {viewTarget.token_code}
                </h3>
              </div>
              <button
                onClick={() => setViewTarget(null)}
                className="rounded-full p-2 text-[#646B70] hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-[#F7F8F9] p-4 text-xs">
              <div>
                <div className="text-[#646B70]">Patient</div>
                <div className="mt-0.5 font-bold text-[#0F1012]">{viewTarget.patient_name}</div>
                <div className="text-[#646B70]">{viewTarget.patient_phone}</div>
              </div>
              <div>
                <div className="text-[#646B70]">Branch &amp; Source</div>
                <div className="mt-0.5 font-bold text-[#0F1012]">{viewTarget.branch}</div>
                <div className="capitalize text-[#646B70]">
                  {viewTarget.source === 'walk_in' ? 'Walk-In Priority' : 'Online Token'}
                </div>
              </div>
              <div>
                <div className="text-[#646B70]">Doctor</div>
                <div className="mt-0.5 font-bold text-[#0F1012]">{viewTarget.doctor_name}</div>
              </div>
              <div>
                <div className="text-[#646B70]">Service</div>
                <div className="mt-0.5 font-bold text-[#0F1012]">{viewTarget.service_name}</div>
              </div>
              <div>
                <div className="text-[#646B70]">Assigned Time</div>
                <div className="mt-0.5 font-bold text-[#0F1012]">
                  {viewTarget.assigned_time
                    ? `${format12h(viewTarget.assigned_time)} (${viewTarget.duration_min || 30}m)`
                    : 'Not assigned'}
                </div>
              </div>
              <div>
                <div className="text-[#646B70]">Queue Status</div>
                <div className="mt-0.5 font-bold capitalize text-[#0F1012]">
                  {viewTarget.status === 'waiting' && viewTarget.accepted_at
                    ? 'Accepted'
                    : String(viewTarget.status).replace('_', ' ')}
                </div>
              </div>
              {viewTarget.notes && (
                <div className="col-span-2 border-t border-black/10 pt-2">
                  <div className="text-[#646B70]">Notes</div>
                  <div className="mt-0.5 text-[#0F1012]">{viewTarget.notes}</div>
                </div>
              )}
            </div>

            <form onSubmit={saveBilling} className="mt-5 space-y-4 rounded-2xl border border-black/10 p-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F1012]">
                  Billing &amp; Payment
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    viewTarget.payment_status === 'paid'
                      ? 'bg-emerald-100 text-emerald-800'
                      : viewTarget.payment_status === 'partial'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {viewTarget.payment_status || 'unpaid'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#646B70]">
                    Total Fee (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={billFee}
                    onChange={(e) => setBillFee(e.target.value)}
                    className="tabular-nums w-full rounded-xl border border-black/15 px-3 py-2 text-sm font-bold outline-none focus:border-[#0F1012]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#646B70]">
                    Amount Paid (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={billPaid}
                    onChange={(e) => setBillPaid(e.target.value)}
                    className="tabular-nums w-full rounded-xl border border-black/15 px-3 py-2 text-sm font-bold outline-none focus:border-[#0F1012]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#646B70]">
                  Payment Method
                </label>
                <select
                  value={billMethod}
                  onChange={(e) => setBillMethod(e.target.value)}
                  className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#0F1012]"
                >
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="JazzCash / EasyPaisa">JazzCash / EasyPaisa</option>
                  <option value="Online Transfer">Online Transfer</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  disabled={billSaving}
                  className="flex-1 rounded-full bg-[#0F1012] py-2.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
                >
                  {billSaving ? 'Saving...' : 'Save Payment'}
                </button>
                <button
                  type="button"
                  onClick={() => setBillPaid(billFee)}
                  className="rounded-full bg-[#E3F574] px-4 py-2.5 text-xs font-extrabold text-[#0F1012] hover:brightness-95"
                >
                  Mark Full Paid
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-full border border-black/20 px-3.5 py-2.5 text-xs font-bold text-[#0F1012] hover:bg-neutral-100"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4">
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    post('/api/control/queue', { action: 'status', id: viewTarget.id, status: 'completed' }, `${viewTarget.token_code} marked Completed`);
                    setViewTarget({ ...viewTarget, status: 'completed' });
                  }}
                  className="rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  ✓ Mark Done
                </button>
                <button
                  onClick={() => {
                    post('/api/control/queue', { action: 'status', id: viewTarget.id, status: 'no_show' }, `${viewTarget.token_code} marked No-Show`);
                    setViewTarget({ ...viewTarget, status: 'no_show' });
                  }}
                  className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-bold text-[#5A6266] hover:bg-neutral-100"
                >
                  No-Show
                </button>
              </div>
              <button
                onClick={() => {
                  post('/api/control/queue', { action: 'delete', id: viewTarget.id }, `${viewTarget.token_code} deleted`);
                  setViewTarget(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

