import { NextRequest, NextResponse } from "next/server";
import {
  authorizeModeratorBridge,
  getShareableEventSummaryByCode,
  normalizeInviteCode,
} from "@/lib/integrations/moderator-bridge";

export async function GET(request: NextRequest) {
  const auth = await authorizeModeratorBridge(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const code = normalizeInviteCode(request.nextUrl.searchParams.get("code"));
  if (!code) {
    return NextResponse.json({ error: "Missing or invalid code" }, { status: 400 });
  }

  const event = await getShareableEventSummaryByCode(code);
  if (!event) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ event });
}
