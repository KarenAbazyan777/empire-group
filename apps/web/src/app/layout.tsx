import type { Metadata, Viewport } from "next";
import { Manrope, Noto_Sans_Armenian, Noto_Serif_Armenian, Playfair_Display } from "next/font/google";
import "./globals.css";

// Not preloaded: the browser takes only the alphabets that are on the screen, after the game itself.
// The Latin and Cyrillic fonts have no Armenian letters, so each has a partner.
const sans = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"], preload: false });
const sansArmenian = Noto_Sans_Armenian({
  variable: "--font-sans-armenian",
  subsets: ["armenian"],
  preload: false,
  axes: ["wdth"],
});
const display = Playfair_Display({ variable: "--font-playfair", subsets: ["latin", "cyrillic"], preload: false });
const displayArmenian = Noto_Serif_Armenian({
  variable: "--font-serif-armenian",
  subsets: ["armenian"],
  preload: false,
});

const title = "Empire Group";
const description = "Buy cities, build hotels and be the last one standing. A free board game for 2 to 8 players, online or against the computer.";

/** The picture for links in messengers is opengraph-image.jpg in this folder. */
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: title, type: "website" },
  twitter: { card: "summary_large_image" },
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
