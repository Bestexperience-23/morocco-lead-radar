import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const arabicSans = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap"
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Morocco Lead Radar | رادار الشركات المغربية والتحليل الرقمي",
  description:
    "أداة ذكية لاكتشاف الشركات المغربية، تحليل ضعف المواقع، استخراج الواتساب، وتدبير التواصل التجاري."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${arabicSans.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans antialiased selection:bg-emerald-900 selection:text-white">
        {children}
      </body>
    </html>
  );
}
