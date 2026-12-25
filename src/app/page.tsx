'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Star,
  UserCheck,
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
  watermark_text: string;
  accent_bg: string;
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
  ahead_count?: number;
}

const FALLBACK_DOCTORS: Doctor[] = [
  {
    id: 1,
    name: 'Dr. Saad Naveed',
    role_title: 'Lead Dentist & Implantologist',
    qualifications: 'BDS, MCPS, C.Implants',
    bio: '15+ years experience in painless implants, root canals, and full-mouth restorative care at DHA Phase 5 and Model Town.',
    branch: 'Both',
    image_url: '/images/dr-saad.jpg',
  },
  {
    id: 2,
    name: 'Dr. Ramsha',
    role_title: 'Orthodontist & Cosmetic Dentist',
    qualifications: 'MCPS (R) Orthodontist',
    bio: 'Specializing in discreet clear aligners, modern braces, pediatric dentistry, and natural cosmetic smile design.',
    branch: 'Both',
    image_url: '/images/dr-ramsha.jpg',
  },
];

const FALLBACK_SERVICES: Service[] = [
  {
    id: 1,
    name: 'Root Canal & Fillings',
    category: 'General Dentistry',
    watermark_text: 'ROOT CANAL',
    accent_bg: 'radial-gradient(circle at 68% 42%, #235861 0%, #0E2A2F 68%)',
    description:
      'Precision painless rotary cleaning and shade-matched composite restorations designed to save your natural tooth comfortably in fewer visits.',
    duration_min: 45,
    price_pkr: 12000,
    image_url: '/images/root-canal.jpg',
  },
  {
    id: 2,
    name: 'Dental Implants & Oral Surgery',
    category: 'Surgical Procedure',
    watermark_text: 'IMPLANTS',
    accent_bg: 'radial-gradient(circle at 68% 42%, #37474F 0%, #111D22 68%)',
    description:
      'Permanent biocompatible titanium fixtures and lifelike porcelain crowns placed with calm precision by Dr. Saad Naveed.',
    duration_min: 60,
    price_pkr: 85000,
    image_url: '/images/implants.jpg',
  },
  {
    id: 3,
    name: 'Cosmetic Veneers & Whitening',
    category: 'Cosmetic Dentistry',
    watermark_text: 'VENEERS',
    accent_bg: 'radial-gradient(circle at 68% 42%, #6A5236 0%, #241B12 70%)',
    description:
      'Ultra-thin porcelain veneers and sensitivity-free teeth whitening carefully calibrated to suit your natural skin tone and smile line.',
    duration_min: 45,
    price_pkr: 25000,
    image_url: '/images/veneers.jpg',
  },
  {
    id: 4,
    name: 'Orthodontics & Clear Aligners',
    category: 'Orthodontics',
    watermark_text: 'ALIGNERS',
    accent_bg: 'radial-gradient(circle at 68% 42%, #274463 0%, #0E1C2B 70%)',
    description:
      'Discreet clear aligners and comfortable low-profile braces crafted for predictable teeth straightening for teens and adults.',
    duration_min: 30,
    price_pkr: 15000,
    image_url: '/images/step-plan.jpg',
  },
];

const PROCESS_STEPS = [
  {
    num: '01',
    title: 'Book a Live Token Online',
    desc: 'Pick your Lahore branch, preferred doctor, and treatment in under a minute. You receive an instant DL token number with live queue tracking.',
    detail: 'Same-day sequence shared with reception',
    image: '/images/step-book.jpg',
  },
  {
    num: '02',
    title: 'Digital Assessment & Clear Plan',
    desc: 'Walk in near your turn, not an hour early. Your dentist walks you through scans, realistic timelines, and transparent PKR pricing before starting.',
    detail: 'No surprise charges, no rushed decisions',
    image: '/images/step-plan.jpg',
  },
  {
    num: '03',
    title: 'Painless Care & Follow-Up',
    desc: 'Modern anesthesia and gentle clinical techniques keep every visit calm. Your full token and treatment record stay accessible in your patient account.',
    detail: 'Follow-up care on WhatsApp when needed',
    image: '/images/step-care.jpg',
  },
];

const SMILES = [
  {
    image: '/images/smile-1.jpg',
    label: 'Porcelain Veneers',
    duration: '2 Clinical Visits',
    note: 'Natural translucency matched to original enamel shade.',
  },
  {
    image: '/images/smile-2.jpg',
    label: 'Implant Crown Restoration',
    duration: 'Full Bite Restored',
    note: 'Seamless alignment and long-term chewing comfort.',
  },
  {
    image: '/images/smile-3.jpg',
    label: 'Clear Aligner Finishing',
    duration: 'Custom Arch Plan',
    note: 'Balanced smile arc without bulky metal brackets.',
  },
];

const REVIEWS = [
  {
    name: 'Kubra Khan',
    tag: 'Verified Patient',
    quote:
      'Such a calm, spotless clinic. Everything was explained clearly before treatment started, and I never felt rushed.',
  },
  {
    name: 'Mirza Gohar Rasheed',
    tag: 'Verified Patient',
    quote:
      'Professional team and genuine care at both visits. Dr. Saad makes complicated procedures feel completely effortless.',
  },
  {
    name: 'Merub Ali',
    tag: 'Verified Patient',
    quote:
      'Love how gentle and aesthetic-focused the clinic is. My whitening and finishing looked natural, never overdone.',
  },
];

const MARQUEE_ITEMS = [
  '4.9 / 5 DHA Phase 5 (126 Reviews)',
  '4.8 / 5 Model Town (100 Reviews)',
  'Live Online Token Booking',
  '15+ Years Implantology',
  'Painless Root Canal Care',
  'Digital Smile Design',
  'Clear Aligners & Braces',
  'Same-Day Queue Updates',
];

function formatPkr(amount: number) {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export default function HomePage() {
  const [doctors, setDoctors] = useState<Doctor[]>(FALLBACK_DOCTORS);
  const [services, setServices] = useState<Service[]>(FALLBACK_SERVICES);
  const [queue, setQueue] = useState<QueueSummary | null>(null);
  const [activeSvcIdx, setActiveSvcIdx] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Booking drawer state
  const [bookingOpen, setBookingOpen] = useState(false);
  const [branch, setBranch] = useState('DHA Phase 5');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('1');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('1');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [createAccount, setCreateAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
        if (data.queue) {
          setQueue(data.queue);
        }
      })
      .catch(() => {
        // Keep curated fallback data for visual preview
      });
    return () => {
      active = false;
    };
  }, []);

  const currentSvc = services[activeSvcIdx] || FALLBACK_SERVICES[0];

  const openBooking = (opts?: { serviceId?: number; doctorId?: number; branch?: string }) => {
    setBookError('');
    setIssuedToken(null);
    if (opts?.serviceId) setSelectedServiceId(String(opts.serviceId));
    if (opts?.doctorId) setSelectedDoctorId(String(opts.doctorId));
    if (opts?.branch) setBranch(opts.branch);
    setBookingOpen(true);
    setMobileMenu(false);
  };

  const prevService = () => {
    setActiveSvcIdx((i) => (i - 1 + services.length) % services.length);
  };
  const nextService = () => {
    setActiveSvcIdx((i) => (i + 1) % services.length);
  };

  const selectedServiceObj = useMemo(
    () => services.find((s) => String(s.id) === selectedServiceId) || services[0],
    [services, selectedServiceId]
  );

  async function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBookError('');
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10) {
      setBookError('Please enter your full name and a valid Pakistani phone number.');
      return;
    }
    if (createAccount && password.length < 6) {
      setBookError('Account password must be at least 6 characters.');
      return;
    }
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
          branch,
          notes: notes.trim(),
          create_account: createAccount,
          password: createAccount ? password : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token) {
        setBookError(
          data?.error ||
            'Live booking requires the Cloudflare D1 database binding (DB) to be connected and schema executed.'
        );
        return;
      }
      setIssuedToken(data.token);
      setFullName('');
      setPhone('');
      setEmail('');
      setNotes('');
      setPassword('');
      setCreateAccount(false);
    } catch {
      setBookError('Could not reach the booking server. Confirm D1 is bound in Cloudflare and retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-ivory text-ink">
      {/* Top sticky navigation */}
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-ivory/95 backdrop-blur-sm">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 py-3.5 lg:px-8">
          <a href="#top" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-sm bg-tealdeep font-serif text-sm font-bold tracking-wider text-brass">
              DW
            </span>
            <div>
              <div className="font-serif text-base font-bold leading-tight text-tealdeep">
                DWA Lahore
              </div>
              <div className="text-[11px] text-slatewarm">Dental Works &amp; Aesthetics</div>
            </div>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-ink/80 lg:flex">
            <a href="#treatments" className="transition hover:text-tealdeep">
              Treatments
            </a>
            <a href="#doctors" className="transition hover:text-tealdeep">
              Specialists
            </a>
            <a href="#process" className="transition hover:text-tealdeep">
              Process
            </a>
            <a href="#smiles" className="transition hover:text-tealdeep">
              Smiles
            </a>
            <a href="#branches" className="transition hover:text-tealdeep">
              Branches
            </a>
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <Link
              href="/track"
              className="rounded-sm border border-ink/20 px-3.5 py-2 text-xs font-semibold text-tealdeep transition hover:border-tealdeep"
            >
              Track Token
            </Link>
            <Link
              href="/my-bookings"
              className="rounded-sm border border-ink/20 px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-tealdeep hover:text-tealdeep"
            >
              Account
            </Link>
            <button
              onClick={() => openBooking()}
              className="rounded-sm bg-tealdeep px-4 py-2 text-xs font-semibold text-ivory transition hover:bg-tealmid"
            >
              Book Token
            </button>
          </div>

          <button
            onClick={() => setMobileMenu((v) => !v)}
            className="rounded-sm border border-ink/15 p-2 text-tealdeep lg:hidden"
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="border-t border-ink/10 bg-ivory px-5 py-4 lg:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-ink">
              <a href="#treatments" onClick={() => setMobileMenu(false)}>
                Treatments
              </a>
              <a href="#doctors" onClick={() => setMobileMenu(false)}>
                Specialists
              </a>
              <a href="#process" onClick={() => setMobileMenu(false)}>
                Process
              </a>
              <a href="#smiles" onClick={() => setMobileMenu(false)}>
                Smiles
              </a>
              <a href="#branches" onClick={() => setMobileMenu(false)}>
                Branches
              </a>
              <div className="mt-2 grid grid-cols-2 gap-2 pt-2">
                <Link
                  href="/track"
                  className="rounded-sm border border-ink/20 py-2.5 text-center text-xs font-semibold text-tealdeep"
                >
                  Track Token
                </Link>
                <Link
                  href="/my-bookings"
                  className="rounded-sm border border-ink/20 py-2.5 text-center text-xs font-semibold text-ink"
                >
                  Account
                </Link>
              </div>
              <button
                onClick={() => openBooking()}
                className="w-full rounded-sm bg-tealdeep py-3 text-xs font-semibold text-ivory"
              >
                Book Live Token
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 1. Full-Bleed Cinematic Hero */}
      <section id="top" className="relative overflow-hidden bg-tealdeep text-ivory">
        <div className="absolute inset-0">
          <img
            src="/images/hero-clinic.jpg"
            alt="Dental Works and Aesthetics Lahore interior"
            className="animate-hero-zoom h-full w-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B2226]/95 via-[#0E2A2F]/75 to-[#0E2A2F]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B2226] via-transparent to-transparent" />
        </div>

        <div className="relative mx-auto max-w-7xl px-5 pb-16 pt-20 md:pb-24 md:pt-28 lg:px-8 lg:pt-32">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-sm border border-brass/40 bg-[#0B2226]/70 px-3.5 py-1.5 text-xs font-medium text-ivory/95">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>
                {queue?.now_serving
                  ? `Now Serving ${queue.now_serving} · ${queue.waiting_count} waiting`
                  : 'Online Token Booking Live · DHA Phase 5 & Model Town'}
              </span>
            </div>

            <h1 className="font-serif text-4xl font-bold leading-[1.12] tracking-tight text-ivory sm:text-5xl lg:text-6xl">
              Precision dentistry with zero waiting-room guesswork.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-ivory/80 sm:text-lg">
              Reserve your live DL token online for Dental Works &amp; Aesthetics in Lahore. Walk in
              for calm, painless implants, root canals, clear aligners, and natural smile design.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <button
                onClick={() => openBooking()}
                className="inline-flex items-center gap-2 rounded-sm bg-brass px-6 py-3.5 text-sm font-semibold text-tealdeep transition hover:bg-[#d1ac73]"
              >
                <CalendarCheck className="h-4 w-4" />
                Book Live Token
              </button>
              <Link
                href="/track"
                className="inline-flex items-center gap-2 rounded-sm border border-ivory/35 px-6 py-3.5 text-sm font-semibold text-ivory transition hover:border-ivory hover:bg-ivory/10"
              >
                Track Your Token
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="https://wa.me/923249400054"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-medium text-ivory/85 transition hover:text-brass"
              >
                <Phone className="h-4 w-4" />
                +92 324 9400054
              </a>
            </div>
          </div>

          {/* Bottom Hero Info Bar */}
          <div className="mt-16 grid gap-4 border-t border-ivory/15 pt-8 sm:grid-cols-3 lg:mt-20">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brass" />
              <div>
                <div className="text-sm font-semibold text-ivory">DHA Phase 5</div>
                <div className="text-xs text-ivory/70">Mon–Sat, 11:00 AM – 7:00 PM · 4.9/5 (126)</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brass" />
              <div>
                <div className="text-sm font-semibold text-ivory">Model Town</div>
                <div className="text-xs text-ivory/70">Mon–Sat, 4:00 PM – 9:00 PM · 4.8/5 (100)</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brass" />
              <div>
                <div className="text-sm font-semibold text-ivory">Same-Day Token Format</div>
                <div className="text-xs text-ivory/70">
                  Daily sequence DL DD-MM-001 synced with reception
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Kinetic Marquee Strip */}
      <div className="overflow-hidden border-b border-ink/10 bg-travertine py-3.5">
        <div className="animate-marquee flex items-center gap-10 whitespace-nowrap text-xs font-semibold tracking-wide text-tealdeep">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-10">
              <span>{item}</span>
              <span className="h-1.5 w-1.5 rounded-full bg-brass" />
            </span>
          ))}
        </div>
      </div>

      {/* 3. Video 2/3 Inspired Color-Shifting Treatment Stage */}
      <section
        id="treatments"
        className="relative overflow-hidden py-20 text-ivory transition-all duration-700 lg:py-28"
        style={{ background: currentSvc.accent_bg }}
      >
        {/* Giant Background Watermark Typography */}
        <div
          key={`wm-${currentSvc.id}`}
          className="animate-watermark-in pointer-events-none absolute left-1/2 top-1/2 select-none whitespace-nowrap font-serif text-[18vw] font-bold leading-none text-ivory lg:text-[14vw]"
          aria-hidden="true"
        >
          {currentSvc.watermark_text || currentSvc.name.split(' ')[0]}
        </div>

        <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="text-xs font-semibold tracking-wider text-brass">
                Signature Clinical Treatments
              </div>
              <h2 className="mt-2 font-serif text-3xl font-bold text-ivory sm:text-4xl">
                Choose care tailored to your smile
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={prevService}
                className="flex h-11 w-11 items-center justify-center rounded-sm border border-ivory/25 text-ivory transition hover:border-ivory hover:bg-ivory/10"
                aria-label="Previous treatment"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                onClick={nextService}
                className="flex h-11 w-11 items-center justify-center rounded-sm border border-ivory/25 text-ivory transition hover:border-ivory hover:bg-ivory/10"
                aria-label="Next treatment"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            key={`stage-${currentSvc.id}`}
            className="animate-stage-in grid items-center gap-12 lg:grid-cols-12"
          >
            {/* Left Copy & Pricing */}
            <div className="lg:col-span-6">
              <div className="inline-block rounded-sm border border-brass/50 px-3 py-1 text-xs font-semibold text-brass">
                {currentSvc.category}
              </div>
              <h3 className="mt-5 font-serif text-3xl font-bold leading-tight text-ivory sm:text-5xl">
                {currentSvc.name}
              </h3>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-ivory/80">
                {currentSvc.description}
              </p>

              <div className="mt-8 grid max-w-md grid-cols-2 gap-4 border-y border-ivory/15 py-5">
                <div>
                  <div className="text-xs text-ivory/60">Starting Consultation / Fee</div>
                  <div className="tabular-nums mt-1 font-serif text-2xl font-bold text-brass">
                    {formatPkr(currentSvc.price_pkr)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-ivory/60">Typical Duration</div>
                  <div className="tabular-nums mt-1 font-serif text-2xl font-bold text-ivory">
                    {currentSvc.duration_min} mins
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  onClick={() => openBooking({ serviceId: currentSvc.id })}
                  className="inline-flex items-center gap-2 rounded-sm bg-brass px-6 py-3.5 text-sm font-semibold text-tealdeep transition hover:bg-[#d1ac73]"
                >
                  Book This Treatment
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#doctors"
                  className="rounded-sm border border-ivory/30 px-5 py-3.5 text-sm font-semibold text-ivory transition hover:bg-ivory/10"
                >
                  Meet Specialists
                </a>
              </div>
            </div>

            {/* Right Floating Visual */}
            <div className="lg:col-span-6">
              <div className="animate-float-y relative mx-auto max-w-lg">
                <div className="overflow-hidden rounded-sm border border-ivory/20 shadow-2xl">
                  <img
                    src={currentSvc.image_url}
                    alt={currentSvc.name}
                    className="h-[360px] w-full object-cover sm:h-[440px]"
                  />
                </div>
                <div className="absolute -bottom-5 -left-4 rounded-sm border border-ink/10 bg-ivory px-5 py-3.5 text-ink shadow-xl sm:-left-6">
                  <div className="text-[11px] font-semibold text-slatewarm">Live Token Queue</div>
                  <div className="tabular-nums mt-0.5 font-serif text-lg font-bold text-tealdeep">
                    {String(activeSvcIdx + 1).padStart(2, '0')} /{' '}
                    {String(services.length).padStart(2, '0')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Thumbnail Selector Strip (Video 3 inspired) */}
          <div className="mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((svc, idx) => {
              const active = idx === activeSvcIdx;
              return (
                <button
                  key={svc.id}
                  onClick={() => setActiveSvcIdx(idx)}
                  className={`flex items-center gap-3.5 rounded-sm border p-3 text-left transition ${
                    active
                      ? 'border-brass bg-ivory/15 text-ivory'
                      : 'border-ivory/15 bg-black/15 text-ivory/70 hover:border-ivory/40 hover:text-ivory'
                  }`}
                >
                  <img
                    src={svc.image_url}
                    alt={svc.name}
                    className="h-14 w-14 shrink-0 rounded-sm object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{svc.name}</div>
                    <div className="tabular-nums mt-0.5 text-xs text-brass">
                      {formatPkr(svc.price_pkr)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Live Queue Preview & Clinic Trust Bento */}
      <section className="border-b border-ink/10 bg-ivory py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Live Queue Card */}
            <div className="flex flex-col justify-between rounded-sm bg-tealdeep p-8 text-ivory lg:col-span-5">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-brass">
                  <Clock className="h-4 w-4" />
                  Live Queue Desk
                </div>
                <h2 className="mt-3 font-serif text-3xl font-bold leading-tight">
                  Skip unpredictable waiting rooms.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-ivory/75">
                  Every online booking and walk-in shares a single continuous daily token number.
                  Check your live position anytime from your phone.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-3 border-t border-ivory/15 pt-6">
                <div>
                  <div className="text-[11px] text-ivory/60">Now Serving</div>
                  <div className="tabular-nums mt-1 font-serif text-lg font-bold text-brass">
                    {queue?.now_serving || 'DL Live'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ivory/60">Waiting</div>
                  <div className="tabular-nums mt-1 font-serif text-lg font-bold text-ivory">
                    {queue?.waiting_count ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ivory/60">Avg Consult</div>
                  <div className="tabular-nums mt-1 font-serif text-lg font-bold text-ivory">
                    {queue?.avg_wait_min ?? 15}m
                  </div>
                </div>
              </div>

              <div className="mt-7 flex gap-3">
                <button
                  onClick={() => openBooking()}
                  className="flex-1 rounded-sm bg-brass py-3 text-xs font-semibold text-tealdeep transition hover:bg-[#d1ac73]"
                >
                  Generate Token
                </button>
                <Link
                  href="/track"
                  className="flex-1 rounded-sm border border-ivory/30 py-3 text-center text-xs font-semibold text-ivory transition hover:bg-ivory/10"
                >
                  Track Token
                </Link>
              </div>
            </div>

            {/* Stats Bento */}
            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-sm border border-ink/10 bg-travertine p-7">
                <div className="tabular-nums font-serif text-4xl font-bold text-tealdeep">
                  226+
                </div>
                <div className="mt-2 text-sm font-semibold text-ink">
                  Verified Google Patient Reviews
                </div>
                <p className="mt-2 text-sm text-slatewarm">
                  Consistent 4.9/5 in DHA Phase 5 and 4.8/5 in Model Town from returning Lahore
                  families.
                </p>
              </div>
              <div className="rounded-sm border border-ink/10 bg-white p-7">
                <div className="tabular-nums font-serif text-4xl font-bold text-tealdeep">15+</div>
                <div className="mt-2 text-sm font-semibold text-ink">
                  Years of Implant &amp; Restorative Experience
                </div>
                <p className="mt-2 text-sm text-slatewarm">
                  Led by Dr. Saad Naveed and Dr. Ramsha with calm, modern sterilization standards.
                </p>
              </div>
              <div className="rounded-sm border border-ink/10 bg-white p-7">
                <div className="tabular-nums font-serif text-4xl font-bold text-tealdeep">2</div>
                <div className="mt-2 text-sm font-semibold text-ink">
                  Convenient Lahore Branches
                </div>
                <p className="mt-2 text-sm text-slatewarm">
                  Choose DHA Phase 5 (11 AM – 7 PM) or Model Town Bank Square (4 PM – 9 PM).
                </p>
              </div>
              <div className="rounded-sm border border-ink/10 bg-travertine p-7">
                <div className="tabular-nums font-serif text-4xl font-bold text-tealdeep">100%</div>
                <div className="mt-2 text-sm font-semibold text-ink">
                  Instant Synced Admin Queue
                </div>
                <p className="mt-2 text-sm text-slatewarm">
                  Tokens hit reception immediately with webhook alerts and walk-in priority control.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Floating Specialists Showcase */}
      <section id="doctors" className="bg-travertine/60 py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-14 max-w-2xl">
            <div className="text-xs font-semibold tracking-wider text-brassdark">
              Your Clinical Team
            </div>
            <h2 className="mt-2 font-serif text-3xl font-bold text-tealdeep sm:text-4xl">
              Experienced specialists who listen first
            </h2>
            <p className="mt-4 text-base text-slatewarm">
              Every plan is tailored around long-term tooth health, natural aesthetics, and genuine
              patient comfort.
            </p>
          </div>

          <div className="grid gap-10 lg:grid-cols-2">
            {doctors.map((doc) => (
              <article
                key={doc.id}
                className="group overflow-hidden rounded-sm border border-ink/10 bg-ivory transition hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="grid sm:grid-cols-12">
                  <div className="overflow-hidden sm:col-span-5">
                    <img
                      src={doc.image_url}
                      alt={doc.name}
                      className="h-80 w-full object-cover object-top transition duration-500 group-hover:scale-105 sm:h-full"
                    />
                  </div>
                  <div className="flex flex-col justify-between p-7 sm:col-span-7">
                    <div>
                      <div className="inline-block rounded-sm bg-tealdeep/10 px-2.5 py-1 text-[11px] font-semibold text-tealdeep">
                        {doc.branch === 'Both' ? 'DHA Phase 5 & Model Town' : doc.branch}
                      </div>
                      <h3 className="mt-4 font-serif text-2xl font-bold text-tealdeep">
                        {doc.name}
                      </h3>
                      <div className="mt-1 text-sm font-semibold text-brassdark">
                        {doc.role_title}
                      </div>
                      <div className="mt-1 text-xs text-slatewarm">{doc.qualifications}</div>
                      <p className="mt-4 text-sm leading-relaxed text-ink/80">{doc.bio}</p>
                    </div>
                    <button
                      onClick={() => openBooking({ doctorId: doc.id })}
                      className="mt-6 inline-flex w-fit items-center gap-2 rounded-sm bg-tealdeep px-5 py-2.5 text-xs font-semibold text-ivory transition hover:bg-tealmid"
                    >
                      <UserCheck className="h-4 w-4" />
                      Book with {doc.name.split(' ').slice(0, 2).join(' ')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Video 1 Inspired 3-Step Sticky Scroll Process */}
      <section id="process" className="bg-ivory py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            {/* Sticky Left Column */}
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-28">
                <div className="text-xs font-semibold tracking-wider text-brassdark">
                  How Your Visit Works
                </div>
                <h2 className="mt-2 font-serif text-3xl font-bold text-tealdeep sm:text-4xl">
                  From online token to healthy smile in three clear steps
                </h2>
                <p className="mt-4 text-base text-slatewarm">
                  Built for busy Lahore schedules so you spend your time in expert hands, not in a
                  crowded reception area.
                </p>

                <div className="mt-8 space-y-2">
                  {PROCESS_STEPS.map((st, idx) => (
                    <button
                      key={st.num}
                      onClick={() => setActiveStepIdx(idx)}
                      className={`flex w-full items-center gap-4 rounded-sm border px-4 py-3.5 text-left transition ${
                        activeStepIdx === idx
                          ? 'border-tealdeep bg-tealdeep text-ivory'
                          : 'border-ink/10 bg-travertine/50 text-ink hover:border-tealdeep/40'
                      }`}
                    >
                      <span
                        className={`tabular-nums font-serif text-lg font-bold ${
                          activeStepIdx === idx ? 'text-brass' : 'text-tealdeep'
                        }`}
                      >
                        {st.num}
                      </span>
                      <span className="text-sm font-semibold">{st.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Step Cards */}
            <div className="space-y-8 lg:col-span-7">
              {PROCESS_STEPS.map((st, idx) => (
                <div
                  key={st.num}
                  onMouseEnter={() => setActiveStepIdx(idx)}
                  className="overflow-hidden rounded-sm border border-ink/10 bg-white transition hover:shadow-lg"
                >
                  <div className="grid sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <img
                        src={st.image}
                        alt={st.title}
                        className="h-64 w-full object-cover sm:h-full"
                      />
                    </div>
                    <div className="flex flex-col justify-between p-7 sm:col-span-7">
                      <div>
                        <div className="tabular-nums font-serif text-3xl font-bold text-brass">
                          {st.num}
                        </div>
                        <h3 className="mt-3 font-serif text-xl font-bold text-tealdeep">
                          {st.title}
                        </h3>
                        <p className="mt-3 text-sm leading-relaxed text-slatewarm">{st.desc}</p>
                      </div>
                      <div className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-tealdeep">
                        <CheckCircle2 className="h-4 w-4 text-brassdark" />
                        {st.detail}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Smile Transformations Gallery & Reviews */}
      <section id="smiles" className="bg-tealdeep py-20 text-ivory lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="text-xs font-semibold tracking-wider text-brass">
                Real Patient Outcomes
              </div>
              <h2 className="mt-2 font-serif text-3xl font-bold text-ivory sm:text-4xl">
                Natural smiles crafted to last
              </h2>
            </div>
            <button
              onClick={() => openBooking()}
              className="rounded-sm border border-brass px-5 py-2.5 text-xs font-semibold text-brass transition hover:bg-brass hover:text-tealdeep"
            >
              Start Your Consultation
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {SMILES.map((s) => (
              <div
                key={s.label}
                className="group overflow-hidden rounded-sm border border-ivory/15 bg-[#123339]"
              >
                <div className="overflow-hidden">
                  <img
                    src={s.image}
                    alt={s.label}
                    className="h-72 w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-6">
                  <div className="text-xs font-semibold text-brass">{s.duration}</div>
                  <div className="mt-1 font-serif text-xl font-bold text-ivory">{s.label}</div>
                  <p className="mt-2 text-sm text-ivory/75">{s.note}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Verified Reviews */}
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {REVIEWS.map((rev) => (
              <blockquote
                key={rev.name}
                className="flex flex-col justify-between rounded-sm border border-ivory/15 bg-[#0B2226] p-7"
              >
                <div>
                  <div className="flex gap-1 text-brass">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Star key={i} className="h-4 w-4 fill-brass" />
                    ))}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-ivory/85">
                    &ldquo;{rev.quote}&rdquo;
                  </p>
                </div>
                <div className="mt-6 border-t border-ivory/10 pt-4">
                  <div className="font-serif text-sm font-bold text-ivory">{rev.name}</div>
                  <div className="text-xs text-ivory/60">{rev.tag}</div>
                </div>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Two Branches Section */}
      <section id="branches" className="bg-ivory py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-14 max-w-2xl">
            <div className="text-xs font-semibold tracking-wider text-brassdark">
              Visit DWA Lahore
            </div>
            <h2 className="mt-2 font-serif text-3xl font-bold text-tealdeep sm:text-4xl">
              Two modern clinics across Lahore
            </h2>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <div className="rounded-sm border border-ink/10 bg-white p-8">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-serif text-2xl font-bold text-tealdeep">DHA Phase 5</h3>
                <span className="rounded-sm bg-travertine px-3 py-1 text-xs font-semibold text-tealdeep">
                  4.9 / 5 (126 reviews)
                </span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slatewarm">
                148, Sector C, Commercial Area, DHA Phase 5, Lahore 54000
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm font-medium text-ink">
                <Clock className="h-4 w-4 text-brassdark" />
                Mon–Sat: 11:00 AM – 7:00 PM · Sunday Closed
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => openBooking({ branch: 'DHA Phase 5' })}
                  className="rounded-sm bg-tealdeep px-5 py-2.5 text-xs font-semibold text-ivory transition hover:bg-tealmid"
                >
                  Book DHA Token
                </button>
                <a
                  href="https://wa.me/923249400054?text=Hi%20DWA%20Lahore%2C%20I%20would%20like%20to%20inquire%20about%20the%20DHA%20Phase%205%20branch."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm border border-ink/20 px-5 py-2.5 text-xs font-semibold text-ink transition hover:border-tealdeep"
                >
                  WhatsApp Clinic
                </a>
              </div>
            </div>

            <div className="rounded-sm border border-ink/10 bg-white p-8">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-serif text-2xl font-bold text-tealdeep">Model Town</h3>
                <span className="rounded-sm bg-travertine px-3 py-1 text-xs font-semibold text-tealdeep">
                  4.8 / 5 (100 reviews)
                </span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slatewarm">
                Shop No. 14, 15, C Block, Bank Square Market, Model Town, Lahore 54000
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm font-medium text-ink">
                <Clock className="h-4 w-4 text-brassdark" />
                Mon–Sat: 4:00 PM – 9:00 PM · Sunday Closed
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => openBooking({ branch: 'Model Town' })}
                  className="rounded-sm bg-tealdeep px-5 py-2.5 text-xs font-semibold text-ivory transition hover:bg-tealmid"
                >
                  Book Model Town Token
                </button>
                <a
                  href="https://wa.me/923249400054?text=Hi%20DWA%20Lahore%2C%20I%20would%20like%20to%20inquire%20about%20the%20Model%20Town%20branch."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm border border-ink/20 px-5 py-2.5 text-xs font-semibold text-ink transition hover:border-tealdeep"
                >
                  WhatsApp Clinic
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-ivory/10 bg-[#0B2226] py-14 text-ivory/80">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-4 lg:px-8">
          <div className="md:col-span-2">
            <div className="font-serif text-xl font-bold text-ivory">
              Dental Works &amp; Aesthetics
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-ivory/65">
              Modern cosmetic, orthodontic, and implant dentistry in Lahore with instant online
              token booking and live queue tracking.
            </p>
            <div className="mt-4 text-sm font-semibold text-brass">+92 324 9400054</div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ivory/50">
              Patient Links
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button onClick={() => openBooking()} className="hover:text-brass">
                  Book Live Token
                </button>
              </li>
              <li>
                <Link href="/track" className="hover:text-brass">
                  Track Token
                </Link>
              </li>
              <li>
                <Link href="/my-bookings" className="hover:text-brass">
                  Patient Account
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ivory/50">
              Clinic Desk
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a href="#treatments" className="hover:text-brass">
                  Treatments
                </a>
              </li>
              <li>
                <a href="#doctors" className="hover:text-brass">
                  Specialists
                </a>
              </li>
              <li>
                <Link href="/control" className="hover:text-brass">
                  Staff Admin Panel
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 max-w-7xl border-t border-ivory/10 px-5 pt-6 text-xs text-ivory/50 lg:px-8">
          © {new Date().getFullYear()} Dental Works &amp; Aesthetics (DWA Lahore). All rights
          reserved.
        </div>
      </footer>

      {/* Slide-Over Live Token Booking Drawer */}
      {bookingOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="animate-fade-in absolute inset-0 bg-black/55"
            onClick={() => setBookingOpen(false)}
          />
          <div className="animate-drawer-in relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-ivory p-6 text-ink shadow-2xl sm:p-8">
            <div className="flex items-start justify-between border-b border-ink/10 pb-4">
              <div>
                <div className="text-xs font-semibold text-brassdark">Instant Queue Booking</div>
                <h3 className="mt-1 font-serif text-2xl font-bold text-tealdeep">
                  {issuedToken ? 'Your Token is Issued' : 'Book Live Token'}
                </h3>
              </div>
              <button
                onClick={() => setBookingOpen(false)}
                className="rounded-sm border border-ink/15 p-1.5 text-ink/70 hover:text-tealdeep"
                aria-label="Close booking drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {issuedToken ? (
              <div className="mt-6 space-y-5">
                <div className="rounded-sm bg-tealdeep p-6 text-center text-ivory">
                  <div className="text-xs font-semibold text-brass">Official Daily Token</div>
                  <div className="tabular-nums mt-2 font-serif text-4xl font-bold tracking-wider">
                    {issuedToken.token_code}
                  </div>
                  <div className="mt-2 text-xs text-ivory/75">{issuedToken.token_date}</div>
                </div>

                <div className="space-y-2.5 rounded-sm border border-ink/10 bg-white p-5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slatewarm">Patient</span>
                    <span className="font-semibold">{issuedToken.patient_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slatewarm">Branch</span>
                    <span className="font-semibold">{issuedToken.branch}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slatewarm">Doctor</span>
                    <span className="font-semibold">{issuedToken.doctor_name || 'Assigned at Desk'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slatewarm">Treatment</span>
                    <span className="font-semibold">{issuedToken.service_name || 'Consultation'}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <Link
                    href={`/track?q=${encodeURIComponent(issuedToken.token_code)}`}
                    className="rounded-sm bg-brass py-3 text-center text-sm font-semibold text-tealdeep transition hover:bg-[#d1ac73]"
                  >
                    Track Live Status
                  </Link>
                  <a
                    href={`https://wa.me/923249400054?text=${encodeURIComponent(
                      `Hi DWA Lahore, my online token is ${issuedToken.token_code} (${issuedToken.branch}) for ${issuedToken.patient_name}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-sm border border-tealdeep py-3 text-center text-sm font-semibold text-tealdeep"
                  >
                    Confirm on WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBookSubmit} className="mt-6 flex flex-1 flex-col gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">Branch</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['DHA Phase 5', 'Model Town'].map((b) => (
                      <button
                        type="button"
                        key={b}
                        onClick={() => setBranch(b)}
                        className={`rounded-sm border py-2.5 text-xs font-semibold transition ${
                          branch === b
                            ? 'border-tealdeep bg-tealdeep text-ivory'
                            : 'border-ink/20 bg-white text-ink hover:border-tealdeep'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">Treatment</label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name} ({formatPkr(s.price_pkr)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">Doctor</label>
                  <select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name} ({d.role_title})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ali Raza"
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    WhatsApp / Phone Number *
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300 1234567"
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tooth pain, preferred time, etc."
                    className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2 text-sm outline-none focus:border-tealdeep"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-sm border border-ink/10 bg-travertine/50 p-3 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={createAccount}
                    onChange={(e) => setCreateAccount(e.target.checked)}
                    className="accent-tealdeep"
                  />
                  Create a patient account to save visit history
                </label>

                {createAccount && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Account Password (min 6 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Set a password"
                      className="w-full rounded-sm border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-tealdeep"
                    />
                  </div>
                )}

                {selectedServiceObj && (
                  <div className="rounded-sm border border-ink/10 bg-white px-4 py-3 text-xs text-slatewarm">
                    Selected: <strong className="text-ink">{selectedServiceObj.name}</strong> ·{' '}
                    {selectedServiceObj.duration_min} mins ·{' '}
                    <span className="tabular-nums font-semibold text-tealdeep">
                      {formatPkr(selectedServiceObj.price_pkr)}
                    </span>
                  </div>
                )}

                {bookError && (
                  <div className="rounded-sm border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {bookError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-auto w-full rounded-sm bg-tealdeep py-3.5 text-sm font-semibold text-ivory transition hover:bg-tealmid disabled:opacity-60"
                >
                  {submitting ? 'Generating Token...' : 'Confirm & Issue Live Token'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
