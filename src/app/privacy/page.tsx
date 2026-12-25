import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Privacy Policy',
  description: 'How Dental Works & Aesthetics (DWA Lahore) collects, protects, and handles patient booking data.',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#ECEEF0] px-4 py-10 text-[#0F1012] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0F1012] shadow-sm transition hover:bg-neutral-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to DWA Lahore
        </Link>

        <article className="space-y-6 rounded-[32px] bg-white p-8 shadow-sm sm:p-12">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0F1012] text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Privacy Policy</h1>
              <p className="text-xs text-[#646B70]">Dental Works &amp; Aesthetics (DWA Lahore) · Updated December 2026</p>
            </div>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">1. Information We Collect</h2>
            <p>
              When you book an online token or create a patient account, we collect your name, phone number, optional email address, preferred branch (DHA Phase 5 or Model Town), selected doctor, service, and any optional notes you submit.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">2. How We Use Your Data</h2>
            <p>
              Your details are used strictly to issue and manage your clinic queue token, assign appointment times, display live queue status, and coordinate care with our dental team. We never sell, rent, or trade your personal information to third parties.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">3. Security &amp; Access Controls</h2>
            <p>
              All traffic runs over HTTPS with HSTS. Passwords are stored using PBKDF2-SHA256 salted hashing (100,000 iterations), and sessions use HttpOnly, Secure, SameSite cookies. Public token tracking masks patient names unless you are signed in as the verified account holder or clinic staff.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">4. Media &amp; Infrastructure</h2>
            <p>
              Site services and booking data run on Cloudflare Pages and D1 SQLite storage. Clinic, service, and doctor photography uploaded through our admin portal is hosted securely on Cloudinary.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">5. Contact &amp; Data Requests</h2>
            <p>
              To request correction or removal of your booking record, contact DWA Lahore reception directly on WhatsApp or phone at <strong>+92 324 9400054</strong>.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
