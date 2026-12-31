import { NextRequest, NextResponse } from "next/server";
import {
  authorizeModeratorBridge,
  listPublicDigestSummaries,
  parseDigestWindow,
} from "@/lib/integrations/moderator-bridge";

export async function GET(request: NextRequest) {
  const auth = await authorizeModeratorBridge(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const window = parseDigestWindow(request.nextUrl.searchParams);
  if ("error" in window) {
    return NextResponse.json({ error: window.error }, { status: 400 });
  }

  const events = await listPublicDigestSummaries(
    window.fromIso,
    window.toIso,
    window.limit,
  );

  return NextResponse.json({
    from: window.fromIso,
    to: window.toIso,
    events,
  });
}
