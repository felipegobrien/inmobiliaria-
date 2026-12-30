import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { BulkUpload } from "@/components/BulkUpload";

export const metadata: Metadata = {
  title: "Sube tus inmuebles desde Excel",
  robots: { index: false },
};

export default function CargarPage() {
  return (
    <div className="min-h-full bg-zinc-50">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <BulkUpload />
      </main>
    </div>
  );
}
