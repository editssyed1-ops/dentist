'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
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
    description: 'Precision painless cleaning and shade-matched restorations that save your natural tooth.',
    duration_min: 45,
    price_pkr: 12000,
    image_url: '/images/root-canal.jpg',
  },
  {
    id: 2,
    name: 'Cosmetic Veneers & Whitening',
    category: 'Cosmetic Dentistry',
    description: 'Ultra-thin porcelain veneers and sensitivity-free whitening matched to your natural shade.',
    duration_min: 45,
    price_pkr: 25000,
    image_url: '/images/veneers.jpg',
  },
  {
    id: 3,
    name: 'Dental Implants & Surgery',
    category: 'Restorative Dentistry',
    description: 'Permanent biocompatible titanium fixtures and lifelike porcelain crowns by Dr. Saad Naveed.',
    duration_min: 60,
    price_pkr: 85000,
    image_url: '/images/implants.jpg',
  },
  {
    id: 4,
    name: 'Orthodontics & Clear Aligners',
    category: 'Orthodontics',
    description: 'Discreet clear aligners and comfortable braces designed for teens and adults.',
    duration_min: 30,
    price_pkr: 15000,
    image_url: '/images/step-plan.jpg',
  },
];

const PASTEL_CARDS = [
  {
    bg: 'bg-[#C7CEFA]',
    title: 'General dentistry',
    serviceIdx: 0,
    desc: 'Your comfort is our priority, from the moment you step into our clinic to your follow-up visit.',
    bullets: ['Routine check-ups and cleanings', 'Painless root canal therapy', 'Tooth-colored fillings'],
  },
  {
    bg: 'bg-[#E2F4EA]',
    title: 'Cosmetic dentistry',
    serviceIdx: 1,
    desc: 'Natural aesthetics carefully matched to your face shape, enamel tone, and everyday confidence.',
    bullets: ['Porcelain veneers & smile design', 'Sensitivity-free teeth whitening', 'Discreet clear aligners'],
  },
  {
    bg: 'bg-[#F7F1B2]',
    title: 'Restorative dentistry',
    serviceIdx: 2,
    desc: 'Permanent, durable solutions that bring back comfortable biting and long-term oral health.',
    bullets: ['Biocompatible dental implants', 'Natural porcelain crowns & bridges', 'Full-mouth rehabilitation'],
  },
];

const REVIEWS = [
  {
    name: 'Kubra Khan',
    role: 'Verified Patient',
    avatar: '/images/smile-1.jpg',
    quote:
      'Such a calm, spotless clinic. Everything was explained clearly before treatment started, and I never felt rushed at any point.',
  },
  {
    name: 'Mirza Gohar Rasheed',
    role: 'Verified Patient',
    avatar: '/images/smile-2.jpg',
    quote:
      'Professional team and genuine care at both visits. Dr. Saad makes complicated procedures feel completely effortless.',
  },
  {
    name: 'Merub Ali',
    role: 'Verified Patient',
    avatar: '/images/smile-3.jpg',
    quote:
      'Love how gentle and aesthetic-focused the clinic is. My whitening and finishing looked natural, never overdone.',
  },
];

function formatPkr(amount: number) {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export default function HomePage() {
  const [doctors, setDoctors] = useState<Doctor[]>(FALLBACK_DOCTORS);
  const [services, setServices] = useState<Service[]>(FALLBACK_SERVICES);
  const [queue, setQueue] = useState<QueueSummary | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Inline Book Online state
  const [branch, setBranch] = useState('DHA Phase 5');
  const [selectedDoctorId, setSelectedDoctorId] = useState('1');
  const [selectedServiceId, setSelectedServiceId] = useState('1');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [createAccount, setCreateAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookError, setBookError] = useState('');
  const [issuedToken, setIssuedToken] = useState<IssuedToken | null>(null);

  // Fetch live catalog + queue from Cloudflare D1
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
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Scroll-reveal transitions matching the video's smooth section choreography
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const jumpToBook = (opts?: { serviceId?: number; doctorId?: number; branch?: string }) => {
    if (opts?.serviceId) setSelectedServiceId(String(opts.serviceId));
    if (opts?.doctorId) setSelectedDoctorId(String(opts.doctorId));
    if (opts?.branch) setBranch(opts.branch);
    setBookError('');
    setIssuedToken(null);
    setMobileMenu(false);
    document.getElementById('book-online')?.scrollIntoView({ behavior: 'smooth' });
  };

  async function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBookError('');
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10) {
      setBookError('Please enter your full name and a valid Pakistani phone number.');
      return;
    }
    if (createAccount && password.length < 6) {
      setBookError('Password must be at least 6 characters.');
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
            'Booking requires the Cloudflare D1 database ID in wrangler.toml (DB binding) and schema executed.'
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
      setBookError('Could not connect to the live queue server. Please check D1 binding and retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#17191A]">
      {/* Page Container */}
      <div className="mx-auto max-w-[1380px] space-y-6 px-3 py-3 sm:px-5 sm:py-5 lg:space-y-8">
        {/* 1. HERO SECTION — Matches Screenshot (Sky Blue / Mint + Giant Tooth Implant + Lime Circular CTA) */}
        <section
          id="top"
          className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#78A9DE] via-[#92BEEB] to-[#D8F0E3] shadow-sm sm:rounded-[36px]"
        >
          {/* Seamless Background Artwork */}
          <div className="pointer-events-none absolute inset-0">
            <img
              src="/images/hero-tooth.jpg"
              alt="Miniature dental specialists polishing a gleaming ceramic dental implant"
              className="h-full w-full object-cover object-right md:object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#73A4DA]/92 via-[#86B3E2]/45 to-transparent lg:from-[#73A4DA]/75 lg:via-transparent" />
          </div>

          {/* Floating Header Inside Hero */}
          <header className="relative z-20 flex items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8">
            <a href="#top" className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#17191A] text-xs font-extrabold tracking-tight text-white">
                DW
              </span>
              <span className="text-base font-extrabold tracking-tight text-[#17191A] sm:text-lg">
                DWA Lahore
              </span>
            </a>

            <nav className="hidden items-center gap-1 rounded-full bg-white/80 px-2 py-1.5 text-sm font-medium text-[#17191A] shadow-sm backdrop-blur-md lg:flex">
              <a href="#services" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Services
              </a>
              <a href="#why-us" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Why Us
              </a>
              <a href="#team" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Doctors
              </a>
              <a href="#reviews" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Reviews
              </a>
              <Link href="/track" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Track Token
              </Link>
              <Link href="/my-bookings" className="rounded-full px-4 py-1.5 transition hover:bg-black/5">
                Account
              </Link>
            </nav>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => jumpToBook()}
                className="hidden items-center gap-2 rounded-full bg-[#17191A] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2a2e30] sm:inline-flex"
              >
                Book Token
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setMobileMenu((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#17191A] lg:hidden"
                aria-label="Toggle menu"
              >
                {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </header>

          {mobileMenu && (
            <div className="relative z-30 mx-6 mt-3 rounded-2xl bg-white p-4 shadow-xl lg:hidden">
              <div className="flex flex-col gap-3 text-sm font-semibold text-[#17191A]">
                <a href="#services" onClick={() => setMobileMenu(false)}>
                  Services
                </a>
                <a href="#why-us" onClick={() => setMobileMenu(false)}>
                  Why Us
                </a>
                <a href="#team" onClick={() => setMobileMenu(false)}>
                  Doctors
                </a>
                <a href="#reviews" onClick={() => setMobileMenu(false)}>
                  Reviews
                </a>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Link
                    href="/track"
                    className="rounded-full border border-black/15 py-2 text-center text-xs"
                  >
                    Track Token
                  </Link>
                  <Link
                    href="/my-bookings"
                    className="rounded-full border border-black/15 py-2 text-center text-xs"
                  >
                    Account
                  </Link>
                </div>
                <button
                  onClick={() => jumpToBook()}
                  className="rounded-full bg-[#17191A] py-2.5 text-xs text-white"
                >
                  Book Live Token
                </button>
              </div>
            </div>
          )}

          {/* Hero Content */}
          <div className="relative z-10 grid min-h-[540px] items-center gap-10 px-6 pb-14 pt-12 sm:min-h-[620px] sm:px-10 lg:grid-cols-12 lg:pb-16 lg:pt-14">
            <div className="animate-hero-rise lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#17191A] shadow-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {queue?.now_serving
                  ? `Now Serving ${queue.now_serving} · ${queue.waiting_count} waiting`
                  : 'Live Online Tokens · DHA Phase 5 & Model Town'}
              </div>

              <h1 className="mt-6 text-5xl font-extrabold leading-[1.03] tracking-tight text-white drop-shadow-[0_2px_16px_rgba(20,55,95,0.22)] sm:text-6xl lg:text-[68px]">
                Restore
                <br />
                Your True
                <br />
                <span className="inline-flex flex-wrap items-center gap-3">
                  Smile
                  <span className="inline-flex items-center -space-x-2.5 align-middle">
                    <img
                      src="/images/dr-saad.jpg"
                      alt="Dr. Saad Naveed"
                      className="h-11 w-11 rounded-full border-2 border-white object-cover object-top sm:h-12 sm:w-12"
                    />
                    <img
                      src="/images/dr-ramsha.jpg"
                      alt="Dr. Ramsha"
                      className="h-11 w-11 rounded-full border-2 border-white object-cover object-top sm:h-12 sm:w-12"
                    />
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-white text-xs font-bold text-[#17191A] sm:h-12 sm:w-12">
                      +226
                    </span>
                  </span>
                </span>
              </h1>

              <p className="mt-6 max-w-md text-base leading-relaxed text-white/95 drop-shadow-[0_1px_8px_rgba(20,55,95,0.18)] sm:text-[17px]">
                Using advanced technology and painless care, Dental Works &amp; Aesthetics delivers
                healthy, confident smiles with live online token booking.
              </p>

              {/* Bottom-left 98% Loyal Patients Card matching screenshot */}
              <div className="mt-10 flex flex-wrap items-end gap-4">
                <div className="flex items-center gap-4 rounded-[24px] bg-white p-3.5 pr-5 shadow-lg">
                  <img
                    src="/images/smile-1.jpg"
                    alt="Happy dental patient"
                    className="h-16 w-16 rounded-[16px] object-cover"
                  />
                  <div>
                    <div className="tabular-nums text-3xl font-extrabold leading-none text-[#17191A]">
                      98%
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#5A6266]">
                      loyal dental
                      <br />
                      patients
                    </div>
                  </div>
                </div>

                <Link
                  href="/track"
                  className="inline-flex items-center gap-2 rounded-full bg-white/90 px-5 py-3 text-xs font-bold text-[#17191A] shadow-sm transition hover:bg-white"
                >
                  Track Your Token
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Right open space lets the custom giant tooth artwork shine clearly */}
            <div className="hidden lg:col-span-6 lg:block" />
          </div>

          {/* Circular Lime-Yellow Rotating Consultation Badge (exact match to screenshot) */}
          <button
            onClick={() => jumpToBook()}
            aria-label="Book your consultation"
            className="group absolute bottom-6 right-6 z-20 flex h-24 w-24 items-center justify-center rounded-full bg-[#E3F574] text-[#17191A] shadow-xl transition hover:scale-105 sm:bottom-8 sm:left-1/2 sm:right-auto sm:h-28 sm:w-28 sm:-translate-x-1/2"
          >
            <svg viewBox="0 0 120 120" className="animate-spin-slow absolute inset-0 h-full w-full p-1.5">
              <defs>
                <path
                  id="bookCirclePath"
                  d="M 60,60 m -42,0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
                />
              </defs>
              <text fill="#17191A" fontSize="10.2" fontWeight="700" letterSpacing="1.6">
                <textPath href="#bookCirclePath">
                  • BOOK YOUR CONSULTATION • BOOK NOW
                </textPath>
              </text>
            </svg>
            <ArrowUpRight className="h-7 w-7 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </section>

        {/* 2. CRAFTING HEALTHY SMILES — Video Section 2 (White Rounded Card) */}
        <section className="reveal rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center -space-x-2.5">
                <img
                  src="/images/dr-saad.jpg"
                  alt="Dr. Saad Naveed"
                  className="h-12 w-12 rounded-full border-2 border-white object-cover object-top"
                />
                <img
                  src="/images/dr-ramsha.jpg"
                  alt="Dr. Ramsha"
                  className="h-12 w-12 rounded-full border-2 border-white object-cover object-top"
                />
                <span className="pl-5 text-xs font-semibold text-[#5A6266]">
                  226+ Verified Lahore Reviews
                </span>
              </div>

              <h2 className="mt-7 text-3xl font-bold leading-[1.12] tracking-tight text-[#17191A] sm:text-5xl">
                Crafting
                <br />
                Healthy Smiles
                <br />
                One Token at
                <br />a Time
              </h2>

              <p className="mt-6 text-sm leading-relaxed text-[#5A6266] sm:text-[15px]">
                At Dental Works &amp; Aesthetics, your time and comfort come first. Our team of
                specialists combines painless clinical care across DHA Phase 5 and Model Town with
                a real-time online token system that eliminates waiting-room guesswork.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  onClick={() => jumpToBook()}
                  className="rounded-full bg-[#17191A] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#2c3032]"
                >
                  Book Live Token
                </button>
                <Link
                  href="/track"
                  className="rounded-full border border-[#17191A]/20 px-6 py-3 text-xs font-semibold text-[#17191A] transition hover:border-[#17191A]"
                >
                  Track Token Status
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[24px] bg-[#EEF1F4] sm:rounded-[30px]">
                <img
                  src="/images/hero-clinic.jpg"
                  alt="Dental Works and Aesthetics Lahore treatment suite"
                  className="h-[340px] w-full object-cover transition duration-700 hover:scale-[1.03] sm:h-[460px]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. ELEVATING ORAL HEALTH — Video Section 3 (Matte Dark Card + 3 Pastel Cards) */}
        <section
          id="services"
          className="reveal dark-surface rounded-[28px] p-7 text-white shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-xl text-3xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Elevating Oral Health with Personalized Services
            </h2>
            <div className="max-w-xs space-y-4">
              <p className="text-xs leading-relaxed text-white/70 sm:text-sm">
                From routine cleanings to full implant restoration, choose a treatment below to
                reserve your live DL token immediately.
              </p>
              <button
                onClick={() => jumpToBook()}
                className="inline-flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white hover:text-[#17191A]"
              >
                All Services
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PASTEL_CARDS.map((card, idx) => {
              const svc = services[card.serviceIdx] || services[0];
              return (
                <div
                  key={card.title}
                  onClick={() => jumpToBook({ serviceId: svc?.id })}
                  className={`reveal reveal-delay-${idx + 1} group flex min-h-[340px] cursor-pointer flex-col justify-between rounded-[28px] p-7 text-[#17191A] transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl ${card.bg}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <h3 className="text-2xl font-bold leading-tight sm:text-[26px]">
                        {card.title}
                      </h3>
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#17191A] text-white transition group-hover:scale-110">
                        <ArrowUpRight className="h-5 w-5" />
                      </span>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[#17191A]/75">{card.desc}</p>
                  </div>

                  <div className="mt-8 border-t border-black/10 pt-5">
                    <ul className="space-y-2 text-sm font-medium text-[#17191A]/90">
                      {card.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#17191A]" />
                          {b}
                        </li>
                      ))}
                    </ul>
                    {svc && (
                      <div className="tabular-nums mt-5 text-xs font-bold text-[#17191A]/70">
                        Starting from {formatPkr(svc.price_pkr)} · {svc.duration_min} mins
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. MODERN DENTISTRY WITH A PERSONAL TOUCH — Video Section 4 (Asymmetric Bento Grid) */}
        <section
          id="why-us"
          className="reveal rounded-[28px] bg-white p-7 shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-12">
            <h2 className="text-3xl font-bold leading-[1.12] tracking-tight text-[#17191A] sm:text-5xl lg:col-span-6">
              Modern Dentistry
              <br />
              With a Personal
              <br />
              Touch
            </h2>
            <p className="text-sm leading-relaxed text-[#5A6266] sm:text-[15px] lg:col-span-5 lg:col-start-8">
              We blend modern diagnostics, gentle clinical hands, and a live online queue synced
              directly with reception so every visit runs smoothly on time.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Row 1 Left: Dark Live Token Card */}
            <div className="dark-surface flex min-h-[270px] flex-col justify-between rounded-[26px] p-7 text-white lg:col-span-4">
              <div>
                <div className="text-xs font-semibold text-[#E3F574]">Live Queue Desk</div>
                <h3 className="mt-2 text-2xl font-bold">
                  Real-time token
                  <br />
                  system
                </h3>
              </div>
              <div className="mt-6 space-y-4">
                <p className="text-xs leading-relaxed text-white/70">
                  Online bookings and walk-ins share one daily sequence (DL DD-MM-001) with live
                  status updates.
                </p>
                <div className="grid grid-cols-3 gap-2 border-t border-white/15 pt-4">
                  <div>
                    <div className="text-[10px] text-white/55">Now</div>
                    <div className="tabular-nums text-sm font-bold text-[#E3F574]">
                      {queue?.now_serving || 'DL Live'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-white/55">Waiting</div>
                    <div className="tabular-nums text-sm font-bold">
                      {queue?.waiting_count ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-white/55">Avg</div>
                    <div className="tabular-nums text-sm font-bold">
                      {queue?.avg_wait_min ?? 15}m
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 1 Right: Wide Treatment Photo */}
            <div className="overflow-hidden rounded-[26px] bg-[#EEF1F4] lg:col-span-8">
              <img
                src="/images/step-care.jpg"
                alt="Painless dental care inside DWA Lahore"
                className="h-[270px] w-full object-cover transition duration-700 hover:scale-[1.03] lg:h-full"
              />
            </div>

            {/* Row 2 Left: Qualified Staff White Card */}
            <div className="flex min-h-[260px] flex-col justify-between rounded-[26px] border border-black/8 bg-[#F8F9FA] p-7 lg:col-span-4">
              <h3 className="text-2xl font-bold leading-tight text-[#17191A]">
                Qualified
                <br />
                staff
              </h3>
              <p className="mt-6 text-sm leading-relaxed text-[#5A6266]">
                15+ years of implantology and orthodontic experience led by Dr. Saad Naveed and
                Dr. Ramsha.
              </p>
            </div>

            {/* Row 2 Middle: Specialist Portrait */}
            <div className="overflow-hidden rounded-[26px] bg-[#EEF1F4] lg:col-span-3">
              <img
                src="/images/dr-saad.jpg"
                alt="Dr. Saad Naveed"
                className="h-[260px] w-full object-cover object-top transition duration-700 hover:scale-[1.04] lg:h-full"
              />
            </div>

            {/* Row 2 Right: Soft Lavender Comfort & Branches Card */}
            <div className="flex min-h-[260px] flex-col justify-between rounded-[26px] bg-[#C7CEFA] p-7 text-[#17191A] lg:col-span-5">
              <h3 className="text-2xl font-bold leading-tight">
                Comfortable
                <br />
                and calm
              </h3>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-white/75 p-4">
                  <div className="text-xs font-bold">DHA Phase 5</div>
                  <div className="mt-1 text-[11px] text-[#4B5357]">Mon–Sat · 11 AM – 7 PM</div>
                  <div className="mt-1 text-xs font-extrabold">4.9 / 5 (126)</div>
                </div>
                <div className="rounded-2xl bg-white/75 p-4">
                  <div className="text-xs font-bold">Model Town</div>
                  <div className="mt-1 text-[11px] text-[#4B5357]">Mon–Sat · 4 PM – 9 PM</div>
                  <div className="mt-1 text-xs font-extrabold">4.8 / 5 (100)</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. SPECIALISTS SECTION */}
        <section id="team" className="reveal grid gap-6 md:grid-cols-2">
          {doctors.map((doc) => (
            <div
              key={doc.id}
              className="group flex flex-col overflow-hidden rounded-[28px] bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg sm:flex-row"
            >
              <div className="overflow-hidden sm:w-52 sm:shrink-0">
                <img
                  src={doc.image_url}
                  alt={doc.name}
                  className="h-72 w-full object-cover object-top transition duration-500 group-hover:scale-105 sm:h-full"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-7">
                <div>
                  <span className="inline-block rounded-full bg-[#E2F4EA] px-3 py-1 text-[11px] font-bold text-[#17191A]">
                    {doc.branch === 'Both' ? 'DHA Phase 5 & Model Town' : doc.branch}
                  </span>
                  <h3 className="mt-3 text-2xl font-bold text-[#17191A]">{doc.name}</h3>
                  <div className="mt-0.5 text-sm font-semibold text-[#4B5357]">{doc.role_title}</div>
                  <div className="mt-0.5 text-xs text-[#70787C]">{doc.qualifications}</div>
                  <p className="mt-3 text-sm leading-relaxed text-[#5A6266]">{doc.bio}</p>
                </div>
                <button
                  onClick={() => jumpToBook({ doctorId: doc.id })}
                  className="mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-[#17191A] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2c3032]"
                >
                  Book with {doc.name.split(' ').slice(0, 2).join(' ')}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* 6. PATIENTS GAVE LOTS OF LOVE — Video Section 5 (Dark Card + White Testimonial Cards) */}
        <section
          id="reviews"
          className="reveal dark-surface rounded-[28px] p-7 text-white shadow-sm sm:rounded-[36px] sm:p-12 lg:p-14"
        >
          <div className="mb-8 flex items-center justify-between text-xs font-semibold text-white/60">
            <span>Happy Smiles</span>
            <span>Lahore · 2026</span>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-7">
              <h2 className="text-3xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
                Patients Gave
                <br />
                Lots of Love
              </h2>

              <div className="mt-10 grid gap-4 sm:grid-cols-2">
                {REVIEWS.slice(0, 2).map((rev) => (
                  <div key={rev.name} className="rounded-[24px] bg-white p-6 text-[#17191A]">
                    <div className="flex items-center gap-3">
                      <img
                        src={rev.avatar}
                        alt={rev.name}
                        className="h-11 w-11 rounded-full object-cover"
                      />
                      <div>
                        <div className="text-sm font-bold">{rev.name}</div>
                        <div className="text-[11px] text-[#6A7276]">{rev.role}</div>
                      </div>
                    </div>
                    <div className="mt-4 flex gap-0.5 text-[#E5A93B]">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-[#4B5357] sm:text-sm">
                      {rev.quote}
                    </p>
                  </div>
                ))}
              </div>

              {/* Third Horizontal Review Card */}
              <div className="mt-4 flex flex-col gap-4 rounded-[24px] bg-[#E2F4EA] p-6 text-[#17191A] sm:flex-row sm:items-center">
                <img
                  src={REVIEWS[2].avatar}
                  alt={REVIEWS[2].name}
                  className="h-20 w-24 shrink-0 rounded-2xl object-cover"
                />
                <div>
                  <div className="text-sm font-bold">
                    {REVIEWS[2].name}{' '}
                    <span className="ml-1 text-xs font-medium text-[#4B5357]">
                      · {REVIEWS[2].role}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#2C3336] sm:text-sm">
                    {REVIEWS[2].quote}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Tall Smile Photo */}
            <div className="overflow-hidden rounded-[28px] lg:col-span-5">
              <img
                src="/images/veneers.jpg"
                alt="Porcelain veneers and smile aesthetics"
                className="h-[360px] w-full object-cover transition duration-700 hover:scale-[1.03] lg:h-full"
              />
            </div>
          </div>
        </section>

        {/* 7. BOOK ONLINE — Video Section 6 (White Card with Tall Photo + Live Inline Token Form) */}
        <section
          id="book-online"
          className="reveal rounded-[28px] bg-white p-6 shadow-sm sm:rounded-[36px] sm:p-10 lg:p-12"
        >
          <div className="grid items-stretch gap-10 lg:grid-cols-12">
            {/* Left Clinic Photo */}
            <div className="overflow-hidden rounded-[24px] bg-[#EEF1F4] lg:col-span-5">
              <img
                src="/images/step-book.jpg"
                alt="Book your appointment at DWA Lahore"
                className="h-[340px] w-full object-cover lg:h-full"
              />
            </div>

            {/* Right Live Token Form */}
            <div className="flex flex-col justify-center lg:col-span-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-[#17191A] sm:text-5xl">
                  Book
                  <br />
                  Online
                </h2>
                <p className="max-w-[220px] text-xs leading-relaxed text-[#6A7276]">
                  Instant live DL token generation synced directly with reception.
                </p>
              </div>

              {issuedToken ? (
                <div className="mt-8 space-y-5">
                  <div className="dark-surface rounded-[24px] p-8 text-center text-white">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#E3F574] px-3 py-1 text-[11px] font-bold text-[#17191A]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Live Token Issued
                    </div>
                    <div className="tabular-nums mt-4 text-4xl font-extrabold tracking-wider sm:text-5xl">
                      {issuedToken.token_code}
                    </div>
                    <div className="mt-2 text-xs text-white/70">
                      {issuedToken.token_date} · {issuedToken.branch}
                    </div>
                  </div>

                  <div className="grid gap-3 rounded-[20px] border border-black/10 bg-[#F8F9FA] p-5 text-sm sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] text-[#6A7276]">Patient</div>
                      <div className="font-bold">{issuedToken.patient_name}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6A7276]">Doctor</div>
                      <div className="font-bold">{issuedToken.doctor_name || 'Assigned at desk'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6A7276]">Treatment</div>
                      <div className="font-bold">{issuedToken.service_name || 'Consultation'}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={`/track?q=${encodeURIComponent(issuedToken.token_code)}`}
                      className="flex-1 rounded-full bg-[#17191A] py-3.5 text-center text-xs font-semibold text-white transition hover:bg-[#2c3032]"
                    >
                      Track Live Status
                    </Link>
                    <a
                      href={`https://wa.me/923249400054?text=${encodeURIComponent(
                        `Hi DWA Lahore, my online token is ${issuedToken.token_code} (${issuedToken.branch}) for ${issuedToken.patient_name}.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 rounded-full border border-[#17191A]/20 py-3.5 text-center text-xs font-semibold text-[#17191A]"
                    >
                      Confirm on WhatsApp
                    </a>
                    <button
                      onClick={() => setIssuedToken(null)}
                      className="w-full rounded-full py-2 text-xs font-semibold text-[#5A6266] hover:text-[#17191A]"
                    >
                      Book Another Token
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBookSubmit} className="mt-7 space-y-4">
                  {/* Branch Toggle */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {['DHA Phase 5', 'Model Town'].map((b) => (
                      <button
                        type="button"
                        key={b}
                        onClick={() => setBranch(b)}
                        className={`rounded-full border py-2.5 text-xs font-bold transition ${
                          branch === b
                            ? 'border-[#17191A] bg-[#17191A] text-white'
                            : 'border-black/15 bg-[#F8F9FA] text-[#17191A] hover:border-black/40'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                        Name *
                      </label>
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Ali Raza"
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#17191A]"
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
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#17191A]"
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
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#17191A]"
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
                        value={selectedDoctorId}
                        onChange={(e) => setSelectedDoctorId(e.target.value)}
                        className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#17191A]"
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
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
                      className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#17191A]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4B5357]">
                      Message / Notes (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Tooth pain, preferred time, etc."
                      className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#17191A]"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[#F4F5F7] px-4 py-3 text-xs font-semibold text-[#17191A]">
                    <input
                      type="checkbox"
                      checked={createAccount}
                      onChange={(e) => setCreateAccount(e.target.checked)}
                      className="accent-[#17191A]"
                    />
                    Create patient account to view visit history anytime
                  </label>

                  {createAccount && (
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Set account password (min 6 characters)"
                      className="w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-[#17191A]"
                    />
                  )}

                  {bookError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                      {bookError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-full bg-[#17191A] py-4 text-sm font-bold text-white transition hover:bg-[#2b2f31] disabled:opacity-60"
                  >
                    {submitting ? 'Generating Live Token...' : 'Book Appointment'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="dark-surface rounded-[28px] px-7 py-12 text-white sm:rounded-[36px] sm:px-12">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3F574] text-xs font-extrabold text-[#17191A]">
                  DW
                </span>
                <span className="text-lg font-extrabold">Dental Works &amp; Aesthetics</span>
              </div>
              <div className="mt-5 space-y-2 text-xs text-white/70">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E3F574]" />
                  <span>DHA Phase 5: 148, Sector C, Commercial Area, Lahore</span>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E3F574]" />
                  <span>Model Town: Shop 14–15, C Block, Bank Square Market, Lahore</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#E3F574]" />
                  <span>DHA: 11 AM–7 PM · Model Town: 4 PM–9 PM (Sun Closed)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#E3F574]" />
                  <a href="https://wa.me/923249400054" className="font-semibold text-white">
                    +92 324 9400054
                  </a>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-white/50">Patients</div>
              <ul className="mt-3 space-y-2 text-sm text-white/80">
                <li>
                  <button onClick={() => jumpToBook()} className="hover:text-[#E3F574]">
                    Book Live Token
                  </button>
                </li>
                <li>
                  <Link href="/track" className="hover:text-[#E3F574]">
                    Track Token
                  </Link>
                </li>
                <li>
                  <Link href="/my-bookings" className="hover:text-[#E3F574]">
                    Patient Account
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-bold text-white/50">Clinic</div>
              <ul className="mt-3 space-y-2 text-sm text-white/80">
                <li>
                  <a href="#services" className="hover:text-[#E3F574]">
                    Services
                  </a>
                </li>
                <li>
                  <a href="#team" className="hover:text-[#E3F574]">
                    Specialists
                  </a>
                </li>
                <li>
                  <Link href="/control" className="inline-flex items-center gap-1.5 hover:text-[#E3F574]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Staff Admin Panel
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-white/45">
            © {new Date().getFullYear()} Dental Works &amp; Aesthetics (DWA Lahore). All rights reserved.
          </div>
        </footer>
      </div>
    </div>
  );
}
