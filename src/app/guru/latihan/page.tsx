// Paket Latihan: editor soal + rekap tanpa server (localStorage). Tanpa three.js.
import type { Metadata } from "next";
import { HanyaBrowser } from "@/components/guru/GuruLoader";

export const metadata: Metadata = { title: "Paket Latihan · ArkaQuest" };

export default function LatihanPage() {
  return <HanyaBrowser halaman="latihan" />;
}
