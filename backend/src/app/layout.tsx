import type { ReactNode } from 'react';
import './globals.css';
import FormFieldAttributes from './form-field-attributes.js';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body>
        {children}
        <FormFieldAttributes />
      </body>
    </html>
  );
}
