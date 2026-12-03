import { ImportForm } from "@/components/ImportForm";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Import · PokéTrade Binder" };

export default async function ImportPage() {
  await requireUser();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Import from TCGPlayer</h1>
        <p className="mt-1 text-slate-600">
          Paste the card list TCGPlayer gives you (one card per line, e.g. <code className="rounded bg-slate-100 px-1">6 Grubbin [PBL] 002/084</code>).
          You&apos;ll pick the variant for each line before importing.
        </p>
      </div>
      <ImportForm />
    </div>
  );
}
