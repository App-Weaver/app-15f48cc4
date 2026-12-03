import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
      <h1 className="text-3xl font-bold">Not found</h1>
      <p className="text-slate-600">That page wandered off into the tall grass.</p>
      <Link href="/" className="btn btn-primary">Go home</Link>
    </div>
  );
}
