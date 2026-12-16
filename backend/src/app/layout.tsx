import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Editör Bakış Admin Paneli',
  description: 'Editör Bakış ekibinin atölye, işler ve ortak çalışma süreçlerini yönettiği çalışma alanı.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body>
        {children}
      </body>
    </html>
  );
}
