import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export const metadata = {
  title: 'Terms & Token Policy',
  description: 'Online token booking rules, branch hours, and clinic policies for Dental Works & Aesthetics (DWA Lahore).',
};

export default function TermsPage() {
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
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Terms &amp; Token Policy</h1>
              <p className="text-xs text-[#646B70]">Dental Works &amp; Aesthetics (DWA Lahore) · Updated December 2026</p>
            </div>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">1. Online Tokens &amp; Queue Timing</h2>
            <p>
              All token numbers, branch assignments, and consultation time slots are issued and validated exclusively by our clinic server. Estimated waiting times are guidance only and may shift depending on emergency dental procedures or treatment duration.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">2. Branch Hours</h2>
            <p>
              <strong>DHA Phase 5:</strong> Monday to Saturday, 11:00 AM – 7:00 PM (Sunday Closed).<br />
              <strong>Model Town:</strong> Monday to Saturday, 4:00 PM – 9:00 PM (Sunday Closed).
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">3. Walk-Ins &amp; Priorities</h2>
            <p>
              In-person walk-in emergencies and scheduled surgical procedures receive priority as assigned by reception. Online token holders are notified with their assigned time on the live tracker page.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">4. Account Misuse &amp; Security</h2>
            <p>
              Attempting to tamper with token numbers, URL parameters, client storage, or other patients&apos; booking records is prohibited and blocked by server-side authorization.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#4B5357]">
            <h2 className="text-base font-extrabold text-[#0F1012]">5. Medical Disclaimer</h2>
            <p>
              Website descriptions and estimated pricing (PKR) are informational. Final diagnosis, clinical plan, and fees are confirmed in person by your treating dentist after examination.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
