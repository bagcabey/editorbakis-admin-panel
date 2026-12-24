import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Hanken_Grotesk, Literata } from 'next/font/google';
import './panel/panel.css';

const govde = Hanken_Grotesk({ subsets: ['latin', 'latin-ext'], variable: '--font-govde', display: 'swap' });
const kitap = Literata({ subsets: ['latin', 'latin-ext'], weight: '600', variable: '--font-kitap', display: 'swap' });

const themeInitScript = `(() => {
  try {
    const stored = localStorage.getItem('editorbakis-theme');
    const theme = stored === 'dark' || stored === 'light'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.style.colorScheme = 'light';
  }
})();`;

export const metadata: Metadata = {
  title: 'Editör Bakış Panel',
  description: 'Editör Bakış ekibinin atölye, işler ve ortak çalışma süreçlerini yönettiği çalışma alanı.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className={`${govde.variable} ${kitap.variable}`} suppressHydrationWarning>
      <head>
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
