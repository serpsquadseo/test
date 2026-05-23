import { NextResponse } from "next/server";
import { runAudit } from "@/lib/audit/engine";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { url, maxPages, checkExternalLinks } = (payload ?? {}) as {
    url?: string;
    maxPages?: number;
    checkExternalLinks?: boolean;
  };

  if (typeof url !== "string" || !url.trim()) {
    return NextResponse.json({ error: "A 'url' is required." }, { status: 400 });
  }

  try {
    const report = await runAudit({
      url,
      maxPages: typeof maxPages === "number" ? maxPages : 5,
      checkExternalLinks: checkExternalLinks !== false,
    });
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audit failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
