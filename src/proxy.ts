import type { NextRequest } from "next/server";
import { getAuth } from "@/lib/auth/server";

export default function proxy(request: NextRequest) {
  return getAuth().middleware({ loginUrl: "/auth/sign-in" })(request);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/sets/:path*",
    "/search/:path*",
    "/collection/:path*",
    "/import/:path*",
    "/trades/:path*",
    "/profile/:path*",
    "/notifications/:path*",
  ],
};
