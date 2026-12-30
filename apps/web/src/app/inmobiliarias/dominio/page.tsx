import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { AgencyDomain } from "@/components/AgencyDomain";

export const metadata: Metadata = {
  title: "Conecta tu dominio",
  robots: { index: false },
};

export default function DominioPage() {
  return (
    <div className="min-h-full bg-zinc-50">
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <AgencyDomain />
      </main>
    </div>
  );
}
