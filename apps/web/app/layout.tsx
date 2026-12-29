import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

// Fonts: Playfair Display, Inter and IBM Plex Mono (SIL Open Font License, see app/fonts/OFL-*.txt).
const inter = localFont({
  variable: "--font-inter",
  src: [
    { path: "./fonts/inter-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/inter-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/inter-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/inter-latin-600-normal.woff2", weight: "600" },
  ],
});

const playfair = localFont({
  variable: "--font-playfair",
  src: [
    { path: "./fonts/playfair-display-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/playfair-display-latin-500-italic.woff2", weight: "500", style: "italic" },
    { path: "./fonts/playfair-display-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/playfair-display-latin-600-italic.woff2", weight: "600", style: "italic" },
    { path: "./fonts/playfair-display-latin-800-normal.woff2", weight: "800" },
  ],
});

// Only for things people copy or compare character by character: licence keys, voucher codes, log details.
const plexMono = localFont({
  variable: "--font-plex-mono",
  preload: false,
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500" },
  ],
});

export const metadata: Metadata = {
  title: { default: "MemoriAbadi Cloud", template: "%s · MemoriAbadi Cloud" },
  description: "Licenses, live monitoring and QRIS revenue for every Photobox you run.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
