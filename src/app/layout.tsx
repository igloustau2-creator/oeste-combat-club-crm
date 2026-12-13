import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Oeste Combat Club · MMA, Muay Thai, boxeo, kickboxing y jiu-jitsu en Pozuelo',
  description: 'Gimnasio de artes marciales en Pozuelo de Alarcón: MMA, Muay Thai, boxeo, kickboxing, jiu-jitsu brasileño y programa Kids. Primera clase gratis.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
