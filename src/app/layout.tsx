import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, Playfair_Display, Space_Grotesk } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-body',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-num',
  display: 'swap',
});

const SITE_URL = 'https://dentist-64k.pages.dev';

export const viewport: Viewport = {
  themeColor: '#0F1012',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'DWA Lahore | Dental Works & Aesthetics',
    template: '%s | DWA Lahore',
  },
  description:
    'Dental Works & Aesthetics Lahore (DHA Phase 5 & Model Town). Painless dental implants, veneers, aligners, root canals, and live daily online token booking.',
  applicationName: 'DWA Lahore',
  keywords: [
    'DWA Lahore',
    'Dental Works and Aesthetics',
    'best dentist in Lahore',
    'dentist DHA Phase 5',
    'dentist Model Town Lahore',
    'dental implants Lahore',
    'online dental token booking',
  ],
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/favicon.ico'],
  },
  openGraph: {
    type: 'website',
    locale: 'en_PK',
    url: SITE_URL,
    siteName: 'DWA Lahore — Dental Works & Aesthetics',
    title: 'DWA Lahore | Restore Your True Smile',
    description:
      'Specialist dental care at DHA Phase 5 & Model Town, Lahore. Book your live daily token online and track your queue in real time.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'DWA Lahore — Dental Works & Aesthetics',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DWA Lahore | Dental Works & Aesthetics',
    description:
      'Painless implants, veneers, aligners & live online token booking at DHA Phase 5 & Model Town, Lahore.',
    images: ['/og-image.jpg'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${playfairDisplay.variable} ${spaceGrotesk.variable}`}>
      <body className="font-sans bg-[#ECEEF0] text-[#0F1012] antialiased selection:bg-[#0F1012] selection:text-white">
        {children}
      </body>
    </html>
  );
}
