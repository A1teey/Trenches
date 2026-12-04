import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets, image files, and the PWA manifest, app icons and
    // service worker (/manifest.webmanifest, /icon/*, /apple-icon, /sw.js) —
    // phones fetch those without a session, so they must never be redirected
    // to /login.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|sw\\.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
