import { updateDisplayName } from "@/app/actions";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Profile · PokéTrade Binder" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await requireUser();
  const { saved, error } = await searchParams;
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-3xl font-bold">Profile</h1>
      <form action={updateDisplayName} className="card space-y-4 p-6">
        <p className="text-sm text-slate-600">Signed in as {user.email}</p>
        <label className="block text-sm font-medium">
          Trainer name (shown to other trainers)
          <input name="displayName" defaultValue={user.name} minLength={2} maxLength={60} required className="input mt-1" />
        </label>
        {saved && <p className="text-sm text-green-700">Saved!</p>}
        {error && <p className="text-sm text-red-700">Name must be at least 2 characters.</p>}
        <button className="btn btn-primary">Save</button>
      </form>
    </div>
  );
}
