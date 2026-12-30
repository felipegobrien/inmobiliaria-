import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { SiteEditor } from "@/components/site/SiteEditor";

export const metadata: Metadata = {
  title: "Personaliza tu página",
  robots: { index: false },
};

export default function PersonalizarPage() {
  return (
    <div className="min-h-full bg-zinc-50">
      <Header />
      <SiteEditor />
    </div>
  );
}
