'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight, Menu, X } from 'lucide-react';

type Doctor = {
  id: number;
  name: string;
  role_title: string;
  qualifications: string;
  bio: string;
  branch: string;
  image_url: string;
};

type Service = {
  id: number;
  name: string;
  category: string;
  watermark_text: string;
  accent_bg: string;
  description: string;
  duration_min: number;
  price_pkr: number;
  image_url: string;
};

const FALLBACK_DOCTORS: Doctor[] = [
  { id: 1, name: 'Dr. Saad Naveed', role_title: 'Lead Dentist & Implantologist', qualifications: 'BDS, MCPS, C.Implants', bio: '15+ years experience in painless implants, root canals, and restorative care at DHA Phase 5 and Model Town.', branch: 'Both', image_url: '/images/dr-saad.jpg' },
  { id: 2, name: 'Dr. Ramsha', role_title: 'Orthodontist & Cosmetic Dentist', qualifications: 'MCPS (R) Orthodontist', bio: 'Specializing in clear aligners, braces, pediatric and cosmetic smile design.', branch: 'Both', image_url: '/images/dr-ramsha.jpg' },
];

const FALLBACK_SERVICES: Service[] = [
  { id: 1, name: 'Root Canal & Fillings', category: 'General Dentistry', watermark_text: 'ROOT CANAL', accent_bg: 'radial-gradient(circle at 65% 45%, #235861 0%, #0E2A2F 68%)', description: 'Precision painless cleaning and shade-matched composite restorations that save your natural tooth.', duration_min: 45, price_pkr: 12000, image_url: '/images/root-canal.jpg' },
  { id: 2, name: 'Dental Implants & Oral Surgery', category: 'Surgical Procedure', watermark_text: 'IMPLANTS', accent_bg: 'radial-gradient(circle at 65% 45%, #37474F 0%, #131F24 68%)', description: 'Permanent biocompatible titanium fixtures and lifelike porcelain crowns placed by Dr. Saad Naveed.', duration_min: 60, price_pkr: 85000, image_url: '/images/implants.jpg' },
  { id: 3, name: 'Cosmetic Veneers & Whitening', category: 'Cosmetic Dentistry', watermark_text: 'VENEERS', accent_bg: 'radial-gradient(circle at 65% 45%, #6A5236 0%, #241B12 70%)', description: 'Ultra-thin porcelain veneers and sensitivity-free teeth whitening matched to your natural shade.', duration_min: 45, price_pkr: 25000, image_url: '/images/veneers.jpg' },
  { id: 4, name: 'Orthodontics & Clear Aligners', category: 'Orthodontics', watermark_text: 'ALIGNERS', accent_bg: 'radial-gradient(circle at 65% 45%, #274463 0%, #0F1D2B 70%)', description: 'Discreet clear aligners and comfortable modern braces for teens and adults.', duration_min: 30, price_pkr: 15000, image_url: '/images/step-plan.jpg' },
];

export default function HomePage() {
  const [doctors, setDoctors] = useState<Doctor[]>(FALLBACK_DOCTORS);
  const [services, setServices] = useState<Service[]>(FALLBACK_SERVICES);
  const [nextToken, setNextToken] = useState('DL 25-12-001');
  const [stageIdx, setStageIdx] = useState(0);
  const [docIdx, setDocIdx] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Booking Modal State
  const [bookOpen, setBookOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [branch, setBranch] = useState('DHA Phase 5');
  const [doctorId, setDoctorId] = useState<number>(1);
  const [serviceId, setServiceId] = useState<number>(1);
  const [createAccount, setCreateAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookErr, setBookErr] = useState('');
  const [issued, setIssued] = useState<{ token_code: string; doctor_name: string; service_name: string; branch: string } | null>(null);

  useEffect(() => {
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (d.doctors?.length) { setDoctors(d.doctors); setDoctorId(d.doctors[0].id); }
        if (d.services?.length) { setServices(d.services); setServiceId(d.services[0].id); }
        if (d.next_token) setNextToken(d.next_token);
      })
      .catch(() => {});
  }, []);

  const currentSrv = services[stageIdx] || services[0];
  const currentDoc = doctors[docIdx] || doctors[0];

  function openBooking(srv?: Service, doc?: Doctor) {
    if (srv) setServiceId(srv.id);
    if (doc) setDoctorId(doc.id);
    setIssued(null);
    setBookErr('');
    setBookOpen(true);
  }

  async function submitBooking(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBookErr('');
    try {
      const res = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, phone, branch, doctor_id: doctorId, service_id: serviceId,
          create_account: createAccount, email: email || undefined, password: password || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookErr(data.error || 'Could not issue token.');
      } else {
        setIssued(data.token);
        setName(''); setPhone(''); setEmail(''); setPassword(''); setCreateAccount(false);
      }
    } catch {
      setBookErr('Network error. Ensure D1 binding DB is connected in Cloudflare.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-ivory text-ink">
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-tealdeep border-b border-ivory/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <a href="#hero" className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-full border border-brass/70 bg-tealmid flex items-center justify-center text-brass font-editorial font-bold">D</div>
            <div className="leading-tight">
              <div className="text-ivory font-semibold text-sm sm:text-base">DWA Lahore</div>
              <div className="text-ivory/60 text-[11px]">Dental Works &amp; Aesthetics</div>
            </div>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm text-ivory/80">
            <a href="#services" className="hover:text-brass">Services</a>
            <a href="#results" className="hover:text-brass">Results</a>
            <a href="#dentist" className="hover:text-brass">Doctors</a>
            <a href="#location" className="hover:text-brass">Location</a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link href="/my-bookings" className="hidden md:inline-flex px-3.5 py-2 rounded-lg text-xs font-medium text-ivory/85 border border-ivory/20 hover:border-brass">Account</Link>
            <Link href="/track" className="hidden sm:inline-flex px-3.5 py-2 rounded-lg text-xs font-medium text-ivory/85 border border-ivory/20 hover:border-brass">Track Token</Link>
            <Link href="/control" className="px-3.5 py-2 rounded-lg text-xs font-medium text-ivory bg-ivory/10 hover:bg-ivory/20">Admin</Link>
            <button onClick={() => openBooking()} className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-brass text-tealdeep hover:bg-[#d1ab72]">Book Token</button>
            <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden p-2 text-ivory" aria-label="Menu">
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <div className="lg:hidden bg-tealdeep border-t border-ivory/10 px-6 py-4 grid grid-cols-2 gap-3 text-sm text-ivory/85">
            <a href="#services" onClick={() => setMobileOpen(false)}>Services</a>
            <a href="#results" onClick={() => setMobileOpen(false)}>Results</a>
            <a href="#dentist" onClick={() => setMobileOpen(false)}>Doctors</a>
            <a href="#location" onClick={() => setMobileOpen(false)}>Location</a>
            <Link href="/track">Track Token</Link>
            <Link href="/my-bookings">Patient Account</Link>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="hero" className="relative min-h-[100svh] flex flex-col justify-between pt-20 bg-tealdeep overflow-hidden">
        <img src="/images/hero-clinic.jpg" alt="Dental Works and Aesthetics Lahore" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-tealdeep/95 via-tealdeep/40 to-tealdeep/60" />
        <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pt-24 pb-12 my-auto">
          <h1 className="font-editorial text-5xl sm:text-6xl lg:text-7xl text-ivory font-bold leading-[1.06] max-w-2xl">
            Achieve Your Perfect Smile.
          </h1>
          <p className="mt-5 text-ivory/85 text-base sm:text-lg max-w-xl leading-relaxed">
            Cosmetic, orthodontic, and restorative dentistry by Dr. Saad Naveed and Dr. Ramsha at DHA Phase 5 and Model Town.
          </p>
        </div>
        <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pb-10">
          <div className="border-t border-ivory/20 pt-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
            <div className="md:col-span-4 text-ivory text-sm">
              <div className="font-semibold text-brass">4.9 / 5 Google Rating</div>
              <div className="text-ivory/70 text-xs mt-1">226+ verified reviews across both Lahore branches</div>
            </div>
            <div className="md:col-span-5 flex flex-wrap gap-3 md:justify-center">
              <button onClick={() => openBooking()} className="px-6 py-3 rounded-lg bg-brass text-tealdeep font-semibold text-sm inline-flex items-center gap-2 hover:bg-[#d1ab72]">
                Book Appointment <ArrowUpRight className="w-4 h-4" />
              </button>
              <a href="#location" className="px-6 py-3 rounded-lg border border-ivory/35 text-ivory font-medium text-sm hover:bg-ivory/10">Contact Us</a>
            </div>
            <div className="md:col-span-3 md:text-right">
              <Link href="/track" className="inline-block text-left md:text-right">
                <div className="text-xs text-brass font-medium">Next available token</div>
                <div className="text-xl font-bold text-ivory mt-0.5">{nextToken}</div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Color-Shifting Treatment Stage */}
      <section id="services" className="text-ivory overflow-hidden">
        <div className="relative min-h-[85svh] flex flex-col justify-between py-16 px-5 sm:px-8 transition-all duration-700" style={{ background: currentSrv.accent_bg }}>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="font-sans font-black uppercase text-ivory/[0.05] text-[16vw] lg:text-[13vw] whitespace-nowrap select-none">
              {currentSrv.watermark_text || currentSrv.name}
            </div>
          </div>

          <div className="relative z-10 max-w-7xl w-full mx-auto flex items-center justify-between">
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold">Dental Treatments</h2>
            <div className="flex items-center gap-2">
              <button onClick={() => setStageIdx((stageIdx - 1 + services.length) % services.length)} className="w-10 h-10 rounded-lg border border-ivory/25 flex items-center justify-center hover:bg-ivory/10" aria-label="Previous"><ChevronLeft className="w-5 h-5" /></button>
              <span className="text-xs tabular-nums px-2">{stageIdx + 1} / {services.length}</span>
              <button onClick={() => setStageIdx((stageIdx + 1) % services.length)} className="w-10 h-10 rounded-lg border border-ivory/25 flex items-center justify-center hover:bg-ivory/10" aria-label="Next"><ChevronRight className="w-5 h-5" /></button>
            </div>
          </div>

          <div className="relative z-10 max-w-7xl w-full mx-auto my-auto py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs text-brass font-medium">{currentSrv.category}</div>
              <h3 className="font-editorial text-4xl sm:text-5xl font-bold leading-tight">{currentSrv.name}</h3>
              <p className="text-ivory/80 text-sm sm:text-base leading-relaxed">{currentSrv.description}</p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button onClick={() => openBooking(currentSrv)} className="px-6 py-3 rounded-lg bg-brass text-tealdeep font-semibold text-sm inline-flex items-center gap-2 hover:bg-[#d1ab72]">
                  Book Treatment <ArrowUpRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-ivory/75">{currentSrv.duration_min} mins</span>
              </div>
            </div>
            <div className="lg:col-span-7 flex justify-center lg:justify-end">
              <div className="relative w-full max-w-xl aspect-[4/3] rounded-xl overflow-hidden shadow-2xl border border-ivory/15">
                <img src={currentSrv.image_url} alt={currentSrv.name} className="w-full h-full object-cover" />
                <div className="absolute bottom-4 right-4 bg-ivory text-tealdeep px-4 py-2 rounded-lg font-bold text-sm">
                  {currentSrv.price_pkr ? `From PKR ${currentSrv.price_pkr.toLocaleString()}` : 'Consultation'}
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 max-w-7xl w-full mx-auto flex flex-wrap justify-center gap-2.5">
            {services.map((s, i) => (
              <button key={s.id} onClick={() => setStageIdx(i)} className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${i === stageIdx ? 'bg-ivory text-tealdeep border-ivory' : 'bg-ivory/10 text-ivory border-ivory/20 hover:bg-ivory/20'}`}>
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-brass text-tealdeep py-3 overflow-hidden border-y border-tealdeep/15">
          <div className="animate-marquee font-semibold text-xs sm:text-sm gap-10 pr-10">
            <span>Root Canal &amp; Fillings</span><span>•</span>
            <span>Dental Implants</span><span>•</span>
            <span>Porcelain Veneers</span><span>•</span>
            <span>Clear Aligners</span><span>•</span>
            <span>DHA Phase 5 &amp; Model Town</span><span>•</span>
            <span>Root Canal &amp; Fillings</span><span>•</span>
            <span>Dental Implants</span><span>•</span>
            <span>Porcelain Veneers</span><span>•</span>
            <span>Clear Aligners</span><span>•</span>
            <span>DHA Phase 5 &amp; Model Town</span><span>•</span>
          </div>
        </div>
      </section>

      {/* Results */}
      <section id="results" className="py-20 sm:py-24 bg-ivory">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <h2 className="font-editorial text-3xl sm:text-4xl text-tealdeep font-bold mb-10">Smiles We Have Transformed</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { img: '/images/smile-1.jpg', title: 'Natural Porcelain Veneers', meta: 'Cosmetic Dentistry · 2 visits' },
              { img: '/images/smile-2.jpg', title: 'Discreet Clear Aligners', meta: 'Orthodontics · 10 months' },
              { img: '/images/smile-3.jpg', title: 'Enamel-Safe Brightening', meta: 'Whitening & Hygiene · 1 visit' },
            ].map((r) => (
              <article key={r.title} onClick={() => openBooking()} className="cursor-pointer group border-t border-tealdeep/15 pt-4">
                <div className="aspect-[4/3] rounded-lg overflow-hidden">
                  <img src={r.img} alt={r.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <h3 className="font-editorial text-xl text-tealdeep font-bold mt-4">{r.title}</h3>
                <p className="text-xs text-slatewarm mt-1">{r.meta}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Dynamic Doctors */}
      <section id="dentist" className="py-20 sm:py-24 bg-travertine/60 border-y border-tealdeep/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <h2 className="font-editorial text-3xl sm:text-4xl text-tealdeep font-bold">Our Dentists</h2>
            <div className="flex flex-wrap gap-2">
              {doctors.map((d, i) => (
                <button key={d.id} onClick={() => setDocIdx(i)} className={`px-4 py-2 rounded-lg text-xs font-semibold ${i === docIdx ? 'bg-tealdeep text-ivory' : 'bg-ivory text-tealdeep border border-tealdeep/15'}`}>
                  {d.name}
                </button>
              ))}
            </div>
          </div>
          {currentDoc && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-ivory rounded-xl p-6 sm:p-10 border border-tealdeep/10">
              <div className="lg:col-span-4">
                <img src={currentDoc.image_url} alt={currentDoc.name} className="w-full aspect-[3/4] rounded-lg object-cover object-top" />
              </div>
              <div className="lg:col-span-8 space-y-4">
                <div className="text-sm text-brassdark font-medium">{currentDoc.role_title}</div>
                <h3 className="font-editorial text-3xl sm:text-4xl text-tealdeep font-bold">{currentDoc.name}</h3>
                <p className="text-sm font-medium text-tealmid">{currentDoc.qualifications} · Branch: {currentDoc.branch}</p>
                <p className="text-slatewarm leading-relaxed max-w-xl">{currentDoc.bio}</p>
                <button onClick={() => openBooking(undefined, currentDoc)} className="px-6 py-3 rounded-lg bg-tealdeep text-ivory text-sm font-semibold hover:bg-tealmid">
                  Consult {currentDoc.name}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Location & Footer */}
      <footer id="location" className="bg-tealdeep text-ivory py-16 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-ivory/15 text-sm">
          <div>
            <div className="font-editorial text-xl font-bold">Dental Works &amp; Aesthetics</div>
            <p className="text-ivory/70 mt-2">Phone / WhatsApp: +92 324 9400054</p>
          </div>
          <div>
            <div className="font-semibold text-brass mb-2">Model Town Branch</div>
            <p className="text-ivory/80">Shop No. 14, 15, C Block, Bank Square Market, Model Town, Lahore 54000</p>
            <p className="text-xs text-ivory/60 mt-1">Mon-Sat: 4:00 PM - 9:00 PM</p>
          </div>
          <div>
            <div className="font-semibold text-brass mb-2">DHA Phase 5 Branch</div>
            <p className="text-ivory/80">148, Sector C, Commercial Area, DHA Phase 5, Lahore 54000</p>
            <p className="text-xs text-ivory/60 mt-1">Mon-Sat: 11:00 AM - 7:00 PM</p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto pt-6 flex flex-wrap justify-between gap-4 text-xs text-ivory/60">
          <span>© 2026 DWA Lahore</span>
          <div className="flex gap-4">
            <Link href="/track" className="hover:text-brass">Track Token</Link>
            <Link href="/my-bookings" className="hover:text-brass">Patient Portal</Link>
            <Link href="/control" className="hover:text-brass">Staff Control</Link>
          </div>
        </div>
      </footer>

      {/* Booking Modal */}
      {bookOpen && (
        <div className="fixed inset-0 z-[60] bg-tealdeep/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="relative bg-ivory rounded-xl max-w-lg w-full p-6 sm:p-8 border border-tealdeep/15">
            <button onClick={() => setBookOpen(false)} className="absolute top-4 right-4 p-2 text-tealdeep" aria-label="Close"><X className="w-5 h-5" /></button>
            {!issued ? (
              <form onSubmit={submitBooking} className="space-y-3.5">
                <h3 className="font-editorial text-2xl text-tealdeep font-bold">Book Online Token</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="px-3.5 py-2.5 rounded-lg border border-tealdeep/20 bg-white text-sm" />
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (03XX-XXXXXXX)" className="px-3.5 py-2.5 rounded-lg border border-tealdeep/20 bg-white text-sm" />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <select value={branch} onChange={(e) => setBranch(e.target.value)} className="px-3.5 py-2.5 rounded-lg border border-tealdeep/20 bg-white text-sm">
                    <option>DHA Phase 5</option>
                    <option>Model Town</option>
                  </select>
                  <select value={doctorId} onChange={(e) => setDoctorId(Number(e.target.value))} className="px-3.5 py-2.5 rounded-lg border border-tealdeep/20 bg-white text-sm">
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <select value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-lg border border-tealdeep/20 bg-white text-sm">
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <div className="border-t border-tealdeep/15 pt-3 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-medium text-tealdeep cursor-pointer">
                    <input type="checkbox" checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} className="accent-tealdeep" />
                    Create my Patient Account (no OTP required for testing)
                  </label>
                  {createAccount && (
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" className="px-3 py-2 rounded-lg border bg-white text-xs" />
                      <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (6+ chars)" className="px-3 py-2 rounded-lg border bg-white text-xs" />
                    </div>
                  )}
                </div>
                {bookErr && <p className="text-xs text-rose-700">{bookErr}</p>}
                <button disabled={submitting} className="w-full py-3 rounded-lg bg-tealdeep text-ivory font-semibold text-sm hover:bg-tealmid">
                  {submitting ? 'Issuing Token...' : 'Confirm & Generate Token'}
                </button>
              </form>
            ) : (
              <div className="text-center space-y-3 py-4">
                <div className="text-xs font-semibold text-brassdark">Token Confirmed</div>
                <div className="font-editorial text-5xl font-bold text-tealdeep">{issued.token_code}</div>
                <p className="text-sm text-slatewarm">{issued.doctor_name} · {issued.service_name} · {issued.branch}</p>
                <div className="flex justify-center gap-3 pt-3">
                  <Link href="/track" className="px-5 py-2.5 rounded-lg bg-tealdeep text-ivory text-xs font-semibold">Track Live</Link>
                  <Link href="/my-bookings" className="px-5 py-2.5 rounded-lg border border-tealdeep/20 text-xs font-semibold">My Account</Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
