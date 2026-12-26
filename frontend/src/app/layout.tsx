import type { Metadata } from "next";
import {
  DM_Serif_Display,
  Inter,
  Manrope,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-heading",
  display: "swap",
});

const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: "italic",
  variable: "--font-serif-accent",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DriveSaarthi – Learn to Drive. Drive with Confidence.",
  description:
    "Certified driving school in Pune offering dual-control cars, automatic scooters, women instructors, flexible 6 AM–8 PM slots, and clear RTO licence guidance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${manrope.variable} ${dmSerif.variable}`}
    >
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
