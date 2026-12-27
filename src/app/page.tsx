'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';

interface Doctor {
  id: number;
  name: string;
  role_title: string;
  qualifications: string;
  bio: string;
  branch: string;
  image_url: string;
}

interface Service {
  id: number;
  name: string;
  category: string;
  description: string;
  duration_min: number;
  price_pkr: number;
  image_url: string;
}

interface QueueSummary {
  now_serving: string | null;
  waiting_count: number;
  completed_today: number;
  avg_wait_min: number;
}

interface IssuedToken {
  token_code: string;
  token_date: string;
  patient_name: string;
  doctor_name: string;
  service_name: string;
  branch: string;
  tracking_url?: string;
}

const FALLBACK_DOCTORS: Doctor[] = [
  {
    id: 1,
    name: 'Dr. Saad Naveed',
    role_title: 'Lead Dentist & Implantologist',
    qualifications: 'BDS, MCPS, C.Implants',
    bio: '15+ years experience in painless implants, root canals, and restorative care at DHA Phase 5 and Model Town.',
    branch: 'Both',
    image_url: '/images/dr-saad.jpg',
  },
  {
    id: 2,
    name: 'Dr. Ramsha',
    role_title: 'Orthodontist & Cosmetic Dentist',
    qualifications: 'MCPS (R) Orthodontist',
    bio: 'Specializing in clear aligners, modern braces, pediatric dentistry, and natural cosmetic smile design.',
    branch: 'Both',
    image_url: '/images/dr-ramsha.jpg',
  },
];

const FALLBACK_SERVICES: Service[] = [
  {
    id: 1,
    name: 'Root Canal & Fillings',
    category: 'General Dentistry',
    description:
      'Precision painless rotary cleaning and shade-matched composite restorations that save your natural tooth.',
    duration_min: 45,
    price_pkr: 12000,
    image_url: '/images/root-canal.jpg',
  },
  {
    id: 2,
    name: 'Dental Implants & Oral Surgery',
    category: 'Surgical Procedure',
    description:
      'Permanent biocompatible titanium fixtures and lifelike porcelain crowns placed by Dr. Saad Naveed.',
    duration_min: 60,
    price_pkr: 85000,
    image_url: '/images/implants.jpg',
  },
  {
    id: 3,
    name: 'Cosmetic Veneers & Whitening',
    category: 'Cosmetic Dentistry',
    description:
      'Ultra-thin porcelain veneers and sensitivity-free teeth whitening matched to your natural enamel shade.',
    duration_min: 45,
    price_pkr: 25000,
    image_url: '/images/veneers.jpg',
  },
  {
    id: 4,
    name: 'Orthodontics & Clear Aligners',
    category: 'Orthodontics',
    description:
      'Discreet clear aligners and comfortable modern braces crafted for teens and adults.',
    duration_min: 30,
    price_pkr: 15000,
    image_url: '/images/step-plan.jpg',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Book Your Live Token',
    desc: 'Choose your Lahore branch, doctor, and treatment in under a minute. Get an instant daily DL token number synced with reception.',
    image: '/images/step-book.jpg',
  },
  {
    num: '02',
    title: 'Digital Scan & Clear Plan',
    desc: 'Arrive right near your turn. Review scans, honest timelines, and exact PKR fees with your specialist before any treatment begins.',
    image: '/images/step-plan.jpg',
  },
  {
    num: '03',
    title: 'Painless Care & Follow-Up',
    desc: 'Gentle modern techniques keep every visit calm. Your full token and visit history remain saved in your patient account.',
    image: '/images/step-care.jpg',
  },
];

const SMILES = [
  {
    image: '/images/smile-1.jpg',
    label: 'Porcelain Veneers',
    meta: '2 Clinical Visits',
    note: 'Balanced shade matching with natural enamel translucency.',
  },
  {
    image: '/images/smile-2.jpg',
    label: 'Implant Crown Restoration',
    meta: 'Full Bite Restored',
    note: 'Strong, natural chewing comfort built for long-term durability.',
  },
  {
    image: '/images/smile-3.jpg',
    label: 'Clear Aligner Finishing',
    meta: 'Custom Arch Plan',
    note: 'Discreet alignment tailored comfortably for everyday wear.',
  },
];

const REVIEWS = [
  {
    name: 'Kubra Khan',
    role: 'Verified Patient',
    avatar: '/images/review-kubra.jpg',
    quote:
      'Such a calm, spotless clinic. Everything was explained clearly before treatment started, and I never felt rushed.',
  },
  {
    name: 'Mirza Gohar Rasheed',
    role: 'Verified Patient',
    avatar: '/images/review-gohar.jpg',
    quote:
      'Professional team and genuine care at both visits. Dr. Saad makes complicated procedures feel effortless.',
  },
  {
    name: 'Merub Ali',
    role: 'Verified Patient',
    avatar: '/images/review-merub.jpg',
    quote:
      'Gentle and aesthetic-focused care. My whitening and finishing looked completely natural, never overdone.',
  },
];

function formatPkr(amount: number) {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export default function HomePage() {
  const [doctors, setDoctors] = useState<Doctor[]>(FALLBACK_DOCTORS);
  const [services, setServices] = useState<Service[]>(FALLBACK_SERVICES);
  const [queue, setQueue] = useState<QueueSummary | null>(null);
  const [siteSettings, setSiteSettings] = useState<Record<string, string>>({});
  const [closures, setClosures] = useState<
    Array<{
      id: string;
      branch: string;
      reason: string;
      start_date: string;
      start_time?: string;
      end_date: string;
      end_time?: string;
      active: boolean;
    }>
  >([]);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);

  // Live inline token form state
  const getPktInfo = () => {
    const pkt = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const dateStr = pkt.toISOString().slice(0, 10);
    const totalSecs = pkt.getUTCHours() * 3600 + pkt.getUTCMinutes() * 60 + pkt.getUTCSeconds();
    return { dateStr, totalSecs };
  };
  const isDateSunday = (ds: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return false;
    return new Date(`${ds}T00:00:00Z`).getUTCDay() === 0;
  };
  const addDaysStr = (ds: string, days: number) => {
    const d = new Date(`${ds}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const isBranchEndedForDate = (bName: string, ds: string) => {
    const { dateStr, totalSecs } = getPktInfo();
    if (ds < dateStr) return true;
    if (ds === dateStr) {
      const closeSec = bName === 'Model Town' ? 21 * 3600 : 19 * 3600;
      return totalSecs >= closeSec;
    }
    return false;
  };
  const getInitialPreferredDate = () => {
    const { dateStr, totalSecs } = getPktInfo();
    // After 9:00 PM PKT (both branches closed) or Sunday, default to next open day
    let d = totalSecs >= 21 * 3600 ? addDaysStr(dateStr, 1) : dateStr;
    while (isDateSunday(d)) d = addDaysStr(d, 1);
    return d;
  };

  const [branch, setBranch] = useState('DHA Phase 5');
  const [preferredDate, setPreferredDate] = useState<string>(() => getInitialPreferredDate());
  const [selectedDoctorId, setSelectedDoctorId] = useState('1');
  const [selectedServiceId, setSelectedServiceId] = useState('1');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [createAccount, setCreateAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [branchConfirmOpen, setBranchConfirmOpen] = useState(false);
  const [bookError, setBookError] = useState('');
  const [issuedToken, setIssuedToken] = useState<IssuedToken | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.doctors) && data.doctors.length > 0) {
          setDoctors(data.doctors);
          setSelectedDoctorId(String(data.doctors[0].id));
        }
        if (Array.isArray(data.services) && data.services.length > 0) {
          setServices(data.services);
          setSelectedServiceId(String(data.services[0].id));
        }
        if (data.queue) setQueue(data.queue);
        if (data.settings && typeof data.settings === 'object') setSiteSettings(data.settings);
        if (Array.isArray(data.closures)) setClosures(data.closures);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Top scroll progress bar
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setScrollPct(h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Bulletproof directional scroll animations (IntersectionObserver + scroll check fallback)
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('[data-anim]'));
    const revealVisible = () => {
      const vh = window.innerHeight || 900;
      els.forEach((el) => {
        if (el.classList.contains('in-view')) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh * 0.95 && rect.bottom >= 40) {
          el.classList.add('in-view');
        } else {
          el.classList.remove('in-view');
        }
      });
    };

    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in-view');
            } else {
              entry.target.classList.remove('in-view');
            }
          });
        },
        { threshold: 0.01, rootMargin: '80px 0px 80px 0px' }
      );
      els.forEach((el) => io!.observe(el));
    } else {
      els.forEach((el) => el.classList.add('in-view'));
    }

    window.addEventListener('scroll', revealVisible, { passive: true });
    window.addEventListener('resize', revealVisible, { passive: true });
    revealVisible();
    const timer = window.setTimeout(revealVisible, 350);

    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', revealVisible);
      window.removeEventListener('resize', revealVisible);
      window.clearTimeout(timer);
    };
  }, [services.length, doctors.length]);

  const jumpToBook = (opts?: { serviceId?: number; doctorId?: number; branch?: string }) => {
    if (opts?.serviceId) setSelectedServiceId(String(opts.serviceId));
    if (opts?.doctorId) setSelectedDoctorId(String(opts.doctorId));
    if (opts?.branch) setBranch(opts.branch);
    setBookError('');
    setIssuedToken(null);
    setMobileMenu(false);
    document.getElementById('book-online')?.scrollIntoView({ behavior: 'smooth' });
  };

  function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBookError('');
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10) {
      setBookError('Please enter your full name and a valid Pakistani phone number.');
      return;
    }
    const { dateStr: pktToday } = getPktInfo();
    if (!preferredDate || preferredDate < pktToday) {
      setBookError('Please select today or a future date.');
      return;
    }
    if (isDateSunday(preferredDate)) {
      setBookError('Clinic is closed on Sundays. Please choose Monday to Saturday.');
      return;
    }
    const dhaClosed = isBranchEndedForDate('DHA Phase 5', preferredDate);
    const mtClosed = isBranchEndedForDate('Model Town', preferredDate);
    if (dhaClosed && mtClosed) {
      setBookError(`Clinic hours for ${preferredDate} have already ended. Please choose tomorrow or a later date.`);
      return;
    }
    if (createAccount && password.length < 6) {
      setBookError('Password must be at least 6 characters.');
      return;
    }
    setBranchConfirmOpen(true);
  }

  async function finalizeBooking(chosenBranch: 'DHA Phase 5' | 'Model Town') {
    setBranchConfirmOpen(false);
    setBranch(chosenBranch);
    setBookError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          doctor_id: Number(selectedDoctorId) || null,
          service_id: Number(selectedServiceId) || null,
          branch: chosenBranch,
          token_date: preferredDate,
          notes: notes.trim(),
          create_account: createAccount,
          password: createAccount ? password : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token) {
        setBookError(
          data?.error ||
            'Unable to complete your booking right now. Please try again shortly.'
        );
        return;
      }
      setIssuedToken({ ...data.token, tracking_url: data.tracking_url || '' });
      try {
        if (data.tracking_secret && data.token?.token_code) {
          localStorage.setItem(
            'dwa_browser_active_token',
            JSON.stringify({ code: data.token.token_code, secret: data.tracking_secret, ts: Date.now() })
          );
        }
      } catch {}
      try {
        if ('BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dwa-live-queue');
          ch.postMessage({ type: 'token.created', token: data.token });
          ch.close();
        }
        localStorage.setItem('dwa_queue_ping', String(Date.now()));
      } catch {}
      setFullName('');
      setPhone('');
      setEmail('');
      setNotes('');
      setPassword('');
      setCreateAccount(false);
    } catch {
      setBookError('Connection interrupted. Please check your internet and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#ECEEF0] text-[#0F1012]">
      {/* Fixed monochrome scroll progress indicator */}
      <div className="fixed left-0 top-0 z-50 h-1 w-full bg-transparent pointer-events-none">
        <div
          className="h-full bg-[#0F1012] transition-[width] duration-75"
          style={{ width: `${scrollPct}%` }}
        />
      </div>
      {closures.length > 0 && (
        <div className="w-full bg-[#0F1012] border-b border-white/15 text-white">
          <div className="mx-auto flex max-w-[1380px] flex-col gap-1.5 px-4 py-2.5 text-center sm:flex-row sm:items-center sm:justify-center sm:gap-3 sm:px-6">
            <span className="inline-flex w-fit mx-auto sm:mx-0 items-center gap-1.5 rounded-full bg-[#E3F574] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0F1012]">
              Clinic Notice
            </span>
            <div className="text-xs font-semibold leading-snug text-neutral-100 sm:text-[13px]">
              {closures.map((c, idx) => {
                const startTxt = c.start_time ? `${c.start_date} ${c.start_time}` : c.start_date;
                const endTxt = c.end_time ? `${c.end_date} ${c.end_time}` : c.end_date;
                const branchTxt = c.branch === 'Both Branches' ? 'our dental clinic (both branches)' : `${c.branch} dental clinic`;
                return (
                  <span key={c.id || idx} className={idx > 0 ? 'block sm:inline sm:ml-4' : ''}>
                    For <strong className="text-[#E3F574]">{c.reason}</strong>, {branchTxt} will be closed from{' '}
                    <strong className="tabular-nums text-white">{startTxt}</strong> to{' '}
                    <strong className="tabular-nums text-white">{endTxt}</strong>.
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <div className="mx-auto max-w-[1380px] space-y-6 px-3 py-3 sm:px-5 sm:py-5 lg:space-y-8">
        {/* 1. BLACK & WHITE LUXURY HERO */}
        <section
          id="top"
          className="relative overflow-hidden rounded-[28px] bg-[#0F1012] text-white shadow-xl sm:rounded-[36px]"
        >
          <div className="pointer-events-none absolute inset-0">
            <img
              src="/images/hero-tooth.jpg"
              alt="Monochrome ceramic dental implant restored by specialists"
              className="animate-hero-right animate-hero-float h-full w-full object-cover object-right opacity-95 md:object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F1012] via-[#0F1012]/72 to-transparent lg:from-[#0F1012]/90 lg:via-[#0F1012]/35" />
          </div>

          {/* Floating Navbar */}
          <header className="relative z-20 flex items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8">
            <a href="#top" className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-xs font-extrabold tracking-tight text-[#0F1012]">
                DW
              </span>
              <span className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                DWA Lahore
              </span>
            </a>

            <nav className="hidden items-center gap-1 rounded-full border border-white/15 bg-black/50 px-2 py-1.5 text-sm font-medium text-white/90 backdrop-blur-md lg:flex">
              <a href="#treatments" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Treatments
              </a>
              <a href="#doctors" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Doctors
              </a>
              <a href="#process" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Process
              </a>
              <a href="#reviews" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Reviews
              </a>
              <a href="#branches" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Branches
              </a>
              <Link href="/track" className="rounded-full px-4 py-1.5 transition hover:bg-white/10">
                Track
              </Link>
              <Link
                href="/my-bookings"
                className="rounded-full px-4 py-1.5 transition hover:bg-white/10"
              >
                Account
              </Link>
            </nav>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => jumpToBook()}
                className="hidden items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#0F1012] transition hover:bg-neutral-200 sm:inline-flex"
              >
                Book Token
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setMobileMenu((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white lg:hidden"
                aria-label="Toggle menu"
              >
                {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </header>

          {mobileMenu && (
            <div className="relative z-30 mx-6 mt-3 rounded-2xl border border-white/15 bg-[#181A1C] p-4 text-white shadow-2xl lg:hidden">
              <div className="flex flex-col gap-3 text-sm font-semibold">
                <a href="#treatments" onClick={() => setMobileMenu(false)}>
                  Treatments
                </a>
                <a href="#doctors" onClick={() => setMobileMenu(false)}>
                  Doctors
                </a>
                <a href="#process" onClick={() => setMobileMenu(false)}>
                  Process
                </a>
                <a href="#reviews" onClick={() => setMobileMenu(false)}>
                  Reviews
                </a>
                <a href="#branches" onClick={() => setMobileMenu(false)}>
                  Branches
                </a>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Link
                    href="/track"
                    className="rounded-full border border-white/20 py-2 text-center text-xs"
                  >
                    Track Token
                  </Link>
                  <Link
                    href="/my-bookings"
                    className="rounded-full border border-white/20 py-2 text-center text-xs"
                  >
                    Account
                  </Link>
                </div>
                <button
                  onClick={() => jumpToBook()}
                  className="rounded-full bg-white py-2.5 text-xs font-bold text-[#0F1012]"
                >
                  Book Live Token
                </button>
              </div>
            </div>
          )}

          {/* Hero Content */}
          <div className="relative z-10 grid min-h-[560px] items-center gap-10 px-6 pb-16 pt-12 sm:min-h-[640px] sm:px-10 lg:grid-cols-12 lg:pb-20 lg:pt-14">
            <div className="animate-hero-left lg:col-span-6">
              <h1 className="text-5xl font-extrabold leading-[1.03] tracking-tight sm:text-6xl lg:text-[72px]">
                <span className="hero-shimmer-text">
                Restore
                <br />
                Your True
                <br />
                <span className="inline-flex flex-wrap items-center gap-3">
                  Smile
                </span>{' '}
                  <span className="inline-flex items-center -space-x-2.5 align-middle">
                    <img
                      src="/images/dr-saad.jpg"
                      alt="Dr. Saad Naveed"
                      className="h-11 w-11 rounded-full border-2 border-[#0F1012] object-cover object-top grayscale sm:h-12 sm:w-12"
                    />
                    <img
                      src="/images/dr-ramsha.jpg"
                      alt="Dr. Ramsha"
                      className="h-11 w-11 rounded-full border-2 border-[#0F1012] object-cover object-top grayscale sm:h-12 sm:w-12"
                    />
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#0F1012] bg-white text-xs font-extrabold text-[#0F1012] sm:h-12 sm:w-12">
                      +226
                    </span>
                  </span>
                </span>
              </h1>

              <p className="mt-6 max-w-md text-base leading-relaxed text-neutral-300 sm:text-[17px]">
                Dental Works &amp; Aesthetics Lahore. Painless implants, veneers, aligners, and root
                canals backed by a real-time daily online token system.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => jumpToBook()}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-bold text-[#0F1012] transition hover:bg-neutral-200"
                >
                  Book Live Token
                  <ArrowUpRight className="h-4 w-4" />
                </button>
                <Link
                  href="/track"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 px-6 py-3.5 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10"
                >
                  Track Your Token
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

            </div>

            <div className="hidden lg:col-span-6 lg:block" />
          </div>

          {/* Rotating Monochrome Circular Consultation Badge */}
          <button
            onClick={() => jumpToBook()}
            aria-label="Book your consultation"
            className="group absolute bottom-6 right-6 z-20 flex h-24 w-24 items-center justify-center rounded-full bg-white text-[#0F1012] shadow-2xl transition hover:scale-105 sm:bottom-8 sm:left-1/2 sm:right-auto sm:h-28 sm:w-28 sm:-translate-x-1/2"
          >
            <svg viewBox="0 0 120 120" className="animate-spin-slow absolute inset-0 h-full w-full p-1.5">
              <defs>
                <path
                  id="bookCircleBw"
                  d="M 60,60 m -42,0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
                />
              </defs>
              <text fill="#0F1012" fontSize="10.2" fontWeight="700" letterSpacing="1.6">
                <textPath href="#bookCircleBw">• BOOK YOUR CONSULTATION • BOOK NOW</textPath>
              </text>
            </svg>
            <ArrowUpRight className="h-7 w-7 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </section>

        {/* 2. LIVE QUEUE DESK & CLINIC NUMBERS (Rounded Card Strip) */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div data-anim="left" className="flex flex-col justify-between rounded-[28px] bg-[#0F1012] p-8 text-white shadow-sm lg:col-span-5 sm:rounded-[32px]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-neutral-300">
                <Clock className="h-3.5 w-3.5" />
                Live Queue Desk
              </span>
              <span className="text-xs font-semibold text-neutral-400">PKT Daily Reset</span>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <div className="text-[11px] text-neutral-400">Now Serving</div>
                <div className="tabular-nums mt-1 text-xl font-extrabold text-white">
                  {queue?.now_serving || 'DL Live'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">Waiting</div>
                <div className="tabular-nums mt-1 text-xl font-extrabold text-white">
                  {queue ? queue.waiting_count : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">Avg Wait</div>
                <div className="tabular-nums mt-1 text-xl font-extrabold text-white">
                  {queue ? `${queue.avg_wait_min}m` : '—'}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-3 lg:col-span-7">
            <div data-anim="flip-up" className="d-1 flex flex-col justify-between rounded-[28px] bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:rounded-[32px]">
              <div className="tabular-nums text-4xl font-extrabold text-[#0F1012]">226+</div>
              <div className="mt-4 text-sm font-bold text-[#0F1012]">Google Reviews</div>
              <div className="mt-1 text-xs text-[#646B70]">4.9 DHA · 4.8 Model Town</div>
            </div>
            <div data-anim="zoom" className="d-2 flex flex-col justify-between rounded-[28px] bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:rounded-[32px]">
              <div className="tabular-nums text-4xl font-extrabold text-[#0F1012]">15+</div>
              <div className="mt-4 text-sm font-bold text-[#0F1012]">Years Experience</div>
              <div className="mt-1 text-xs text-[#646B70]">Implant &amp; Restorative Lead</div>
            </div>
            <div data-anim="right" className="d-3 flex flex-col justify-between rounded-[28px] bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:rounded-[32px]">
              <div className="tabular-nums text-4xl font-extrabold text-[#0F1012]">2</div>
              <div className="mt-4 text-sm font-bold text-[#0F1012]">Lahore Branches</div>
              <div className="mt-1 text-xs text-[#646B70]">Same-Day Token Sync</div>
            </div>
          </div>
        </section>

        {/* 3. DWA LAHORE TREATMENTS (Rounded Monochrome Cards) */}
        <section
          id="treatments"
          data-anim="clip-up"
          className="rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#6A7276]">
                Signature Treatments
              </div>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F1012] sm:text-5xl">
                Our Dental Services
              </h2>
            </div>
            <button
              onClick={() => jumpToBook()}
              className="inline-flex items-center gap-2 rounded-full bg-[#0F1012] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-neutral-800"
            >
              Book Consultation
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {services.map((svc, idx) => (
              <div
                key={svc.id}
                onClick={() => jumpToBook({ serviceId: svc.id })}
                data-anim={['left', 'right', 'diag-left', 'diag-right'][idx % 4]}
                className={`d-${(idx % 4) + 1} group cursor-pointer overflow-hidden rounded-[26px] border border-black/10 bg-[#F7F8F9] transition duration-300 hover:-translate-y-1.5 hover:bg-[#0F1012] hover:text-white hover:shadow-2xl`}
              >
                <div className="grid sm:grid-cols-12">
                  <div className="overflow-hidden sm:col-span-5">
                    <img
                      src={svc.image_url}
                      alt={svc.name}
                      className="h-56 w-full object-cover transition duration-500 group-hover:scale-105 sm:h-full"
                    />
                  </div>
                  <div className="flex flex-col justify-between p-6 sm:col-span-7">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="rounded-full bg-black/8 px-3 py-1 text-[11px] font-bold group-hover:bg-white/15">
                          {svc.category}
                        </span>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F1012] text-white transition group-hover:bg-white group-hover:text-[#0F1012]">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                      <h3 className="mt-4 text-xl font-extrabold leading-snug">{svc.name}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#5A6266] group-hover:text-neutral-300 sm:text-sm">
                        {svc.description}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-black/10 pt-4 text-xs font-bold group-hover:border-white/15">
                      <span className="tabular-nums">{formatPkr(svc.price_pkr)}</span>
                      <span className="text-[#646B70] group-hover:text-neutral-300">
                        {svc.duration_min} mins
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. SPECIALISTS (Our Real Doctors) */}
        <section id="doctors" className="space-y-8">
          <div data-anim="up" className="rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[34px] sm:p-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#6A7276]">
                  Meet Our Specialists
                </div>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F1012] sm:text-5xl">
                  Our Dental Team
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#5A6266]">
                Experienced specialists dedicated to painless implants, clear aligners, and natural smile aesthetics across both Lahore branches.
              </p>
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
          {doctors.map((doc, idx) => (
            <div
              key={doc.id}
              data-anim={idx % 2 === 0 ? 'slide-rot-l' : 'slide-rot-r'}
              className={`d-${idx + 1} group flex flex-col overflow-hidden rounded-[28px] bg-[#0F1012] text-white shadow-sm transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl sm:flex-row sm:rounded-[34px]`}
            >
              <div className="overflow-hidden sm:w-56 sm:shrink-0">
                <img
                  src={doc.image_url}
                  alt={doc.name}
                  className="h-72 w-full object-cover object-top transition duration-500 group-hover:scale-105 sm:h-full"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-7 sm:p-8">
                <div>
                  <span className="inline-block rounded-full border border-white/20 px-3 py-1 text-[11px] font-bold text-neutral-300">
                    {doc.branch === 'Both' ? 'DHA Phase 5 & Model Town' : doc.branch}
                  </span>
                  <h3 className="mt-4 text-2xl font-extrabold">{doc.name}</h3>
                  <div className="mt-1 text-sm font-semibold text-neutral-300">{doc.role_title}</div>
                  <div className="mt-0.5 text-xs text-neutral-400">{doc.qualifications}</div>
                  <p className="mt-4 text-sm leading-relaxed text-neutral-300">{doc.bio}</p>
                </div>
                <button
                  onClick={() => jumpToBook({ doctorId: doc.id })}
                  className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#0F1012] transition hover:bg-neutral-200"
                >
                  Book with {doc.name.split(' ').slice(0, 2).join(' ')}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          </div>
        </section>

        {/* 4B. FEATURED CLINIC VISITS (Understated 2-Card Editorial Section) */}
        <section
          id="in-our-chair"
          data-anim="up"
          className="rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6A7276]">
                Clinic Moments
              </div>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F1012] sm:text-5xl">
                In Our Chair
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#5A6266]">
              Quiet confidence built on real clinic visits, gentle technique, and natural aesthetic results at DWA Lahore.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <article
              data-anim="left"
              className="group overflow-hidden rounded-[28px] bg-[#0F1012] text-white shadow-sm sm:rounded-[34px]"
            >
              <div className="overflow-hidden">
                <img
                  src="/images/featured-kubra.jpg"
                  alt="Kubra Khan visiting Dr. Saad Naveed and Dr. Ramsha at DWA Lahore"
                  className="h-[380px] w-full object-cover object-top transition duration-500 group-hover:scale-105 sm:h-[420px]"
                />
              </div>
              <div className="p-7 sm:p-8">
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Patient Visit · DHA Phase 5
                </div>
                <h3 className="mt-2 text-2xl font-extrabold">Kubra Khan</h3>
                <p className="mt-3 text-sm leading-relaxed text-neutral-300">
                  &ldquo;Best dental experience ever! The team was professional and friendly, and the results were amazing. Dr. Saad and his staff made me feel at ease.&rdquo;
                </p>
              </div>
            </article>

            <article
              data-anim="right"
              className="group overflow-hidden rounded-[28px] bg-[#0F1012] text-white shadow-sm sm:rounded-[34px]"
            >
              <div className="overflow-hidden">
                <img
                  src="/images/featured-clinic-care.jpg"
                  alt="Dr. Saad Naveed during a gentle dental consultation at DWA Lahore"
                  className="h-[380px] w-full object-cover object-center transition duration-500 group-hover:scale-105 sm:h-[420px]"
                />
              </div>
              <div className="p-7 sm:p-8">
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  In-Chair Care · Specialist Team
                </div>
                <h3 className="mt-2 text-2xl font-extrabold">Dr. Saad Naveed</h3>
                <p className="mt-3 text-sm leading-relaxed text-neutral-300">
                  &ldquo;Calm, modern, and unhurried consultations where every patient receives personal attention with zero rush and painless precision.&rdquo;
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* 5. HOW ONLINE TOKEN WORKS (3 Steps) */}
        <section
          id="process"
          data-anim="up"
          className="rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6A7276]">
              Simple Clinic Workflow
            </div>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F1012] sm:text-5xl">
              How Your Live Token Works
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map((st, idx) => (
              <div
                key={st.num}
                data-anim={['left', 'flip-up', 'right'][idx % 3]}
                className={`d-${idx + 1} group overflow-hidden rounded-[26px] border border-black/10 bg-[#F7F8F9] transition duration-300 hover:-translate-y-1.5 hover:shadow-lg`}
              >
                <div className="overflow-hidden">
                  <img
                    src={siteSettings[`img_step_${idx + 1}`] || st.image}
                    alt={st.title}
                    className="h-56 w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-6">
                  <div className="tabular-nums inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#0F1012] text-xs font-extrabold text-white">
                    {st.num}
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-[#0F1012]">{st.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5A6266]">{st.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. SMILE TRANSFORMATIONS & VERIFIED PATIENT REVIEWS */}
        <section
          id="reviews"
          data-anim="curtain"
          className="rounded-[28px] bg-[#0F1012] p-7 text-white shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                Real Patient Outcomes
              </div>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">
                Smiles &amp; Verified Reviews
              </h2>
            </div>
            <span className="rounded-full border border-white/20 px-4 py-1.5 text-xs font-semibold text-neutral-300">
              226+ Verified Google Reviews
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {SMILES.map((s, idx) => (
              <div
                key={s.label}
                data-anim={['left', 'zoom', 'right'][idx % 3]}
                className={`d-${idx + 1} group overflow-hidden rounded-[24px] border border-white/10 bg-[#17191C] transition hover:-translate-y-1`}
              >
                <div className="overflow-hidden">
                  <img
                    src={siteSettings[`img_smile_${idx + 1}`] || s.image}
                    alt={s.label}
                    className="h-64 w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  <div className="text-[11px] font-bold text-neutral-400">{s.meta}</div>
                  <div className="mt-1 text-lg font-extrabold">{s.label}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-300">{s.note}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {REVIEWS.map((rev, idx) => (
              <div key={rev.name} data-anim="flip-up" className={`d-${idx + 1} rounded-[24px] bg-white p-6 text-[#0F1012]`}>
                <div className="flex items-center gap-3">
                  <img
                    src={rev.avatar}
                    alt={rev.name}
                    className="h-11 w-11 rounded-full object-cover"
                  />
                  <div>
                    <div className="text-sm font-bold">{rev.name}</div>
                    <div className="text-[11px] text-[#646B70]">{rev.role}</div>
                  </div>
                </div>
                <div className="mt-3 flex gap-0.5 text-[#0F1012]">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#4B5357]">{rev.quote}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. TWO LAHORE BRANCHES */}
        <section id="branches" className="grid gap-6 md:grid-cols-2">
          <div data-anim="left" className="flex flex-col justify-between rounded-[28px] bg-white p-8 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:rounded-[34px]">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-2xl font-extrabold text-[#0F1012]">DHA Phase 5</h3>
                <span className="rounded-full bg-[#0F1012] px-3 py-1 text-xs font-bold text-white">
                  4.9 / 5 (126)
                </span>
              </div>
              <p className="mt-4 text-sm text-[#5A6266]">
                148, Sector C, Commercial Area, DHA Phase 5, Lahore 54000
              </p>
              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#0F1012]">
                <Clock className="h-4 w-4" />
                Mon–Sat: 11:00 AM – 7:00 PM · Sunday Closed
              </div>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => jumpToBook({ branch: 'DHA Phase 5' })}
                className="rounded-full bg-[#0F1012] px-5 py-2.5 text-xs font-bold text-white hover:bg-neutral-800"
              >
                Book DHA Token
              </button>
              <a
                href="https://wa.me/923249400054"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-black/20 px-5 py-2.5 text-xs font-bold text-[#0F1012]"
              >
                WhatsApp Clinic
              </a>
            </div>
          </div>

          <div data-anim="right" className="flex flex-col justify-between rounded-[28px] bg-white p-8 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:rounded-[34px]">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-2xl font-extrabold text-[#0F1012]">Model Town</h3>
                <span className="rounded-full bg-[#0F1012] px-3 py-1 text-xs font-bold text-white">
                  4.8 / 5 (100)
                </span>
              </div>
              <p className="mt-4 text-sm text-[#5A6266]">
                Shop No. 14, 15, C Block, Bank Square Market, Model Town, Lahore 54000
              </p>
              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#0F1012]">
                <Clock className="h-4 w-4" />
                Mon–Sat: 4:00 PM – 9:00 PM · Sunday Closed
              </div>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => jumpToBook({ branch: 'Model Town' })}
                className="rounded-full bg-[#0F1012] px-5 py-2.5 text-xs font-bold text-white hover:bg-neutral-800"
              >
                Book Model Town Token
              </button>
              <a
                href="https://wa.me/923249400054"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-black/20 px-5 py-2.5 text-xs font-bold text-[#0F1012]"
              >
                WhatsApp Clinic
              </a>
            </div>
          </div>
        </section>

        {/* 8. BOOK ONLINE — LIVE INLINE TOKEN FORM */}
        <section
          id="book-online"
          data-anim="up"
          className="rounded-[28px] bg-white p-6 shadow-sm sm:rounded-[36px] sm:p-10 lg:p-12"
        >
          <div className="grid items-stretch gap-10 lg:grid-cols-12">
            <div data-anim="curtain" className="overflow-hidden rounded-[24px] bg-[#ECEEF0] lg:col-span-5">
              <img
                src={siteSettings.img_clinic_branch || '/images/hero-clinic.jpg'}
                alt="DWA Lahore clinic interior"
                className="h-[340px] w-full object-cover lg:h-full"
              />
            </div>

            <div data-anim="right" className="d-1 flex flex-col justify-center lg:col-span-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-[#0F1012] sm:text-5xl">
                  Book Live
                  <br />
                  Token
                </h2>
                <p className="max-w-[230px] text-xs leading-relaxed text-[#646B70]">
                  Instant DL DD-MM-001 number synced directly with the clinic admin queue.
                </p>
              </div>

              {issuedToken ? (
                <div className="mt-8 space-y-5">
                  <div className="rounded-[24px] bg-[#0F1012] p-8 text-center text-white">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0F1012]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Token Confirmed
                    </div>
                    <div className="tabular-nums mt-4 text-4xl font-extrabold tracking-wider sm:text-5xl">
                      {issuedToken.token_code}
                    </div>
                    <div className="mt-2 text-xs text-neutral-400">
                      {issuedToken.token_date} · {issuedToken.branch}
                    </div>
                  </div>

                  <div className="grid gap-3 rounded-[20px] border border-black/10 bg-[#F7F8F9] p-5 text-sm sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] text-[#646B70]">Patient</div>
                      <div className="font-bold">{issuedToken.patient_name}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#646B70]">Doctor</div>
                      <div className="font-bold">{issuedToken.doctor_name || 'Assigned at desk'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#646B70]">Treatment</div>
                      <div className="font-bold">{issuedToken.service_name || 'Consultation'}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={issuedToken.tracking_url || `/track?code=${encodeURIComponent(issuedToken.token_code)}`}
                      className="flex-1 rounded-full bg-[#0F1012] py-3.5 text-center text-xs font-bold text-white"
                    >
                      Track Live Status
                    </Link>
                    <a
                      href={`https://wa.me/923249400054?text=${encodeURIComponent(
                        `Hi DWA Lahore, my online token is ${issuedToken.token_code} (${issuedToken.branch}) for ${issuedToken.patient_name}.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 rounded-full border border-black/20 py-3.5 text-center text-xs font-bold text-[#0F1012]"
                    >
                      Confirm on WhatsApp
                    </a>
                    <button
                      onClick={() => setIssuedToken(null)}
                      className="w-full py-2 text-xs font-semibold text-[#5A6266] hover:text-[#0F1012]"
                    >
                      Book Another Token
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBookSubmit} className="mt-7 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    {['DHA Phase 5', 'Model Town'].map((b) => (
                      <button
                        type="button"
                        key={b}
                        onClick={() => setBranch(b)}
                        className={`rounded-full border py-2.5 text-xs font-bold transition ${
                          branch === b
                            ? 'border-[#0F1012] bg-[#0F1012] text-white'
                            : 'border-black/15 bg-[#F7F8F9] text-[#0F1012] hover:border-black/40'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Full Name *
                      </label>
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Ali Raza"
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        WhatsApp / Phone *
                      </label>
                      <input
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0300 1234567"
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Treatment
                      </label>
                      <select
                        value={selectedServiceId}
                        onChange={(e) => setSelectedServiceId(e.target.value)}
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      >
                        {services.map((s) => (
                          <option key={s.id} value={String(s.id)}>
                            {s.name} ({formatPkr(s.price_pkr)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Doctor
                      </label>
                      <select
                        required
                        value={selectedDoctorId}
                        onChange={(e) => setSelectedDoctorId(e.target.value)}
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Preferred Date *
                      </label>
                      <input
                        required
                        type="date"
                        min={getPktInfo().dateStr}
                        max={addDaysStr(getPktInfo().dateStr, 30)}
                        value={preferredDate}
                        onChange={(e) => {
                          setPreferredDate(e.target.value);
                          setBookError('');
                        }}
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      />
                      {isDateSunday(preferredDate) ? (
                        <p className="mt-1 text-[11px] font-semibold text-amber-700">
                          Closed on Sundays. Pick Monday–Saturday.
                        </p>
                      ) : preferredDate === getPktInfo().dateStr &&
                        isBranchEndedForDate('DHA Phase 5', preferredDate) &&
                        isBranchEndedForDate('Model Town', preferredDate) ? (
                        <p className="mt-1 text-[11px] font-semibold text-red-600">
                          Today&apos;s clinic hours have ended. Please choose tomorrow.
                        </p>
                      ) : preferredDate === getPktInfo().dateStr &&
                        isBranchEndedForDate(branch, preferredDate) ? (
                        <p className="mt-1 text-[11px] font-semibold text-amber-700">
                          {branch} hours ended today — pick another date or branch.
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Email (optional)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#0F1012]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                      Notes (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Tooth pain, preferred time, etc."
                      className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#0F1012]"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[#F4F5F7] px-4 py-3 text-xs font-semibold text-[#0F1012]">
                    <input
                      type="checkbox"
                      checked={createAccount}
                      onChange={(e) => setCreateAccount(e.target.checked)}
                      className="accent-[#0F1012]"
                    />
                    Create patient account to view visit history
                  </label>

                  {createAccount && (
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Set account password (min 6 characters)"
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 pr-11 text-sm outline-none focus:border-[#0F1012]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#646B70] hover:text-[#0F1012]"
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  )}

                  {bookError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                      {bookError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-full bg-[#0F1012] py-4 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:opacity-60"
                  >
                    {submitting ? 'Generating Live Token...' : 'Issue Live Token'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer data-anim="up" className="rounded-[28px] bg-[#0F1012] px-7 py-12 text-white sm:rounded-[36px] sm:px-12">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0F1012]">
                  DW
                </span>
                <span className="text-lg font-extrabold">Dental Works &amp; Aesthetics</span>
              </div>
              <div className="mt-5 space-y-2 text-xs text-neutral-400">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                  <span>DHA Phase 5: 148, Sector C, Commercial Area, Lahore</span>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                  <span>Model Town: Shop 14–15, C Block, Bank Square Market, Lahore</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-white" />
                  <a href="https://wa.me/923249400054" className="font-semibold text-white">
                    +92 324 9400054
                  </a>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-neutral-500">Patients</div>
              <ul className="mt-3 space-y-2 text-sm text-neutral-300">
                <li>
                  <button onClick={() => jumpToBook()} className="hover:text-white">
                    Book Live Token
                  </button>
                </li>
                <li>
                  <Link href="/track" className="hover:text-white">
                    Track Token
                  </Link>
                </li>
                <li>
                  <Link href="/my-bookings" className="hover:text-white">
                    Patient Account
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-bold text-neutral-500">Clinic Desk</div>
              <ul className="mt-3 space-y-2 text-sm text-neutral-300">
                <li>
                  <a href="#treatments" className="hover:text-white">
                    Treatments
                  </a>
                </li>
                <li>
                  <a href="#doctors" className="hover:text-white">
                    Doctors
                  </a>
                </li>
                <li>
                  <Link href="/control" className="inline-flex items-center gap-1.5 hover:text-white">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin Panel (/control)
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-neutral-500">
            <span>© {new Date().getFullYear()} Dental Works &amp; Aesthetics (DWA Lahore). All rights reserved.</span>
            <div className="flex items-center gap-5">
              <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-white">Terms &amp; Token Policy</Link>
            </div>
          </div>
        </footer>
      </div>

      {/* Clean, Minimal Branch Selection Popup */}
      {branchConfirmOpen && (() => {
        const dhaClosed = isBranchEndedForDate('DHA Phase 5', preferredDate);
        const mtClosed = isBranchEndedForDate('Model Town', preferredDate);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-[28px] bg-white p-6 text-[#0F1012] shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-extrabold tracking-tight">Select a branch</h3>
                <button
                  type="button"
                  onClick={() => setBranchConfirmOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#646B70] transition hover:bg-neutral-100 hover:text-[#0F1012]"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-[#646B70]">Date: {preferredDate}</p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={dhaClosed}
                  onClick={() => finalizeBooking('DHA Phase 5')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    dhaClosed
                      ? 'cursor-not-allowed border-black/5 bg-neutral-50 opacity-50'
                      : branch === 'DHA Phase 5'
                      ? 'border-[#0F1012] bg-[#0F1012] text-white'
                      : 'border-black/10 bg-white hover:border-[#0F1012]'
                  }`}
                >
                  <div className="text-sm font-extrabold">DHA Phase 5</div>
                  <div className={`mt-1 text-[11px] font-medium ${!dhaClosed && branch === 'DHA Phase 5' ? 'text-neutral-300' : 'text-[#646B70]'}`}>
                    {dhaClosed ? 'Hours ended' : '11 AM – 7 PM'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={mtClosed}
                  onClick={() => finalizeBooking('Model Town')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    mtClosed
                      ? 'cursor-not-allowed border-black/5 bg-neutral-50 opacity-50'
                      : branch === 'Model Town'
                      ? 'border-[#0F1012] bg-[#0F1012] text-white'
                      : 'border-black/10 bg-white hover:border-[#0F1012]'
                  }`}
                >
                  <div className="text-sm font-extrabold">Model Town</div>
                  <div className={`mt-1 text-[11px] font-medium ${!mtClosed && branch === 'Model Town' ? 'text-neutral-300' : 'text-[#646B70]'}`}>
                    {mtClosed ? 'Hours ended' : '4 PM – 9 PM'}
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setBranchConfirmOpen(false)}
                className="mt-4 w-full py-2 text-xs font-semibold text-[#646B70] transition hover:text-[#0F1012]"
              >
                Cancel
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
