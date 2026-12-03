import { NextResponse, type NextRequest } from "next/server";
import { getSet, getVariantsForCards } from "@/lib/tcg";

// Public card-catalog data only (no user data).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  let ids = (params.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  const setId = params.get("set");
  if (setId) {
    const set = await getSet(setId);
    if (!set) return NextResponse.json({ error: "Set not found" }, { status: 404 });
    ids = set.cards.map((c) => c.id);
  }
  try {
    const variants = await getVariantsForCards(ids);
    return NextResponse.json(
      { variants },
      { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
    );
  } catch {
    return NextResponse.json({ error: "Card database unavailable" }, { status: 502 });
  }
}
