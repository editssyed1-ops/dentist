import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DWA Lahore | Dental Works & Aesthetics',
  description:
    'Restore your true smile at Dental Works & Aesthetics Lahore (DHA Phase 5 & Model Town) with instant online live token booking.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased selection:bg-[#17191A] selection:text-white">{children}</body>
    </html>
  );
}
