// ============================================
// MAATE WEB — Root Layout
// Core Providers & HTML Structure
// ============================================

import { OfflineIndicator } from '@/components/pwa/OfflineIndicator';
import { PWAHandler } from '@/components/pwa/PWAHandler';
import { Toaster } from '@/components/ui/toaster';
import { QueryProvider } from '@/providers/query-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { Analytics } from '@vercel/analytics/react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const geist = localFont({
  src: './fonts/Geist-Variable.woff2',
  variable: '--font-geist',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Maate | AI-Powered Healthcare Assistant',
  description: 'Secure, intelligent personal health management platform.',
  manifest: '/manifest.json',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Maate',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbd9bd' },
    { media: '(prefers-color-scheme: dark)', color: '#2e1612' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={geist.variable}>
        <QueryProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            {children}
            <PWAHandler />
            <OfflineIndicator />
            <Toaster />
            {process.env.VERCEL && <Analytics />}
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
