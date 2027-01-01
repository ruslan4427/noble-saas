import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ViewportGuard } from "@/components/ViewportGuard";
import { AttributionCapture } from "@/components/AttributionCapture";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://www.noblelink.app'),
  title: "noblelink — Your barbershop online in 5 minutes",
  description: "Booking page, staff schedule, client management — all under your own link.",
  other: {
    "facebook-domain-verification": "c2dp8pqlos6i783pehtash768fk5wo",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><ViewportGuard /><AttributionCapture />{children}</body>
    </html>
  );
}
