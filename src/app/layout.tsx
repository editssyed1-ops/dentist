import type { Metadata, Viewport } from 'next';
import './globals.css';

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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Urbanist:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#ECEEF0] text-[#0F1012] antialiased selection:bg-[#0F1012] selection:text-white">
        {children}
      </body>
    </html>
  );
}
