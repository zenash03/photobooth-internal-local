import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

// Fonts bundled from the desktop app (SIL Open Font License, see app/fonts/OFL-*.txt).
const inter = localFont({
  variable: "--font-inter",
  src: [
    { path: "./fonts/inter-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/inter-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/inter-latin-600-normal.woff2", weight: "600" },
  ],
});

const poppins = localFont({
  variable: "--font-poppins",
  src: [
    { path: "./fonts/poppins-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/poppins-latin-700-normal.woff2", weight: "700" },
    { path: "./fonts/poppins-latin-800-normal.woff2", weight: "800" },
  ],
});

export const metadata: Metadata = {
  title: { default: "MemoriAbadi Cloud", template: "%s · MemoriAbadi Cloud" },
  description: "Licenses, live monitoring and QRIS revenue for every Photobox you run.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${poppins.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
