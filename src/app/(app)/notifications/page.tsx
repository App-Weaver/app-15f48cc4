import { markAllNotificationsRead, openNotification } from "@/app/actions";
import { listNotifications } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Notifications · PokéTrade Binder" };

const icons: Record<string, string> = {
  trade_proposed: "🤝",
  trade_countered: "🔁",
  trade_accepted: "✅",
  trade_declined: "✖️",
  trade_cancelled: "🚫",
  match: "✨",
};

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await listNotifications(user.id);
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Notifications</h1>
        {unread > 0 && (
          <form action={markAllNotificationsRead}>
            <button className="btn btn-secondary">Mark all as read</button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <div className="card p-8 text-center text-slate-600">
          Nothing yet. You&apos;ll be notified about trades and when another trainer lists a card you want.
        </div>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {items.map((n) => (
            <li key={n.id}>
              <form action={openNotification}>
                <input type="hidden" name="id" value={n.id} />
                <button className={`flex w-full gap-3 p-4 text-left hover:bg-slate-50 ${n.read_at ? "" : "bg-red-50/60"}`}>
                  <span aria-hidden className="text-lg">{icons[n.kind] ?? "•"}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                    {n.body && <span className="block text-sm text-slate-600">{n.body}</span>}
                    <span className="block text-xs text-slate-500">{new Date(n.created_at).toLocaleString()}</span>
                  </span>
                  {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label="Unread" />}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
