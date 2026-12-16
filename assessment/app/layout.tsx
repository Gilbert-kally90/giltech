import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Gilly Tech · Assessment',
  description: 'Diagnostic assessment of scientific and deductive reasoning for Kenyan classrooms.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f6e6a' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
