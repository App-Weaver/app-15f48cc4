import { updateDisplayName, updateEmailNotifications } from "@/app/actions";
import { getEmailNotifications } from "@/lib/data";
import { emailConfigured } from "@/lib/notify";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Profile · PokéTrade Binder" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await requireUser();
  const { saved, error } = await searchParams;
  const emailOn = await getEmailNotifications(user.id);
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-3xl font-bold">Profile</h1>
      <form action={updateDisplayName} className="card space-y-4 p-6">
        <p className="text-sm text-slate-600">Signed in as {user.email}</p>
        <label className="block text-sm font-medium">
          Trainer name (shown to other trainers)
          <input name="displayName" defaultValue={user.name} minLength={2} maxLength={60} required className="input mt-1" />
        </label>
        {saved === "1" && <p className="text-sm text-green-700">Saved!</p>}
        {error && <p className="text-sm text-red-700">Name must be at least 2 characters.</p>}
        <button className="btn btn-primary">Save</button>
      </form>
      <form action={updateEmailNotifications} className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-sm text-slate-600">
          The bell at the top shows new trade proposals, counter-offers, accepted, declined and cancelled trades, and
          when another trainer lists a card + variant from your want list.
        </p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="emailNotifications" defaultChecked={emailOn} className="mt-0.5 h-4 w-4 accent-red-600" />
          <span>
            Also email me at <strong>{user.email}</strong>
            {!emailConfigured() && (
              <span className="block text-xs text-slate-500">
                Email delivery isn&apos;t set up on this site yet, so for now notifications only appear in the app.
              </span>
            )}
          </span>
        </label>
        {saved === "email" && <p className="text-sm text-green-700">Saved!</p>}
        <button className="btn btn-primary">Save notification settings</button>
      </form>
    </div>
  );
}
