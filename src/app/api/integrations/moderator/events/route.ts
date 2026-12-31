import { NextRequest, NextResponse } from "next/server";
import {
  authorizeModeratorBridge,
  createModeratorOwnedEvent,
  listPublicDigestSummaries,
  parseDigestWindow,
  parseModeratorCreateBody,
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

export async function POST(request: NextRequest) {
  const auth = await authorizeModeratorBridge(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseModeratorCreateBody(body);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const created = await createModeratorOwnedEvent(parsed);
  if ("error" in created) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  return NextResponse.json(
    {
      event: created,
      invite_code: created.invite_code,
      invite_url: created.invite_url,
    },
    { status: 201 },
  );
}
