import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

// IBM Plex Mono (SIL Open Font License, app/fonts/OFL-ibm-plex.txt). Only for things people copy or compare character by character: licence keys, voucher codes, log details.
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
    <html lang="en" className={`${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
