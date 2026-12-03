import { variantLabel } from "@/lib/variants";

const TONES: Record<string, string> = {
  normal: "bg-slate-100 text-slate-700",
  holo: "bg-sky-100 text-sky-800",
  reverse: "bg-violet-100 text-violet-800",
  pokeball: "bg-red-100 text-red-800",
  masterball: "bg-purple-200 text-purple-900",
  cosmos: "bg-indigo-100 text-indigo-800",
  firstEdition: "bg-amber-100 text-amber-900",
};

export function VariantBadge({ variant }: { variant: string }) {
  return (
    <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${TONES[variant] ?? "bg-emerald-100 text-emerald-800"}`}>
      {variantLabel(variant)}
    </span>
  );
}
