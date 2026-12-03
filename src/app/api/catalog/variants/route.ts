import { NextResponse, type NextRequest } from "next/server";
import { hasSession } from "@/lib/session";
import { getSet, getVariantsForCards } from "@/lib/tcg";

export async function GET(request: NextRequest) {
  if (!(await hasSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  try {
    let ids = (params.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
    const setId = params.get("set");
    if (setId) {
      const set = await getSet(setId);
      if (!set) return NextResponse.json({ error: "Set not found" }, { status: 404 });
      ids = set.cards.map((c) => c.id);
    }
    const variants = await getVariantsForCards(ids);
    return NextResponse.json({ variants }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    return NextResponse.json({ error: "Card database unavailable" }, { status: 502 });
  }
}
