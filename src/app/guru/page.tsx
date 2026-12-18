// Ruang Guru: buat paket soal, bagikan ke siswa, dan rekap hasil. Tanpa three.js.
import type { Metadata } from "next";
import { GuruLoader } from "@/components/guru/GuruLoader";

export const metadata: Metadata = { title: "Ruang Guru · ArkaQuest" };

export default function GuruPage() {
  return <GuruLoader />;
}
