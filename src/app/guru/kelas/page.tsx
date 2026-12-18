// Monitor kelas live untuk proyektor: /guru/kelas?id=<room>. Tanpa three.js.
import type { Metadata } from "next";
import { HanyaBrowser } from "@/components/guru/GuruLoader";

export const metadata: Metadata = { title: "Monitor Kelas · ArkaQuest" };

export default function KelasPage() {
  return <HanyaBrowser halaman="monitor" />;
}
