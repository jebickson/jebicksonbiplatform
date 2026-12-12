import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (!request.cookies.has("jb_session")) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard", "/sales", "/revenue", "/customers", "/financial", "/inventory", "/data-sources",
    "/upload", "/explorer", "/quality", "/compare", "/etl", "/assistant", "/forecast", "/scenario", "/insights", "/anomalies", "/reports", "/notifications",
    "/users", "/audit", "/settings", "/profile", "/system"],
};
