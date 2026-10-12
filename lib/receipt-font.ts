import { DotGothic16 } from "next/font/google";

// Only receipt paper consumes this variable. Never preload it for app chrome.
export const receiptFont = DotGothic16({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-receipt",
  display: "swap",
  preload: false,
});
