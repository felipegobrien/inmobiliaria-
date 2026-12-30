import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Checkout } from "@/components/Checkout";

export const metadata: Metadata = {
  title: "Pagar",
  robots: { index: false, follow: false },
};

export default async function PagarPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const { id } = await params;
  const { ref } = await searchParams;
  return (
    <div className="min-h-full bg-zinc-50 dark:bg-black">
      <Header />
      <main className="mx-auto max-w-xl px-4 py-8">
        <Checkout
          propertyId={id}
          reference={typeof ref === "string" ? ref : undefined}
        />
      </main>
    </div>
  );
}
