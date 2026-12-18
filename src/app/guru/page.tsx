// Ruang Guru: masuk, kelola kuis, buka kelas live. Tanpa three.js.
import type { Metadata } from "next";
import { HanyaBrowser } from "@/components/guru/GuruLoader";

export const metadata: Metadata = { title: "Ruang Guru · ArkaQuest" };

export default function GuruPage() {
  return <HanyaBrowser halaman="ruang" />;
}
