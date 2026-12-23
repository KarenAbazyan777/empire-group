import type { Metadata, Viewport } from "next";
import { Manrope, Noto_Sans_Armenian, Noto_Serif_Armenian, Playfair_Display } from "next/font/google";
import "./globals.css";

// The Latin and Cyrillic fonts have no Armenian letters, so each has a partner.
const sans = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"] });
const sansArmenian = Noto_Sans_Armenian({
  variable: "--font-sans-armenian",
  subsets: ["armenian"],
  axes: ["wdth"],
});
const display = Playfair_Display({ variable: "--font-playfair", subsets: ["latin", "cyrillic"] });
const displayArmenian = Noto_Serif_Armenian({
  variable: "--font-serif-armenian",
  subsets: ["armenian"],
});

export const metadata: Metadata = {
  title: "Empire Group",
  description: "Online property trading board game",
};

export const viewport: Viewport = { themeColor: "#e9ebe6" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${sansArmenian.variable} ${display.variable} ${displayArmenian.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
