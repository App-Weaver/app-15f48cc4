"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Fresh = { id: string; title: string; body: string | null; link: string | null };
type State = { unread: number; latestId: number; fresh: Fresh[] };

const SEEN_KEY = "poketrade:lastSeenNotification";

const SEEN_EVENT = "poketrade:seen";

function readSeen() {
  try {
    return Number(localStorage.getItem(SEEN_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function subscribeSeen(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SEEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SEEN_EVENT, onChange);
  };
}

export function NotificationBell({ unread: initialUnread, latestId: initialLatest }: { unread: number; latestId: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const [latest, setLatest] = useState(initialLatest);
  const [fromServer, setFromServer] = useState({ unread: initialUnread, latest: initialLatest });
  const seen = useSyncExternalStore(subscribeSeen, readSeen, () => null);
  const [ringing, setRinging] = useState(false);
  const [toast, setToast] = useState<Fresh | null>(null);
  const latestRef = useRef(initialLatest);

  // Server re-renders (e.g. after marking notifications read) carry the authoritative numbers.
  if (fromServer.unread !== initialUnread || fromServer.latest !== initialLatest) {
    setFromServer({ unread: initialUnread, latest: initialLatest });
    setUnread(initialUnread);
    setLatest(Math.max(latest, initialLatest));
  }

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, String(Math.max(latestRef.current, readSeen())));
    } catch {}
    window.dispatchEvent(new Event(SEEN_EVENT));
  }, []);

  useEffect(() => {
    latestRef.current = Math.max(latestRef.current, latest);
    if (pathname === "/notifications") markSeen();
  }, [pathname, latest, markSeen]);

  useEffect(() => {
    let source: EventSource | null = null;
    const open = () => {
      if (source) return;
      source = new EventSource(`/api/notifications/stream?after=${latestRef.current}`);
      source.onmessage = (e) => {
        const state = JSON.parse(e.data) as State;
        setUnread(state.unread);
        if (state.fresh.length > 0 && state.latestId > latestRef.current) {
          latestRef.current = state.latestId;
          setLatest(state.latestId);
          setToast(state.fresh[0]);
          setRinging(true);
          router.refresh();
        }
      };
    };
    const close = () => {
      source?.close();
      source = null;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? open() : close());
    if (document.visibilityState === "visible") open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    };
  }, [router]);

  useEffect(() => {
    if (!ringing) return;
    const t = setTimeout(() => setRinging(false), 1200);
    return () => clearTimeout(t);
  }, [ringing]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const hasNew = seen !== null && latest > seen && unread > 0;
  const label = `Notifications${unread > 0 ? ` (${unread} unread${hasNew ? ", new" : ""})` : ""}`;

  return (
    <div className="relative">
      <Link
        href="/notifications"
        aria-label={label}
        title={label}
        onClick={markSeen}
        className={`relative block rounded-lg p-2 hover:bg-slate-100 hover:text-slate-900 ${hasNew ? "text-red-600" : "text-slate-600"}`}
      >
        <svg
          viewBox="0 0 24 24"
          fill={hasNew ? "currentColor" : "none"}
          fillOpacity={hasNew ? 0.15 : 0}
          stroke="currentColor"
          strokeWidth={2}
          className={`h-5 w-5 origin-top ${ringing ? "animate-[bell-ring_1s_ease-in-out]" : ""}`}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {hasNew && <span className="absolute inset-0 animate-ping rounded-full bg-red-500 opacity-60" aria-hidden />}
            <span className="relative">{unread > 99 ? "99+" : unread}</span>
          </span>
        )}
      </Link>
      <div aria-live="polite" className="absolute right-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-2rem)]">
        {toast && (
          <div className="animate-[toast-in_0.2s_ease-out] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
            <div className="flex items-start gap-2">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" aria-hidden />
              <Link href="/notifications" onClick={() => (setToast(null), markSeen())} className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">{toast.title}</span>
                {toast.body && <span className="line-clamp-2 block text-xs text-slate-600">{toast.body}</span>}
              </Link>
              <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-700" aria-label="Dismiss">
                ×
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
