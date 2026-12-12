import { NextRequest, NextResponse } from "next/server";

const cookie = "jb_session";
const authPaths = new Set(["auth/login", "auth/register"]);
const allowedRoots = new Set(["auth", "users", "datasets", "etl", "notifications", "audit", "health", "demo", "search"]);
type Context = { params: Promise<{ path: string[] }> };
export const maxDuration = 90;

async function proxy(request: NextRequest, { params }: Context) {
  const { path } = await params;
  if (!allowedRoots.has(path[0]) || path.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))) {
    return NextResponse.json({ detail: "Endpoint not found." }, { status: 404 });
  }
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && origin !== request.nextUrl.origin) {
    const originHost = URL.canParse(origin) ? new URL(origin).host : "";
    if (originHost !== request.headers.get("host") || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ detail: "Cross-origin request rejected." }, { status: 403 });
    }
  }
  const key = path.join("/");
  const headers = new Headers();
  const jwt = request.cookies.get(cookie)?.value;
  const contentType = request.headers.get("content-type");
  if (jwt && path[0] !== "demo") headers.set("Authorization", "Bearer " + jwt);
  if (contentType) headers.set("Content-Type", contentType);
  try {
    const apiOrigin = process.env.API_URL?.trim();
    if (!apiOrigin && process.env.VERCEL === "1") throw new Error("Missing API_URL");
    const upstream = new URL("/api/" + key, apiOrigin || "http://127.0.0.1:8000");
    upstream.search = request.nextUrl.search;
    const hasBody = request.method !== "GET" && request.body !== null;
    const requestLimit = 51 * 1024 * 1024;
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > requestLimit) return NextResponse.json({ detail: "File too large." }, { status: 413 });
    let body: Uint8Array<ArrayBuffer> | undefined;
    if (hasBody) {
      const reader = request.body!.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > requestLimit) {
          await reader.cancel();
          return NextResponse.json({ detail: "Request too large." }, { status: 413 });
        }
        chunks.push(value);
      }
      body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
    }
    const result = await fetch(upstream, { method: request.method, headers, body, cache: "no-store", signal: AbortSignal.timeout(80000) });
    if (authPaths.has(key) && result.ok) {
      const { access_token, user } = await result.json();
      const response = NextResponse.json(user, { status: result.status });
      response.cookies.set(cookie, access_token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && (request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https"), path: "/" });
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    const responseHeaders = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["content-type", "content-disposition", "retry-after"]) {
      const value = result.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const response = new NextResponse(result.body, { status: result.status, headers: responseHeaders });
    if (key === "auth/logout" || (key === "auth/me" && result.status === 401)) response.cookies.delete(cookie);
    return response;
  } catch {
    return NextResponse.json({ detail: "The analytics API is unavailable or timed out." }, { status: 503 });
  }
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };
