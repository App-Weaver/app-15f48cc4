/* eslint-disable @next/next/no-img-element */
export function CardImage({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <div className={`flex aspect-[63/88] items-center justify-center rounded-lg bg-gradient-to-br from-slate-100 to-slate-200 p-2 text-center text-xs text-slate-500 ${className}`}>
        {alt}
      </div>
    );
  }
  return (
    <img src={src} alt={alt} loading="lazy" className={`aspect-[63/88] w-full rounded-lg object-cover shadow-sm ${className}`} />
  );
}
