import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Dev-only connection check. Calls Supabase Auth with the server client;
 * a valid URL + key returns { ok: true } (session will be null when signed out).
 */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Missing Supabase env vars in .env.local" },
      { status: 500 },
    );
  }

  try {
    // Hits the Auth server directly so a bad URL or key is caught.
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, status: res.status, error: await res.text() },
        { status: 502 },
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      project: new URL(url).hostname,
      signedIn: Boolean(data.session),
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 502 },
    );
  }
}
