import type { Metadata } from 'next';
import { Noto_Serif_Ethiopic, Plus_Jakarta_Sans, Source_Serif_4 } from 'next/font/google';
import './globals.css';

const notoSerifEthiopic = Noto_Serif_Ethiopic({
  subsets: ['ethiopic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-serif-ethiopic',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-source-serif',
  display: 'swap',
});

const TITLE = 'ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት | የአባላት ምዝገባ ፖርታል';
const DESCRIPTION =
  'የቦሌ ደብረ ሳሌም መድኃኔዓለም መጥምቁ ቅዱስ ዮሐንስ ወአቡነ አረጋዊ ካቴድራል ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት የአባላት ምዝገባና ጉባኤ ተሳትፎ ፖርታል (Bilingual EOTC Sunday School Member Registration Portal).';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="am"
      className={`${notoSerifEthiopic.variable} ${plusJakarta.variable} ${sourceSerif.variable}`}
    >
      <body className="relative min-h-dvh bg-parchment text-ink font-sans antialiased" suppressHydrationWarning>
        <div
          aria-hidden="true"
          className="parchment-dot-grid pointer-events-none fixed inset-0 z-0"
        />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
