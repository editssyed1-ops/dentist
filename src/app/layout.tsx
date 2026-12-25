import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DWA Lahore | Dental Works & Aesthetics',
  description: 'Cosmetic, orthodontic, and restorative dentistry at DHA Phase 5 and Model Town Lahore with live online token booking.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=Libre+Baskerville:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased selection:bg-tealdeep selection:text-ivory">{children}</body>
    </html>
  );
}
