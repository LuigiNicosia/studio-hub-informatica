import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "@/lib/server/requestGuard";

export function proxy(req: NextRequest) {
  const denied = checkRequest({
    method: req.method,
    pathname: req.nextUrl.pathname,
    headers: req.headers,
    port: process.env.PORT || "3000",
  });
  return denied ? NextResponse.json({ error: denied.error, code: "forbidden" }, { status: denied.status }) : NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
