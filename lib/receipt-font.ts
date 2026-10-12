import { DotGothic16 } from "next/font/google";

// Preload from the persistent shell before the receipt mounts.
export const receiptFont = DotGothic16({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-receipt",
  display: "block",
  preload: true,
  adjustFontFallback: false,
});
