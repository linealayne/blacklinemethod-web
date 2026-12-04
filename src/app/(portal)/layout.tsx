import type { Metadata, Viewport } from 'next'
import { Fraunces, Inter } from 'next/font/google'
import '../globals.css'

// The same two faces as the public site, loaded the same way (see
// src/app/(site)/layout.tsx). The portal has its own root layout so the
// site's loading sequence, header and footer never run here.
const fraunces = Fraunces({
  subsets: ['latin'],
  style: ['normal'],
  weight: ['400'],
  variable: '--font-fraunces',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: { default: 'Portal | Blackline Method', template: '%s | Blackline Portal' },
  description: 'The private client portal of Blackline Method.',
  metadataBase: new URL('https://blacklinemethod.com'),
  robots: { index: false, follow: false, nocache: true },
}

export const viewport: Viewport = {
  themeColor: '#080808',
  colorScheme: 'dark',
}

export default function PortalRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body className="bl-portal">{children}</body>
    </html>
  )
}
