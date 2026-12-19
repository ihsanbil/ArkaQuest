import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "./globals.css";

// Gaya Diorama Tanah Liat: judul bulat empuk (Fredoka), isi bulat dan mudah dibaca (Nunito).
const fredoka = Fredoka({ variable: "--font-fredoka", weight: ["500", "600", "700"], subsets: ["latin"], display: "swap" });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "ArkaQuest — Jalan Para Pahlawan",
  description: "Kuis kelas sebagai petualangan 3D: jawab soal di setiap gapura untuk menemukan cahaya ilmu.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#3F2716",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${fredoka.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
