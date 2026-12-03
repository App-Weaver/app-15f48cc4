import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <span aria-hidden className="relative inline-block h-7 w-7 overflow-hidden rounded-full border-2 border-slate-900">
        <span className="absolute inset-x-0 top-0 h-1/2 bg-red-600" />
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-white" />
        <span className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-slate-900" />
        <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-900 bg-white" />
      </span>
      PokéTrade Binder
    </Link>
  );
}
