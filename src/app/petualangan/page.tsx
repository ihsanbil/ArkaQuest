import type { Metadata } from "next";
import { Adventure } from "@/components/Adventure";

export const metadata: Metadata = { title: "Petualangan — ArkaQuest" };

export default function PetualanganPage() {
  return <Adventure />;
}
