import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { hasSession } from "@/lib/session";

export default async function Home() {
  if (await hasSession()) redirect("/dashboard");

  const features = [
    { title: "Track trades & wants", body: "Search the full Pokémon TCG catalog and add cards to the cards you want to trade or your wishlist." },
    { title: "Complete your sets", body: "Open any set and check off the cards you want to trade. Watch your progress bar fill up." },
    { title: "Smart trade matches", body: "We compare your lists with other trainers and suggest fair trades both ways." },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <div className="flex gap-2">
          <Link href="/auth/sign-in" className="btn btn-secondary">Sign in</Link>
          <Link href="/auth/sign-up" className="btn btn-primary">Get started</Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6 pb-20 pt-12 text-center">
        <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">
          Your Pokémon card binder, <span className="text-red-600">built for trading</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-slate-600">
          Log the cards you want to trade and the cards you want, check off every card in a set, and let us find the
          trainers who have exactly what you&apos;re missing.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/auth/sign-up" className="btn btn-primary px-6 py-3 text-base">Create free account</Link>
          <Link href="/auth/sign-in" className="btn btn-secondary px-6 py-3 text-base">I have an account</Link>
        </div>
        <div className="mt-16 grid w-full gap-4 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="card p-6 text-left">
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
