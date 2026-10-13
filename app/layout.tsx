import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/app/service-worker-register";
import { ViewportFit } from "@/components/app/viewport-fit";
import { receiptFont } from "@/lib/receipt-font";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Patungan",
  description: "Split bill kecil, cepat, dan bisa dibagi lewat link.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Patungan",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121318" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${inter.variable} ${receiptFont.variable} font-sans antialiased`}>
      <body>
        <ServiceWorkerRegister />
        <ViewportFit />
        {children}
      </body>
    </html>
  );
}
