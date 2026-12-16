import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "@/lib/server/requestGuard";

// In Next.js 16 "middleware" si chiama "proxy": gira prima di ogni rotta /api/*.
export function proxy(req: NextRequest) {
  const denied = checkRequest({
    method: req.method,
    pathname: req.nextUrl.pathname,
    headers: req.headers,
    port: process.env.PORT || "3000", // impostata da Next con la porta su cui è davvero in ascolto
  });
  return denied ? NextResponse.json({ error: denied.error, code: "forbidden" }, { status: denied.status }) : NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
